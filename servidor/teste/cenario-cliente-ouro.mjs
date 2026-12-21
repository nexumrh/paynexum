// Cliente Ouro (21/12/2026): desconto numa mensalidade a cada ciclo para quem paga em dia; começa desligado.
// node teste/servir.mjs em outro terminal, depois: node teste/cenario-cliente-ouro.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status, j }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
async function senhaDoEmail(para) { const l = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }

await dono('liberacaoAuto', { ligada: false });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica')), cel = cl.find((c) => c.nome === 'Foz Celulares');
await dono('acesso', { acao: 'liberar', matriculas: [rh.matricula, cel.matricula] });
// 6 mensalidades passadas: RH todas em dia; NexumCell com uma paga 3 dias atrasada
const comps = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
for (const [cli, atraso] of [[rh, -1], [cel, 3]]) for (const [i, comp] of comps.entries()) {
  const venc = comp + '-10', f = await dono('criarFatura', { matricula: cli.matricula, competencia: comp, vencimento: venc, valor: 100 });
  const dt = i === atraso ? comp + '-13' : venc; await dono('faturaAcao', { id: f.id, acao: 'baixa', forma: 'PIX (manual)', data: dt });
}
// desligado: nada muda
let f = await dono('criarFatura', { matricula: rh.matricula, competencia: '2026-11', vencimento: '2026-11-10' });
ok(!f.descontoOuro && f.valor === rh.valorMensal, 'programa desligado: mensalidade cheia ' + f.valor);
await dono('faturaAcao', { id: f.id, acao: 'baixa', forma: 'PIX (manual)', data: '2026-11-10' });
const cfg0 = (await dono('config')).config; ok(!cfg0.clienteOuro?.ligado, 'vem desligado');
// liga
await dono('config', { salvar: { clienteOuro: { ligado: true } } });
f = await dono('criarFatura', { matricula: rh.matricula, competencia: '2027-01', vencimento: '2027-01-10' });
ok(f.descontoOuro?.pct === 10 && f.valor === Math.round(rh.valorMensal * 0.9 * 100) / 100, 'RH com 7 em dia ganha Ouro 10%: ' + f.valor + ' de ' + rh.valorMensal);
const f2 = await dono('criarFatura', { matricula: rh.matricula, competencia: '2027-02', vencimento: '2027-02-10' });
ok(!f2.descontoOuro, 'mês seguinte sem desconto (um prêmio por ciclo de 6 meses)');
const fc = await dono('criarFatura', { matricula: cel.matricula, competencia: '2027-01', vencimento: '2027-01-10' });
ok(!fc.descontoOuro, 'NexumCell com atraso no meio da sequência não ganha (só 2 seguidas depois do atraso)');
// painel do dono
const pn = await dono('clienteOuro'); const prh = pn.itens.find((x) => x.matricula === rh.matricula), pce = pn.itens.find((x) => x.matricula === cel.matricula);
ok(prh?.nivel === 'Ouro' && prh.ultimoPremio?.competencia === '2027-01', 'painel: RH no nível Ouro com o prêmio de janeiro');
ok(pce && pce.seguidas === 2 && !pce.nivel, 'painel: NexumCell com 2 seguidas (atraso em agosto) e sem nível ' + JSON.stringify(pce));
// app do cliente
const SP = await senhaDoEmail('rh@bemviver.test');
let e = await api('/api/entrar', { matricula: rh.matricula, senha: SP }); let T = 'Bearer ' + e.token;
T = 'Bearer ' + (await api('/api/trocarSenha', { atual: SP, nova: 'NexumForte9' }, T)).token;
const co = await api('/api/clienteOuro', {}, T); const me = co.empresas.find((x) => x.matricula === rh.matricula);
ok(co.ligado && me.nivel?.nome === 'Ouro' && me.proximo?.nome === 'Ouro Plus' && me.proximo.faltam === 5, 'app: nível Ouro e faltam 5 para o Ouro Plus ' + JSON.stringify(me.proximo));
const eu = await api('/api/eu', {}, T); const fj = eu.faturas.find((x) => x.competencia === '2027-01');
ok(fj?.descontoOuro?.pct === 10, 'app: a fatura de janeiro mostra o desconto Cliente Ouro');
// regras editáveis: tolerância e níveis
await dono('config', { salvar: { clienteOuro: { ligado: true, toleranciaDias: 5, niveis: [{ nome: 'Ouro', meses: 3, pct: 15 }] } } });
const fc2 = await dono('criarFatura', { matricula: cel.matricula, competencia: '2027-03', vencimento: '2027-03-10' });
ok(fc2.descontoOuro?.pct === 15, 'com tolerância de 5 dias e nível editado (3 meses, 15%) a NexumCell ganha');
// vencida em aberto tira do programa
await dono('config', { salvar: { clienteOuro: { ligado: true, toleranciaDias: 0, niveis: [{ nome: 'Ouro', meses: 1, pct: 10 }], cicloMeses: 1 } } });
await dono('criarFatura', { matricula: rh.matricula, competencia: '2026-12', vencimento: '2026-12-01' });
const f3 = await dono('criarFatura', { matricula: rh.matricula, competencia: '2027-05', vencimento: '2027-05-10' });
ok(!f3.descontoOuro, 'com mensalidade vencida em aberto não ganha');
// valor digitado pelo dono não recebe desconto automático
await dono('config', { salvar: { clienteOuro: { ligado: false } } });
const f4 = await dono('criarFatura', { matricula: cel.matricula, competencia: '2027-06', vencimento: '2027-06-10' });
ok(!f4.descontoOuro, 'desligado de novo: sem desconto');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
