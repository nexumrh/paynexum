// Teste de ponta a ponta contra o servidor local (node teste/servir.mjs em outro terminal).
import fs from 'fs';
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status, j }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);

await dono('config', { salvar: { origens: { NEXUMCELL: { url: 'https://cell.test/api/nexum-pay' }, DATACON: { url: 'https://datacon.test/nexumPay' } }, empresa: { razao: 'NEXUM Tecnologia Ltda', cnpj: '12345678000199', endereco: 'Av. Brasil, 100 · Centro', email: 'contato@nexum.test' } } });
// a liberação automática começa ligada; aqui ela é desligada para testar a liberação à mão (e ligada mais abaixo)
await dono('liberacaoAuto', { ligada: false });
async function senhaDoEmail(para) { const l = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }
const s = await dono('sincronizar'); ok(s.NEXUMCELL?.novos === 2 && s.DATACON?.novos === 1 && s.NEXUM_RH?.novos === 2, 'sincronizou 5 clientes ' + JSON.stringify(s));
const s2 = await dono('sincronizar'); ok(s2.NEXUMCELL?.novos === 0, 'segunda sincronização não duplica');
let cl = (await dono('clientes')).itens; ok(cl.length === 5 && cl.every((c) => /^M\d{7}$/.test(c.matricula) && c.situacaoAcesso === 'PENDENTE'), 'todos com matrícula e pendentes');
const cel = cl.find((c) => c.nome === 'Foz Celulares'), rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica'));
ok(rh.valorMensal === 349, 'valor do NEXUM RH pelo plano: ' + rh.valorMensal);

// cliente pendente: não tem senha conhecida (nem 123456) até a liberação
try { await api('/api/entrar', { matricula: cel.matricula, senha: '123456' }); ok(false, 'pendente entrou com 123456'); } catch (er) { ok(er.status === 401, 'pendente não entra com 123456'); }
try { await api('/api/entrar', { matricula: '11122233344', senha: '123456' }); ok(false, 'CPF desconhecido entra'); } catch (er) { ok(er.status === 401, 'CPF desconhecido não entra'); }
try { await api('/api/entrar', { matricula: cel.matricula, senha: '999999' }); } catch (er) { ok(er.status === 401 && /restante/.test(er.message), 'senha errada: ' + er.message); }

// dono libera e passa a cobrança da NexumCell e do DATACON para o Nexum Pay
const lib = await dono('acesso', { acao: 'liberar', matriculas: [cel.matricula, rh.matricula] }); ok(lib.itens.length === 2 && lib.itens[0].envio.email.ok, 'liberou 2 com e-mail');
const SP = await senhaDoEmail(cel.email); ok(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/.test(SP) && SP !== '123456', 'e-mail traz senha de primeiro acesso aleatória: ' + SP);
ok(!JSON.stringify((await dono('cliente', { matricula: cel.matricula })).cliente).includes(SP), 'senha não aparece na ficha do dono');
const avRh = [...((await (await fetch(B + '/__banco?p=avisosPlataforma')).json()))]; ok(avRh.length === 1 && avRh[0].empresas[0] === 't_rh1' && avRh[0].soAdmin && !JSON.stringify(avRh[0]).includes(SP), 'aviso no NEXUM RH só para a empresa, sem senha');
try { await api('/api/entrar', { matricula: cel.matricula, senha: '123456' }); ok(false, 'liberado entrou com 123456'); } catch (er) { ok(er.status === 401, '123456 não entra mais'); }
const SPrh = await senhaDoEmail('rh@bemviver.test'); ok(SPrh && SPrh !== SP, 'cada empresa tem a sua senha');
await dono('modoOrigem', { origem: 'NEXUMCELL', cobrar: true }); await dono('modoOrigem', { origem: 'DATACON', cobrar: true });
const g = await dono('gerarMes', {}); ok(g.criadas === 5, 'gerou as mensalidades do mês: ' + JSON.stringify(g));
const g2 = await dono('gerarMes', {}); ok(g2.criadas === 0 && g2.ja === 5, 'não duplica mensalidade');

// cliente liberado: troca a senha, vê faturas, paga
const e2 = await api('/api/entrar', { matricula: cel.doc, senha: SP }); ok(e2.cliente.matricula === cel.matricula, 'entra com o CPF/CNPJ ' + cel.doc);
let e = await api('/api/entrar', { matricula: cel.matricula, senha: SP }); let T = 'Bearer ' + e.token; ok(e.precisaTrocar && e.liberado, 'entra com a senha de primeiro acesso e precisa criar a sua');
try { await api('/api/eu', {}, T).then((x) => ok(x.precisaTrocar && !x.faturas, 'eu: pede troca antes das faturas')); } catch (er) { ok(false, er.message); }
try { await api('/api/trocarSenha', { atual: SP, nova: SP }, T); ok(false, 'aceitou a mesma senha'); } catch (er) { ok(true, 'recusa nova senha = senha de primeiro acesso'); }
const ts = await api('/api/trocarSenha', { atual: SP, nova: 'NexumForte9' }, T); T = 'Bearer ' + ts.token;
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
let sp = await api('/api/suporte', {}, T); ok(sp.chamado.protocolo && sp.menu.length === 7 && !sp.menu.some((m) => m.id === 'humano'), 'suporte abre com protocolo ' + sp.chamado.protocolo + ' e sem o botão de atendente');
sp = await api('/api/suporte', { acao: 'enviar', texto: 'quando vence minha fatura?' }, T); ok(/PIX/.test(sp.chamado.msgs.at(-1).t), 'IA respondeu');
sp = await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T); ok(sp.chamado.status === 'BOT', '1º pedido de atendente: a assistente tenta resolver');
sp = await api('/api/suporte', { acao: 'enviar', texto: 'falar com atendente' }, T); ok(sp.chamado.status === 'BOT', '2º pedido de atendente: ainda com a assistente');
sp = await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T); ok(sp.chamado.status === 'FILA', '3º pedido: foi para a fila do atendente');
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

// Painel do Dono do NEXUM RH: status e liberação por empresa; RH vê a matrícula e a senha no sistema
const rhTok = (email, uid) => 'Bearer dono:' + email + '|' + uid;
const st1 = await dono('rhStatus', { tenantId: 't_rh1' }); ok(st1.matricula === rh.matricula && st1.situacaoAcesso === 'LIBERADO', 'status do NEXUM PAY da empresa no Painel do Dono');
let ap = await api('/api/rh/acessoPay', {}, rhTok('adm@bemviver.test', 'rh1adm')); ok(ap.liberado && ap.matricula === rh.matricula && ap.senha === SPrh, 'administrador do RH vê matrícula e senha de primeiro acesso');
try { await api('/api/rh/acessoPay', {}, rhTok('func@autopecas.test', 'rh2func')); ok(false, 'funcionário viu'); } catch (er) { ok(er.status === 403, 'quem não é administrador do RH não vê a senha'); }
try { await api('/api/rh/acessoPay', {}, 'Bearer lixo'); ok(false, 'sem login viu'); } catch (er) { ok(er.status === 401, 'sem login não vê'); }
const lr = await dono('liberarRh', { tenantId: 't_rh1' }); ok(lr.ok && lr.matricula === rh.matricula && lr.email, 'Painel do Dono libera de novo (nova senha) ' + JSON.stringify(lr));
const SPrh2 = await senhaDoEmail('rh@bemviver.test'); ok(SPrh2 && SPrh2 !== SPrh, 'nova liberação gera senha nova');
try { await api('/api/entrar', { matricula: rh.matricula, senha: SPrh }); ok(false, 'senha antiga ainda entra'); } catch (er) { ok(er.status === 401, 'senha antiga deixa de valer'); }
ap = await api('/api/rh/acessoPay', {}, rhTok('adm@bemviver.test', 'rh1adm')); ok(ap.senha === SPrh2, 'RH vê a senha nova');
const avs = await (await fetch(B + '/__banco?p=avisosPlataforma')).json(); ok(avs.filter((a) => a.nexumPayTid === 't_rh1' && a.ativo !== false).length === 1, 'só um aviso ativo por empresa');
// senha de primeiro acesso vencida
await fetch(B + '/__mexer?p=pay_clientes/' + rh.matricula, { method: 'POST', body: JSON.stringify({ provisoriaExpira: Date.now() - 1000 }) });
try { await api('/api/entrar', { matricula: rh.matricula, senha: SPrh2 }); ok(false, 'vencida entrou'); } catch (er) { ok(er.status === 401 && /venceu/.test(er.message), 'senha de primeiro acesso vencida não entra'); }
ap = await api('/api/rh/acessoPay', {}, rhTok('adm@bemviver.test', 'rh1adm')); ok(!ap.senha, 'RH não vê senha vencida');
const ree = await dono('acesso', { acao: 'reenviar', matriculas: [rh.matricula] }); const SPrh3 = await senhaDoEmail('rh@bemviver.test'); ok(SPrh3 && SPrh3 !== SPrh2, 'reenviar com senha vencida gera outra');
const ee = await api('/api/entrar', { matricula: rh.matricula, senha: SPrh3 }); ok(ee.precisaTrocar, 'entra com a senha reenviada');

// liberação automática por vínculo
const t2 = (await dono('clientes')).itens.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Auto'));
ok(t2.situacaoAcesso === 'PENDENTE', 'empresa 2 do RH ainda pendente com a automática desligada');
await dono('liberacaoAuto', { ligada: true });
const la = await dono('liberacaoAuto', { conferir: true }); ok(la.ligada && la.resultado, 'conferiu vínculos: ' + JSON.stringify(la.resultado));
const t2b = await dono('cliente', { matricula: t2.matricula }); ok(t2b.cliente.situacaoAcesso === 'LIBERADO' && /NEXUM RH/.test(t2b.cliente.liberadoAuto?.vinculo || ''), 'liberada na hora pelo vínculo: ' + t2b.cliente.liberadoAuto?.vinculo);
const SPa = await senhaDoEmail('contato@autopecas.test'); ok(SPa, 'e-mail com matrícula e senha enviado');
ok((await senhaDoEmail('adm@autopecas.test')) === SPa, 'administrador do RH também recebe');
ap = await api('/api/rh/acessoPay', {}, rhTok('adm@autopecas.test', 'rh2adm')); ok(ap.senha === SPa, 'RH da empresa 2 vê a senha no sistema');
const logs = await (await fetch(B + '/__banco?p=pay_log')).json(); ok(logs.some((l) => /automaticamente/.test(l.acao || l.o || JSON.stringify(l))), 'registro de liberação automática');
await dono('liberacaoAuto', { ligada: false }); const la2 = await dono('liberacaoAuto', { conferir: true }); ok(la2.ligada === false, 'desligada não libera');

// indicadores (só leitura) e linha do tempo da ficha
const ind = await dono('indicadores', {}); ok(ind.mrr > 0 && ind.serie.length === 12 && ind.origens.length >= 3 && ind.adocao.liberados >= 3 && typeof ind.taxaInadimplencia === 'number', 'indicadores: MRR ' + ind.mrr + ', inadimplência ' + ind.taxaInadimplencia + '%, pontualidade ' + ind.pontualidade + '%');
ok(Object.keys(ind.formas).length >= 1, 'formas de pagamento dos últimos 90 dias: ' + JSON.stringify(ind.formas));
const fh = await dono('cliente', { matricula: rh.matricula }); ok(fh.historico.some((h) => /Acesso liberado/.test(h.acao)), 'ficha com histórico de ações: ' + fh.historico.length);
// conta antiga liberada que ainda usava 123456: a senha pública não entra e uma senha nova vai por e-mail
{ const sal = 'salantigo'; const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('123456'), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 100000 }, k, 256);
  const hh = [...new Uint8Array(bits)].map((x) => x.toString(16).padStart(2, '0')).join('');
  await fetch(B + '/__mexer?p=pay_clientes/' + rh.matricula, { method: 'POST', body: JSON.stringify({ senhaHash: hh, senhaSal: sal, senhaTrocada: false, provisoriaN: 0, provisoriaExpira: 0, falhas: 0, bloqueadoAte: 0 }) });
  try { await api('/api/entrar', { matricula: rh.matricula, senha: '123456' }); ok(false, 'conta antiga entrou com 123456'); } catch (er) { ok(er.status === 401 && /não vale mais/.test(er.message), 'conta antiga não entra com 123456: ' + er.message); }
  const nova = await senhaDoEmail('rh@bemviver.test'); const ent = await api('/api/entrar', { matricula: rh.matricula, senha: nova }); ok(ent.token && ent.precisaTrocar, 'senha nova do e-mail entra e pede para trocar');
  try { await api('/api/entrar', { matricula: rh.matricula, senha: '123456' }); ok(false, '123456 entrou de novo'); } catch (er) { ok(er.status === 401 && !/não vale mais/.test(er.message), '123456 continua sem entrar e não manda outro e-mail'); } }
// nota fiscal da parcela paga: anexada pelo Dono (PDF) e emitida pelo Asaas (webhook)
{ const pdf = Buffer.from('%PDF-1.4 nota de teste').toString('base64');
  try { await dono('nota', { id: f0.id, acao: 'anexar', numero: '', pdf }); ok(false, 'nota sem número aceita'); } catch (er) { ok(/número/.test(er.message), 'nota sem número recusada'); }
  try { await dono('nota', { id: f0.id, acao: 'anexar', numero: '55', link: 'http://x' }); ok(false, 'link sem https aceito'); } catch (er) { ok(/https/.test(er.message), 'link sem https recusado'); }
  const an = await dono('nota', { id: f0.id, acao: 'anexar', numero: '000055', data: '2026-12-10', pdf, avisar: true });
  ok(an.nota?.situacao === 'AUTORIZADA' && an.nota.numero === '000055' && an.nota.temArquivo && an.nota.avisado, 'Dono anexou a nota com PDF e o cliente foi avisado');
  const lg = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /Nota fiscal disponível/.test(x[1])); ok(lg.length >= 1, 'e-mail de nota fiscal disponível');
  let eu2 = await api('/api/eu', {}, T); const fn = eu2.faturas.find((x) => x.id === f0.id); ok(fn.nfse?.situacao === 'AUTORIZADA' && fn.nfse.numero === '000055' && !('erro' in fn.nfse), 'cliente vê a nota na fatura paga');
  const bx = await api('/api/nota', { id: f0.id }, T); ok(bx.base64 === pdf && /000055/.test(bx.nome), 'cliente baixa o PDF da nota');
  // nota do Asaas em emissão e autorizada pelo webhook
  await fetch(B + '/__mexer?p=pay_faturas/' + f1.id, { method: 'POST', body: JSON.stringify({ nfse: { id: 'inv_77', status: 'SCHEDULED', em: Date.now() } }) });
  eu2 = await api('/api/eu', {}, T); ok(eu2.faturas.find((x) => x.id === f1.id).nfse?.situacao === 'EMISSAO', 'nota do Asaas aparece em emissão');
  const wn = await fetch(B + '/webhook/asaas', { method: 'POST', headers: { 'asaas-access-token': 'tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'INVOICE_AUTHORIZED', invoice: { id: 'inv_77', status: 'AUTHORIZED', number: '777', pdfUrl: 'https://nf.test/777.pdf', xmlUrl: 'https://nf.test/777.xml' } }) });
  ok(wn.ok && (await wn.json()).nota, 'webhook de nota aceito');
  eu2 = await api('/api/eu', {}, T); const f1n = eu2.faturas.find((x) => x.id === f1.id).nfse; ok(f1n?.situacao === 'AUTORIZADA' && f1n.numero === '777' && f1n.pdfUrl === 'https://nf.test/777.pdf', 'webhook autorizou a nota do Asaas');
  const bu = await api('/api/nota', { id: f1.id }, T); ok(bu.url === 'https://nf.test/777.pdf', 'cliente abre o link da nota do Asaas');
  // CRM NEXUM: documentos da empresa (comprovante e nota fiscal) pela equipe
  { const dm = await dono('documentos', { matricula: cel.matricula }); const x0 = dm.faturas.find((x) => x.id === f0.id), x1 = dm.faturas.find((x) => x.id === f1.id);
    ok(dm.cliente?.matricula === cel.matricula && x0?.nota?.temArquivo && x1?.nota?.pdfUrl === 'https://nf.test/777.pdf' && /Mensalidade/.test(x0.ref), 'CRM: documentos pela matrícula com notas');
    const dd = await dono('documentos', { doc: cel.doc }); ok(dd.cliente?.matricula === cel.matricula, 'CRM: acha a empresa pelo CNPJ');
    const dt = await dono('documentos', { tid: rh.origemId }); ok(dt.cliente?.matricula === rh.matricula, 'CRM: acha a empresa do RH pelo código ' + rh.origemId);
    const dn = await dono('documentos', { tid: 'nao_existe', doc: '1' }); ok(dn.cliente === null && dn.faturas.length === 0, 'CRM: empresa sem Nexum Pay volta vazia');
    const rc = await dono('recibo', { id: f0.id }); ok(Buffer.from(rc.base64, 'base64').toString('latin1').startsWith('%PDF') && /Comprovante-/.test(rc.nome), 'CRM: comprovante em PDF');
    const n0 = await dono('notaPdf', { id: f0.id }); ok(n0.base64 === pdf, 'CRM: PDF da nota anexada');
    const n1 = await dono('notaPdf', { id: f1.id }); ok(n1.url === 'https://nf.test/777.pdf', 'CRM: link da nota do Asaas');
    await fetch(B + '/__mexer?p=plataforma/equipe', { method: 'POST', body: JSON.stringify({ membros: { 'bruno@nexum.test': { nome: 'Bruno', papel: 'suporte', ativo: true } } }) });
    const EQ = 'Bearer dono:bruno@nexum.test';
    const de = await api('/api/dono/documentos', { matricula: cel.matricula }, EQ); ok(de.faturas.length === dm.faturas.length, 'CRM: equipe vê os documentos');
    const re = await api('/api/dono/recibo', { id: f0.id }, EQ); ok(!!re.base64, 'CRM: equipe baixa o comprovante');
    try { await api('/api/dono/nota', { id: f0.id, acao: 'remover' }, EQ); ok(false, 'equipe removeu nota'); } catch (er) { ok(er.status === 403, 'CRM: equipe não mexe na nota'); }
    try { await api('/api/dono/recibo', { id: 'xx' }, EQ); ok(false, 'recibo de fatura inexistente'); } catch (er) { ok(er.status === 404, 'CRM: recibo só de fatura paga'); } }
  try { await dono('nota', { id: f1.id, acao: 'remover' }); ok(false, 'removeu nota do Asaas'); } catch (er) { ok(/anexada/.test(er.message), 'nota do Asaas não pode ser removida'); }
  const ln = await dono('notas', {}); ok(ln.contagem.AUTORIZADA >= 2 && ln.itens.every((x) => x.clienteNome), 'tela Notas fiscais do Dono: ' + JSON.stringify(ln.contagem));
  const fd = await dono('faturas', { situacao: 'PAGA' }); ok(fd.itens.find((x) => x.id === f0.id)?.nota?.manual, 'faturas do Dono trazem a nota');
  const rm = await dono('nota', { id: f0.id, acao: 'remover' }); ok(rm.ok && rm.nota === null, 'Dono removeu a nota anexada');
  eu2 = await api('/api/eu', {}, T); ok(!eu2.faturas.find((x) => x.id === f0.id).nfse, 'cliente não vê mais a nota removida');
  try { await api('/api/nota', { id: f0.id }, T); ok(false, 'nota removida ainda baixa'); } catch (er) { ok(er.status === 404, 'sem nota, sem download'); }
  // suporte: opção Nota fiscal, histórico e conversa anterior
  const sn = await api('/api/suporte', { acao: 'enviar', opcao: 'nota' }, T); const ultm = sn.chamado.msgs.at(-1).t; ok(/777/.test(ultm) && !/[✓✔]/.test(JSON.stringify(sn.chamado.msgs)), 'assistente responde sobre a nota fiscal: ' + ultm.split('\n')[1]);
  await api('/api/suporte', { acao: 'novo' }, T);
  const hs = await api('/api/suporte', { acao: 'historico' }, T); ok(hs.itens.length >= 2 && hs.itens.some((x) => x.status === 'ENCERRADO'), 'histórico de atendimentos');
  const vv = await api('/api/suporte', { acao: 'ver', id: hs.itens.find((x) => x.status === 'ENCERRADO').id }, T); ok(vv.chamado.msgs.length >= 3, 'cliente abre um atendimento anterior');
  try { await api('/api/suporte', { acao: 'ver', id: 'naoexiste' }, T); ok(false, 'abriu atendimento de outro'); } catch (er) { ok(er.status === 404, 'atendimento de outro cliente não abre'); } }
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
