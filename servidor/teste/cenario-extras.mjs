// Extras do app (27/12/2026): Indique e ganhe, pacote do contador, linha do tempo e chat (anexo, horário, fila, visto, ações, pedidos).
// node teste/build-teste.mjs && node teste/servir.mjs em outro terminal, depois: node teste/cenario-extras.mjs
import { PDFDocument } from 'pdf-lib';
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test', SUP = 'Bearer dono:sup@teste.com';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status, codigo: j.codigo }); return j; }
const dono = (r, d, t = DONO) => api('/api/dono/' + r, d, t);
const mexer = (k, o) => fetch(B + '/__mexer?p=' + encodeURIComponent(k), { method: 'POST', body: JSON.stringify(o) });
const doc = async (k) => (await fetch(B + '/__doc/' + k)).json();
const log = async () => (await fetch(B + '/__log')).json();
const falha = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
async function senhaDoEmail(para) { const l = (await log()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }
async function entrar(matricula, email) { const SP = await senhaDoEmail(email); const e = await api('/api/entrar', { matricula, senha: SP }); return 'Bearer ' + (await api('/api/trocarSenha', { atual: SP, nova: 'NexumForte9' }, 'Bearer ' + e.token)).token; }

// empresas indicadas pela Clínica Bem Viver (t_rh1): pelo link (código sem o sublinhado, como o site grava) e pelo formulário do NEXUM RH
await mexer('tenants/t_ind1', { nome: 'Loja Indicada Um', cnpj: '66777888000155', email: 'a@ind1.test', telefone: '45911110001', plano: 'essencial', trial: false, indicadoPor: 'trh1', criadoEm: '2026-11-20T12:00:00Z' });
await mexer('tenants/t_ind2', { nome: 'Loja em Teste', cnpj: '77888999000166', email: 'b@ind2.test', telefone: '45911110002', plano: 'essencial', trial: true, indicadoPor: 't_rh1', criadoEm: '2026-12-20T12:00:00Z' });
await mexer('indicacoes/i1', { tid: 't_rh1', empresa: 'Padaria Sol', contato: 'Rita', whatsapp: '45911110003', status: 'contato', criadoEm: '2026-12-21T10:00:00Z' });
await mexer('indicacoes/i2', { tid: 't_rh1', empresa: 'Duplicada Loja Um', contato: 'Ana', whatsapp: '45911110001', status: 'cliente', criadoEm: '2026-11-19T10:00:00Z' });
await mexer('leads/l1', { indicadoPor: 'trh1', empresa: 'Mercado Lua', whatsapp: '45911110004', status: 'novo', em: '2026-12-22T10:00:00Z' });
await mexer('indicacoes/x9', { tid: 't_rh2', empresa: 'De outra empresa', whatsapp: '45911110009', status: 'nova', criadoEm: '2026-12-22T10:00:00Z' });

await dono('liberacaoAuto', { ligada: false });
await dono('sincronizar');
let cl = (await dono('clientes')).itens;
const rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica')), ind1 = cl.find((c) => c.origemId === 't_ind1');
ok(!!rh && !!ind1, 'empresas sincronizadas (indicante e indicada)');
// a indicada pagou a primeira mensalidade
await mexer('pay_faturas/f_ind1', { matricula: ind1.matricula, origem: 'NEXUM_RH', competencia: '2026-12', tipo: 'MENSALIDADE', valor: 189, vencimento: '2026-12-10', situacao: 'PAGA', pagoData: '2026-12-09', valorPago: 189, forma: 'PIX' });
await dono('acesso', { acao: 'liberar', matriculas: [rh.matricula] });
await mexer('pay_clientes/' + rh.matricula, { valorMensal: 300 });
const T = await entrar(rh.matricula, 'rh@bemviver.test');

/* ---------- Indique e ganhe ---------- */
let ind = await api('/api/indicacoes', {}, T);
ok(ind.ligado && ind.link === 'https://vendas.nexumdp.com.br/?ind=trh1', 'link de indicação com o mesmo código do NEXUM RH (' + ind.link + ')');
const nomes = ind.itens.map((x) => x.empresa);
ok(nomes.includes('Loja Indicada Um') && nomes.includes('Loja em Teste') && nomes.includes('Padaria Sol') && nomes.includes('Mercado Lua'), 'lista os indicados pelo link, pelo formulário e pelos contatos');
ok(!nomes.includes('Duplicada Loja Um'), 'não repete a mesma empresa (mesmo WhatsApp)');
ok(!nomes.includes('De outra empresa'), 'não mostra indicação de outra empresa');
ok(ind.itens.find((x) => x.empresa === 'Loja Indicada Um').situacao === 'cliente', 'quem pagou a primeira mensalidade aparece como cliente');
ok(ind.itens.find((x) => x.empresa === 'Loja em Teste').situacao === 'teste', 'quem está em teste aparece em teste');
ok(ind.resumo.convertidos === 1 && ind.resumo.pctTotal === 30 && ind.resumo.acumulado === 90, 'desconto acumulado 30% de R$ 300 = R$ 90 (' + ind.resumo.acumulado + ')');
ok(!JSON.stringify(ind.itens).includes('45911110003'), 'não mostra o telefone dos indicados');
await dono('indicacaoUsada', { matricula: rh.matricula, valor: 40, ref: 'Mensalidade de janeiro' });
ind = await api('/api/indicacoes', {}, T);
ok(ind.resumo.usado === 40 && ind.resumo.saldo === 50, 'desconto aplicado pela equipe sai do saldo (saldo ' + ind.resumo.saldo + ')');
await dono('indicacaoConfig', { salvar: { ligado: true, pct: 50 } });
ind = await api('/api/indicacoes', {}, T);
ok(ind.resumo.pct === 50 && ind.resumo.acumulado === 150, 'porcentagem configurável no Portal do Dono');
await dono('indicacaoConfig', { salvar: { ligado: false, pct: 30 } });
ok((await api('/api/indicacoes', {}, T)).ligado === false, 'desligado, o app não mostra');
await dono('indicacaoConfig', { salvar: { ligado: true, pct: 30 } });
const lista = await dono('indicacoesDono');
ok(lista.itens.some((x) => x.matricula === rh.matricula && x.saldo === 50), 'Portal do Dono lista quem tem desconto e o saldo');
ok(!!(await falha(() => dono('indicacaoUsada', { matricula: rh.matricula, valor: 10 }, SUP))), 'equipe do CRM não registra desconto');

/* ---------- Pacote do contador ---------- */
await mexer('pay_faturas/f_rh_nov', { matricula: rh.matricula, origem: 'NEXUM_RH', competencia: '2026-11', tipo: 'MENSALIDADE', valor: 349, vencimento: '2026-11-08', situacao: 'PAGA', pagoData: '2026-11-07', valorPago: 349, forma: 'BOLETO', recibo: 'R2026.000010' });
await mexer('pay_faturas/f_rh_dez', { matricula: rh.matricula, origem: 'NEXUM_RH', competencia: '2026-12', tipo: 'MENSALIDADE', valor: 300, valorSemFidelidade: 349, vencimento: '2026-12-08', situacao: 'PAGA', pagoData: '2026-12-08', valorPago: 300, forma: 'PIX', recibo: 'R2026.000011', descontoOuro: { nivel: 'Prata', pct: 5, desconto: 15, valorCheio: 315 } });
await mexer('pay_faturas/f_rh_2025', { matricula: rh.matricula, origem: 'NEXUM_RH', competencia: '2025-12', tipo: 'MENSALIDADE', valor: 349, vencimento: '2025-12-08', situacao: 'PAGA', pagoData: '2025-12-08', valorPago: 349 });
const pac = await api('/api/contadorPacote', { ano: 2026 }, T);
const pdf = await PDFDocument.load(pac.base64);
ok(pac.pagamentos === 2 && pac.total === 649, 'pacote do ano com os 2 pagamentos de 2026 (total ' + pac.total + ')');
ok(pdf.getPageCount() >= 5, 'um PDF só: resumo + recibo + nota de cada pagamento (' + pdf.getPageCount() + ' páginas)');
ok(/^Pacote-contador-.*-2026\.pdf$/.test(pac.nome), 'nome do arquivo: ' + pac.nome);
const pm = await api('/api/contadorPacote', { mes: '2026-11' }, T);
ok(pm.pagamentos === 1, 'pacote de um mês só');
ok(!!(await falha(() => api('/api/contadorPacote', { ano: 2026, matricula: 'M0000001' }, T))), 'não gera pacote de outra empresa');
let ct = await api('/api/contador', {}, T); ok(ct.contador.email === '' && ct.contador.emailLigado, 'contador começa vazio');
ok(!!(await falha(() => api('/api/contador', { acao: 'salvar', email: 'errado' }, T))), 'recusa e-mail inválido');
ct = await api('/api/contador', { acao: 'salvar', email: 'Contador@Escritorio.test', mensal: true }, T);
ok(ct.contador.email === 'contador@escritorio.test' && ct.contador.mensal, 'salva o e-mail do contador e o envio mensal');
let lg = await log(); ok(lg.some((x) => x[0] === 'brevo' && /contador cadastrado/.test(x[1]) && x[3] === 'rh@bemviver.test'), 'avisa o e-mail da empresa que o contador foi cadastrado');
const env = await api('/api/contador', { acao: 'enviar', ano: 2026 }, T);
lg = await log(); const em = lg.filter((x) => x[0] === 'brevo' && x[3] === 'contador@escritorio.test').at(-1);
ok(env.ok && em && em[2][0] && /Pacote-contador/.test(em[2][0]), 'manda o PDF ao contador agora');
ok(!!(await falha(() => api('/api/contador', { acao: 'enviar', ano: 2026 }, T))), 'não deixa mandar de novo em menos de 10 minutos');
await fetch(B + '/__rotinas'); await new Promise((r) => setTimeout(r, 1500));
lg = await log(); const mens = lg.filter((x) => x[0] === 'brevo' && x[3] === 'contador@escritorio.test' && /novembro/.test(x[1]));
ok(mens.length === 1, 'rotina mensal manda o pacote de novembro ao contador');
ok((await doc('pay_clientes/' + rh.matricula)).contador.ultimoEnvio === '2026-11', 'marca o mês enviado');
await fetch(B + '/__rotinas'); await new Promise((r) => setTimeout(r, 1500));
lg = await log(); ok(lg.filter((x) => x[0] === 'brevo' && x[3] === 'contador@escritorio.test' && /novembro/.test(x[1])).length === 1, 'não manda o mesmo mês duas vezes');

/* ---------- Linha do tempo ---------- */
await mexer('pay_clientes/' + rh.matricula, { fidelidade: { tok: 'fx1', inicio: '2026-12-01', fim: '2027-12-01', meses: 12, plano: 'profissional', mensal: 299, cheio: 349 } });
await mexer('pay_linhaTempo/lt1', { matricula: rh.matricula, em: Date.now(), data: '2026-12-26', tipo: 'plano', titulo: 'Mudança de plano', texto: 'Plano essencial para profissional.', por: 'Solution' });
let lt = await api('/api/linhaTempo', {}, T);
const tipos = lt.eventos.map((e) => e.tipo + ':' + e.titulo);
ok(tipos.some((t) => t.startsWith('fidelidade:')), 'mostra o Plano Fidelidade com data');
ok(tipos.some((t) => t.startsWith('fim:')) && lt.eventos.find((e) => e.tipo === 'fim').futuro, 'mostra o fim previsto da fidelidade');
ok(tipos.some((t) => t.startsWith('desconto:Desconto Cliente Ouro')), 'mostra o desconto Cliente Ouro');
ok(tipos.some((t) => t === 'desconto:Desconto de indicação aplicado'), 'mostra o desconto de indicação aplicado');
ok(tipos.some((t) => t === 'plano:Mudança de plano'), 'mostra a mudança de plano registrada');
ok(tipos.some((t) => t.startsWith('acesso:Acesso liberado')), 'mostra a liberação do acesso');
ok(lt.eventos.every((e, i, a) => !i || a[i - 1].data >= e.data), 'em ordem, do mais novo para o mais antigo');
// retrato diário: mudança de valor e de vencimento vira evento
await mexer('pay_config/estado', { ltDia: '' }); await fetch(B + '/__rotinas'); await new Promise((r) => setTimeout(r, 1500));
await mexer('pay_clientes/' + rh.matricula, { valorMensal: 330, diaVencimento: 15 });
await mexer('pay_config/estado', { ltDia: '' }); await fetch(B + '/__rotinas'); await new Promise((r) => setTimeout(r, 1500));
lt = await api('/api/linhaTempo', {}, T);
ok(lt.eventos.some((e) => e.titulo === 'Mensalidade reajustada' && /R\$ 300,00 para R\$ 330,00/.test(e.texto)), 'reajuste do valor entra sozinho na linha do tempo');
ok(lt.eventos.some((e) => e.tipo === 'vencimento' && /dia 15/.test(e.texto)), 'troca do vencimento entra sozinha');

/* ---------- Chat: horário, fila, anexo, visto, ações, pedidos ---------- */
await dono('atendimentoConfig', { salvar: { dias: { 0: ['00:00', '23:59'], 1: ['00:00', '23:59'], 2: ['00:00', '23:59'], 3: ['00:00', '23:59'], 4: ['00:00', '23:59'], 5: ['00:00', '23:59'], 6: ['00:00', '23:59'] }, minutos: 5 } });
let s = await api('/api/suporte', {}, T);
ok(s.atendimento && s.atendimento.aberto && s.atendimento.horario, 'o chat mostra o horário de atendimento (' + s.atendimento.horario + ')');
await mexer('pay_faturas/f_rh_jan', { matricula: rh.matricula, origem: 'NEXUM_RH', competencia: '2027-01', tipo: 'MENSALIDADE', valor: 330, vencimento: '2027-01-15', situacao: 'ABERTA' });
s = await api('/api/suporte', { acao: 'enviar', opcao: 'pagar' }, T);
const ac = s.chamado.msgs.at(-1).acoes || [];
ok(ac.some((a) => a.tipo === 'pagar' && a.id === 'f_rh_jan'), 'a assistente manda a fatura em aberto com os botões de PIX e boleto');
s = await api('/api/suporte', { acao: 'enviar', opcao: 'recibo' }, T);
ok((s.chamado.msgs.at(-1).acoes || []).some((a) => a.tipo === 'recibo' && a.id === 'f_rh_dez'), 'a assistente manda o recibo na conversa');
s = await api('/api/suporte', { acao: 'enviar', texto: 'Quero fazer um acordo do atraso' }, T);
// com o módulo de pedidos (pedidos.js, 27/12) a assistente abre o pedido na fila do Solution; sem ele, chama a equipe
const comPedido = /Abri o seu pedido de acordo do atraso/.test(s.chamado.msgs.at(-1).t);
ok(comPedido || (s.chamado.status === 'FILA' && /acordo do atraso/.test(s.chamado.msgs.at(-2).t)), 'pedido de acordo vai para a equipe (fila de pedidos ou atendimento)');
if (comPedido) s = await api('/api/suporte', { acao: 'enviar', texto: 'Recebi uma cobrança estranha', anexo: { nome: 'print.png', tipo: 'image/png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' } }, T).catch(() => s);
ok(comPedido && !s.atendimento?.fila ? true : s.atendimento.fila && s.atendimento.fila.posicao >= 1 && s.atendimento.fila.minutos >= 5, comPedido ? 'posição na fila: não se aplica, virou pedido na fila do Solution' : 'mostra a posição na fila e a espera (' + JSON.stringify(s.atendimento?.fila) + ')');
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
s = await api('/api/suporte', { acao: 'anexo', nome: 'print.png', tipo: 'image/png', base64: PNG, texto: 'Deu erro no PIX' }, T);
const ma = s.chamado.msgs.filter((m) => m.de === 'cliente').at(-1);
ok(ma.anexo && ma.anexo.id && ma.t === 'Deu erro no PIX', 'anexa a foto na conversa');
const vi = await api('/api/suporteAnexo', { acao: 'ver', id: ma.anexo.id }, T);
ok(vi.base64 === PNG && vi.tipo === 'image/png', 'o cliente abre a própria foto');
ok(!!(await falha(() => api('/api/suporte', { acao: 'anexo', nome: 'x.exe', tipo: 'application/x-msdownload', base64: PNG }, T))), 'recusa arquivo que não é foto nem PDF');
ok(!!(await falha(() => api('/api/suporte', { acao: 'anexo', nome: 'g.png', tipo: 'image/png', base64: 'A'.repeat(950000) }, T))), 'recusa arquivo grande demais');
const dn = await dono('anexo', { id: ma.anexo.id }); ok(dn.base64 === PNG, 'o Portal do Dono abre a foto');
const sp = await dono('anexo', { id: ma.anexo.id }, SUP); ok(sp.base64 === PNG, 'a equipe do CRM abre a foto');
// outra empresa não abre
const rh2 = cl.find((c) => c.origemId === 't_rh2'); await dono('acesso', { acao: 'liberar', matriculas: [rh2.matricula] });
const T2 = await entrar(rh2.matricula, 'contato@autopecas.test');
ok(!!(await falha(() => api('/api/suporteAnexo', { acao: 'ver', id: ma.anexo.id }, T2))), 'outra empresa não abre a foto');
ok(!(s.chamado.lidoEquipeEm > 0), 'antes da equipe abrir, sem visto');
await dono('chamado', { id: s.chamado.id }, SUP);
s = await api('/api/suporte', {}, T);
ok(s.chamado.lidoEquipeEm >= ma.em, 'depois que a equipe abre a conversa, o cliente vê o visto');
// segundo cliente entra na fila atrás
const s2 = await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T2); await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T2); const s3 = await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T2);
ok(s3.chamado.status === 'FILA' && s3.atendimento.fila.posicao === 2 && s3.atendimento.fila.minutos === 10, 'segundo da fila: "você é o 2º, cerca de 10 minutos"');
await dono('responder', { id: s.chamado.id, texto: 'Olá, já vejo.' });
s = await api('/api/suporte', {}, T2);
ok(s.atendimento.fila.posicao === 1, 'quando a equipe atende o primeiro, o segundo sobe para 1º');
// fora do horário
await dono('atendimentoConfig', { salvar: { dias: {}, minutos: 5 } });
await api('/api/suporte', { acao: 'novo' }, T2);
await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T2); await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T2); const fo = await api('/api/suporte', { acao: 'enviar', texto: 'atendente' }, T2);
ok(/fora do horário de atendimento/.test(fo.chamado.msgs.at(-1).t) && fo.atendimento.aberto === false, 'fora do horário, o chat avisa quando a equipe volta');
await dono('atendimentoConfig', { salvar: { dias: { 1: ['08:00', '18:00'], 2: ['08:00', '18:00'], 3: ['08:00', '18:00'], 4: ['08:00', '18:00'], 5: ['08:00', '18:00'], 6: ['08:00', '12:00'] }, minutos: 6 } });
ok((await dono('atendimentoConfig')).texto === 'seg a sex, 8h às 18h; sáb, 8h às 12h', 'texto do horário: ' + (await dono('atendimentoConfig')).texto);
// pedido com o módulo de pedidos: chama a função global
const ss = await (await fetch(B + '/saude')).json(); ok(ss.extrasApp === 'EX-27-dez', '/saude mostra extrasApp EX-27-dez');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
