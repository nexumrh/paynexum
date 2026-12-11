// Teste de ponta a ponta contra o servidor local (node teste/servir.mjs em outro terminal).
import fs from 'fs';
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status, j }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);

await dono('config', { salvar: { origens: { NEXUMCELL: { url: 'https://cell.test/api/nexum-pay' }, DATACON: { url: 'https://datacon.test/nexumPay' } }, empresa: { razao: 'NEXUM Tecnologia Ltda', cnpj: '12345678000199', endereco: 'Av. Brasil, 100 · Centro', email: 'contato@nexum.test' } } });
const s = await dono('sincronizar'); ok(s.NEXUMCELL?.novos === 2 && s.DATACON?.novos === 1 && s.NEXUM_RH?.novos === 2, 'sincronizou 5 clientes ' + JSON.stringify(s));
const s2 = await dono('sincronizar'); ok(s2.NEXUMCELL?.novos === 0, 'segunda sincronização não duplica');
let cl = (await dono('clientes')).itens; ok(cl.length === 5 && cl.every((c) => /^M\d{7}$/.test(c.matricula) && c.situacaoAcesso === 'PENDENTE'), 'todos com matrícula e pendentes');
const cel = cl.find((c) => c.nome === 'Foz Celulares'), rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica'));
ok(rh.valorMensal === 299, 'valor do NEXUM RH pelo plano: ' + rh.valorMensal);

// cliente pendente: entra, mas só vê o suporte
let e = await api('/api/entrar', { matricula: cel.matricula, senha: '123456' }); ok(e.precisaTrocar && !e.liberado, 'entra com 123456, precisa trocar, não liberado');
try { await api('/api/pagar', { id: 'x' }, 'Bearer ' + e.token); ok(false, 'pendente não paga'); } catch (er) { ok(er.status === 403, 'pendente bloqueado nas faturas'); }
let sp = await api('/api/suporte', {}, 'Bearer ' + e.token); ok(sp.chamado.protocolo && sp.menu.length === 7, 'suporte abre com protocolo ' + sp.chamado.protocolo);
sp = await api('/api/suporte', { acao: 'enviar', opcao: 'acesso' }, 'Bearer ' + e.token); ok(/libera/.test(sp.chamado.msgs.at(-1).t), 'robô responde liberação');
if (cel.doc) { const ed = await api('/api/entrar', { matricula: cel.doc, senha: '123456' }); ok(ed.cliente.matricula === cel.matricula, 'entra com o CPF/CNPJ ' + cel.doc); }
else ok(false, 'cliente de teste sem CPF/CNPJ');
try { await api('/api/entrar', { matricula: '11122233344', senha: '123456' }); ok(false, 'CPF desconhecido entra'); } catch (er) { ok(er.status === 401, 'CPF desconhecido não entra'); }
try { await api('/api/entrar', { matricula: cel.matricula, senha: '999999' }); } catch (er) { ok(er.status === 401 && /restante/.test(er.message), 'senha errada: ' + er.message); }

// dono libera e passa a cobrança da NexumCell e do DATACON para o Nexum Pay
const lib = await dono('acesso', { acao: 'liberar', matriculas: [cel.matricula, rh.matricula] }); ok(lib.itens.length === 2 && lib.itens[0].envio.email.ok, 'liberou 2 com e-mail');
await dono('modoOrigem', { origem: 'NEXUMCELL', cobrar: true }); await dono('modoOrigem', { origem: 'DATACON', cobrar: true });
const g = await dono('gerarMes', {}); ok(g.criadas === 5, 'gerou as mensalidades do mês: ' + JSON.stringify(g));
const g2 = await dono('gerarMes', {}); ok(g2.criadas === 0 && g2.ja === 5, 'não duplica mensalidade');

// cliente liberado: troca a senha, vê faturas, paga
e = await api('/api/entrar', { matricula: cel.matricula, senha: '123456' }); let T = 'Bearer ' + e.token;
try { await api('/api/eu', {}, T).then((x) => ok(x.precisaTrocar && !x.faturas, 'eu: pede troca antes das faturas')); } catch (er) { ok(false, er.message); }
try { await api('/api/trocarSenha', { atual: '123456', nova: '123456' }, T); ok(false, 'aceitou 123456'); } catch (er) { ok(true, 'recusa nova senha = 123456'); }
const ts = await api('/api/trocarSenha', { atual: '123456', nova: 'NexumForte9' }, T); T = 'Bearer ' + ts.token;
try { await api('/api/eu', {}, 'Bearer ' + e.token); ok(false, 'token antigo vale'); } catch (er) { ok(er.status === 401, 'token antigo derrubado após troca de senha'); }
let eu = await api('/api/eu', {}, T); ok(eu.faturas.length === 1 && eu.faturas[0].asaas?.linhaDigitavel, 'fatura com boleto e PIX: ' + eu.faturas[0].id);
const car = await api('/api/carne', {}, T); ok(car.parcelas.length === 1 && car.parcelas[0].asaas.codigoBarras.length === 44, 'carnê com código de barras');
const gc = await dono('gerarCarne', { matricula: cel.matricula, meses: 6 }); ok(gc.total === 6, 'carnê de 6 meses: ' + JSON.stringify(gc));
const car2 = await api('/api/carne', {}, T); ok(car2.parcelas.length >= 6, 'carnê do cliente com ' + car2.parcelas.length + ' parcelas');

// cartão e débito automático
const TIT = { nome: 'Mariana Souza', cpfCnpj: '12345678909', email: 'm@cell.test', telefone: '45999990001', cep: '85851000', numeroEndereco: '120' };
let pg = await api('/api/pagamentos', {}, T); ok(pg.cartao === null && pg.debitoAuto === null, 'sem cartão cadastrado');
try { await api('/api/cartaoSalvar', { cartao: { nome: 'MARIANA SOUZA', numero: '4111111111111112', mes: '12', ano: '30', cvv: '123' }, titular: TIT }, T); ok(false, 'aceitou cartão inválido'); } catch (er) { ok(/inválido/.test(er.message), 'cartão com dígito errado recusado'); }
try { await api('/api/cartaoSalvar', { cartao: { nome: 'MARIANA SOUZA', numero: '4111111111111111', mes: '01', ano: '24', cvv: '123' }, titular: TIT }, T); ok(false, 'aceitou vencido'); } catch (er) { ok(/vencido/.test(er.message), 'cartão vencido recusado'); }
pg = await api('/api/cartaoSalvar', { cartao: { nome: 'MARIANA SOUZA', numero: '4111 1111 1111 1111', mes: '12', ano: '30', cvv: '123' }, titular: TIT, debitoAuto: true }, T);
ok(pg.cartao?.ultimos4 === '1111' && pg.debitoAuto?.modo === 'CARTAO' && !JSON.stringify(pg).includes('tok_'), 'cartão salvo (só final e bandeira para o app), débito automático no cartão');
eu = await api('/api/eu', {}, T); const fc = eu.faturas.filter((x) => x.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
const pc = await api('/api/pagarCartao', { id: fc.id, salvo: true }, T); ok(pc.paga === true, 'fatura paga com o cartão salvo');
eu = await api('/api/eu', {}, T); ok(eu.faturas.find((x) => x.id === fc.id).forma === 'Cartão de crédito (Asaas)', 'baixa com forma cartão');
const fc2 = eu.faturas.filter((x) => x.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
try { await api('/api/pagarCartao', { id: fc2.id, cartao: { nome: 'RECUSADO', numero: '5555555555554444', mes: '12', ano: '30', cvv: '321' }, titular: TIT }, T); ok(false, 'recusa passou'); } catch (er) { ok(er.status === 402 && /recusado/.test(er.message), 'cartão recusado: ' + er.message); }
const pa = await api('/api/debitoAutomatico', { modo: 'PIX' }, T); ok(pa.pixAuto?.status === 'PENDENTE' && pa.pixAuto.qr?.payload && pa.debitoAuto?.modo === 'PIX', 'Pix Automático pedido, QR devolvido');
await fetch(B + '/webhook/asaas', { method: 'POST', headers: { 'asaas-access-token': 'tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED', pixAutomaticAuthorization: { id: 'pa_1', status: 'ACTIVE' } }) });
pg = await api('/api/pagamentos', {}, T); ok(pg.pixAuto?.status === 'ATIVO' && !pg.pixAuto.qr, 'Pix Automático ativado pelo webhook');
pg = await api('/api/debitoAutomatico', { modo: 'OFF' }, T); ok(pg.debitoAuto === null && pg.pixAuto?.status === 'CANCELADO', 'débito automático desligado (autorização cancelada)');
pg = await api('/api/cartaoRemover', {}, T); ok(pg.cartao === null, 'cartão removido');

// IA e atendente
sp = await api('/api/suporte', { acao: 'enviar', texto: 'quando vence minha fatura?' }, T); ok(/PIX/.test(sp.chamado.msgs.at(-1).t), 'IA respondeu');
sp = await api('/api/suporte', { acao: 'enviar', opcao: 'humano' }, T); ok(sp.chamado.status === 'FILA', 'foi para a fila do atendente');
const chs = (await dono('chamados')).itens; ok(chs.some((c) => c.status === 'FILA'), 'dono vê o atendimento na fila');
await dono('responder', { id: sp.chamado.id, texto: 'Olá! Já verifiquei, está tudo certo.' });
sp = await api('/api/suporte', {}, T); ok(sp.chamado.msgs.at(-1).de === 'equipe' && sp.chamado.status === 'ATENDIMENTO', 'cliente recebe a resposta do dono');
await dono('responder', { id: sp.chamado.id, texto: '', encerrar: true });

// pagamento pelo Asaas (conferência de hora em hora) → baixa, recibo PDF por e-mail, aviso ao sistema
const f0 = eu.faturas[0], cf = await dono('cliente', { matricula: cel.matricula }), pagId = cf.faturas.find((x) => x.id === f0.id).asaas.id;
await fetch(B + '/__pagar/' + pagId); await fetch(B + '/__rotinas');
eu = await api('/api/eu', {}, T); const fp = eu.faturas.find((x) => x.id === f0.id); ok(fp.situacao === 'PAGA' && fp.recibo, 'baixa automática + recibo ' + fp.recibo);
const log = await (await fetch(B + '/__log')).json();
ok(log.some((l) => l[0] === 'brevo' && /Pagamento confirmado/.test(l[1]) && l[2][0]?.endsWith('.pdf')), 'e-mail com o recibo em PDF anexado');
ok(log.some((l) => l[0] === 'origem' && l[2] === 'pagamento'), 'avisou a NexumCell do pagamento');
const rc = await api('/api/recibo', { id: f0.id }, T); fs.writeFileSync('/tmp/recibo-teste.pdf', Buffer.from(rc.base64, 'base64')); ok(rc.base64.length > 2000, 'recibo PDF baixado no app');

// webhook
const f1 = eu.faturas.find((x) => x.situacao === 'ABERTA'), pag1 = (await dono('cliente', { matricula: cel.matricula })).faturas.find((x) => x.id === f1.id).asaas.id;
const wh = await fetch(B + '/webhook/asaas', { method: 'POST', headers: { 'asaas-access-token': 'tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'PAYMENT_RECEIVED', payment: { id: pag1, value: f1.valor, billingType: 'PIX', status: 'RECEIVED', externalReference: 'npay:' + f1.id } }) });
ok(wh.ok, 'webhook aceito'); eu = await api('/api/eu', {}, T); ok(eu.faturas.find((x) => x.id === f1.id).situacao === 'PAGA', 'webhook deu baixa');
const wh2 = await fetch(B + '/webhook/asaas', { method: 'POST', headers: { 'asaas-access-token': 'errado' }, body: '{}' }); ok(wh2.status === 401, 'webhook com token errado recusado');

// atraso e cobrança automática
const av = await dono('criarFatura', { matricula: rh.matricula, valor: 50, vencimento: '2026-11-20', descricao: 'Taxa de implantação' }); ok(av.id && av.asaas?.id, 'fatura avulsa criada com boleto');
const rg = await dono('rodarRegua'); ok(rg.atrasados >= 1, 'régua: ' + JSON.stringify(rg));
const disp = (await dono('disparos')).itens; ok(disp.length > 3, 'disparos registrados: ' + disp.length);
const p = await dono('painel'); ok(p.total.clientes === 5 && p.serie.length === 6 && p.total.atrasados >= 1, 'painel: ' + JSON.stringify(p.total));
const esp = await dono('esperados', {}); ok(esp.itens.length >= 5, 'esperados × recebidos: ' + esp.itens.length);
await dono('faturaAcao', { id: av.id, acao: 'cancelarBoleto' }); const cav = await dono('cliente', { matricula: rh.matricula }); ok(cav.faturas.find((x) => x.id === av.id).asaas.status === 'DELETED', 'boleto cancelado no Asaas');
await dono('faturaAcao', { id: av.id, acao: 'excluir', motivo: 'teste' }); ok((await dono('cliente', { matricula: rh.matricula })).faturas.find((x) => x.id === av.id).situacao === 'CANCELADA', 'fatura excluída');
const bx = await dono('faturaAcao', { id: (await dono('cliente', { matricula: rh.matricula })).faturas.find((x) => x.situacao === 'ABERTA').id, acao: 'baixa', forma: 'PIX (manual)' }); ok(bx.recibo, 'baixa manual com recibo');
ok(String(globalThis.__BANCO?.size ?? 'x'), 'ok');
const tRh = await dono('cliente', { matricula: rh.matricula }); ok(tRh.cobranca === 'EM_DIA', 'cliente RH ficou em dia');
const n = await dono('notificacoes', {}); ok(n.itens.some((x) => x.tipo === 'PAGAMENTO'), 'notificação de pagamento para o dono');
const integ = await dono('integracoes'); ok(integ.asaas.saldo === 1234.56 && integ.origens.NEXUMCELL.ok && integ.origens.DATACON.ok, 'integrações ok');
try { await api('/api/dono/painel', {}, 'Bearer dono:outra@pessoa.test'); ok(false, 'outro e-mail entrou'); } catch (er) { ok(er.status === 403, 'e-mail não autorizado barrado'); }
const nv = await dono('salvarCliente', { nome: 'Cliente Avulso', doc: '66777888000136', email: 'a@b.test', valorMensal: 120, diaVencimento: 12, liberar: true }); ok(/^M\d{7}$/.test(nv.matricula), 'cliente avulso cadastrado ' + nv.matricula);
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
