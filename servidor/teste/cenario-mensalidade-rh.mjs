// Aviso da mensalidade no NEXUM RH (5 dias antes) e campanha de pontualidade. Rodar com um servidor novo: node teste/servir.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test', RH2 = 'Bearer dono:adm@autopecas.test|rh2adm', FUNC = 'Bearer dono:func@autopecas.test|rh2func';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
const rh = (tok) => api('/api/rh/mensalidade', {}, tok);
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const addD = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

await dono('liberacaoAuto', { ligada: false });
let r = await rh(RH2); ok(r.mostrar === false, 'empresa ainda fora do Nexum Pay: nada aparece');
await dono('sincronizar');
const rh2 = (await dono('clientes')).itens.find((c) => c.nome === 'Auto Peças Iguaçu');
await dono('acesso', { acao: 'liberar', matriculas: [rh2.matricula], enviar: false });
const f1 = await dono('criarFatura', { matricula: rh2.matricula, competencia: addD(hoje, 12).slice(0, 7) === hoje.slice(0, 7) ? '2027-02' : addD(hoje, 12).slice(0, 7), vencimento: addD(hoje, 12), valor: 189 });
r = await rh(RH2); ok(r.mostrar === false && r.emDia === true, 'vence em 12 dias: ainda não aparece');
const f2 = await dono('criarFatura', { matricula: rh2.matricula, competencia: '2026-11', vencimento: addD(hoje, 5), valor: 189 });
r = await rh(RH2); ok(r.mostrar && r.fatura.estado === 'PERTO' && r.fatura.faltam === 5 && r.fatura.id === f2.id, 'faltam 5 dias: aparece com o valor ' + r.fatura?.valorTexto + ' e vencimento ' + r.fatura?.vencimentoTexto);
ok(/asaas|\?f=/.test(r.fatura.link), 'botão Pagar agora leva ao boleto/PIX: ' + r.fatura.link);
ok(r.campanha === undefined, 'campanha desligada por padrão: não aparece');
r = await rh(FUNC); ok(r.mostrar === false && !r.fatura, 'funcionário (não administrador) não vê a cobrança');
await dono('config', { salvar: { campanhaPontual: { ligada: true, premio: 'Selo Cliente Pontual', minimoMeses: 1 } } });
r = await rh(RH2); ok(r.campanha && r.campanha.premio === 'Selo Cliente Pontual' && r.campanha.conquistou === false, 'campanha ligada: aparece junto, ainda sem conquistar');
await dono('faturaAcao', { id: f2.id, acao: 'baixa', valorPago: 189, forma: 'PIX' }).catch((e) => console.log('baixa:', e.message));
r = await rh(RH2); ok(r.mostrar === false && r.emDia && r.mesesEmDia === 1 && r.campanha?.conquistou === true, 'paga em dia: some a cobrança e a campanha mostra a conquista (' + r.mesesEmDia + ' mês)');
const f3 = await dono('criarFatura', { matricula: rh2.matricula, competencia: '2026-10', vencimento: addD(hoje, -3), valor: 189 });
r = await rh(RH2); ok(r.mostrar && r.fatura.estado === 'VENCIDA' && r.fatura.faltam === -3 && r.emDia === false && r.campanha === undefined, 'vencida há 3 dias: aviso vermelho e sem campanha');
await dono('config', { salvar: { avisoRh: { ligado: false } } });
r = await rh(RH2); ok(r.mostrar === false, 'aviso desligado no Portal do Dono: nada aparece');
await dono('config', { salvar: { avisoRh: { ligado: true, diasAntes: 15 } } });
const cfg = (await dono('config')).config; ok(cfg.avisoRh.diasAntes === 15 && cfg.campanhaPontual.ligada === true && cfg.cancelamento.pctMulta === 100, 'configurações salvas sem apagar as outras');
let e; try { await rh('Bearer x'); } catch (x) { e = x; } ok(e && e.status === 401, 'sem login: recusado');
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo'); process.exit(falhas ? 1 : 0);
