// Ofertas da NEXUM no app do cliente (23/12/2026). node teste/servir.mjs em outro terminal, depois: node teste/cenario-ofertas.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
const mexer = (k, o) => fetch(B + '/__mexer?p=' + encodeURIComponent(k), { method: 'POST', body: JSON.stringify(o) });
async function senhaDoEmail(para) { const l = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }
await dono('liberacaoAuto', { ligada: false });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica'));
await dono('acesso', { acao: 'liberar', matriculas: [rh.matricula] });
const tid = rh.origemId || 't_rh1';
const amanha = new Date(Date.now() + 864e5 * 5).toISOString().slice(0, 10), ontem = '2026-01-01';
await mexer(`tenants/${tid}/ofertasNexum/o1`, { tipo: 'upgrade', titulo: 'Upgrade para o plano Empresarial', texto: 'Olá!', link: 'https://vendas.nexumdp.com.br/proposta.html?t=abc', plano: 'empresa', mensal: 589, meses: 1, validade: amanha, status: 'enviada', canais: { pay: true, rh: true }, criadoEm: '2026-12-23T19:00:00Z' });
await mexer(`tenants/${tid}/ofertasNexum/o2`, { tipo: 'proposta', titulo: 'Vencida', texto: 'x', link: 'https://vendas.nexumdp.com.br/proposta.html?t=def', validade: ontem, status: 'enviada', canais: { pay: true }, criadoEm: '2026-12-01T19:00:00Z' });
await mexer(`tenants/${tid}/ofertasNexum/o3`, { tipo: 'fidelidade', titulo: 'Só no RH', texto: 'x', link: 'https://pay.nexumdp.com.br/?fidelidade=1', validade: amanha, status: 'enviada', canais: { pay: false, rh: true }, criadoEm: '2026-12-23T18:00:00Z' });
await mexer(`tenants/${tid}/ofertasNexum/o4`, { tipo: 'proposta', titulo: 'Link estranho', texto: 'x', link: 'https://golpe.test/x', validade: amanha, status: 'enviada', canais: { pay: true }, criadoEm: '2026-12-23T17:00:00Z' });
await mexer(`tenants/${tid}/ofertasNexum/o5`, { tipo: 'proposta', titulo: 'Cancelada', texto: 'x', validade: amanha, status: 'cancelada', canais: { pay: true }, criadoEm: '2026-12-23T16:00:00Z' });
await mexer(`tenants/t_rh2/ofertasNexum/x1`, { tipo: 'proposta', titulo: 'De outra empresa', texto: 'x', validade: amanha, status: 'enviada', canais: { pay: true }, criadoEm: '2026-12-23T19:30:00Z' });
const SP = await senhaDoEmail('rh@bemviver.test');
let e = await api('/api/entrar', { matricula: rh.matricula, senha: SP }); let T = 'Bearer ' + e.token;
T = 'Bearer ' + (await api('/api/trocarSenha', { atual: SP, nova: 'NexumForte9' }, T)).token;
const r = await api('/api/ofertas', {}, T), ids = r.itens.map((x) => x.id);
ok(ids.includes('o1'), 'mostra a oferta enviada e na validade');
ok(!ids.includes('o2'), 'não mostra a vencida');
ok(!ids.includes('o3'), 'não mostra a que foi só para o RH');
ok(!ids.includes('o5'), 'não mostra a cancelada');
ok(!ids.includes('x1'), 'não mostra a de outra empresa');
const o4 = r.itens.find((x) => x.id === 'o4'); ok(o4 && o4.link === '', 'link de fora da NEXUM vem vazio');
await api('/api/ofertaVista', { tid, id: 'o1' }, T);
const d1 = await (await fetch(B + '/__doc/' + `tenants/${tid}/ofertasNexum/o1`)).json(); ok(!!d1.vistoPayEm, 'marca quando a empresa viu');
let neg = false; try { await api('/api/ofertaVista', { tid: 't_rh2', id: 'x1' }, T); } catch (er) { neg = er.status === 404; } ok(neg, 'não marca oferta de outra empresa');
let semLogin = false; try { await api('/api/ofertas', {}); } catch (er) { semLogin = er.status === 401; } ok(semLogin, 'sem login não lê');
const s = await (await fetch(B + '/saude')).json(); ok(s.ofertas === 'OF-23-dez', '/saude mostra ofertas OF-23-dez');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
