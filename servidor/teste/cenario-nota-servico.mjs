// Nota de serviço no modelo de formulário (21/12/2026): demonstrativo depois da baixa, nota com número quando a NFS-e é registrada,
// e notas do Painel do Dono do NEXUM RH (coleção notasFiscais) no app do cliente, só da própria empresa.
// node teste/servir.mjs em outro terminal, depois: node teste/cenario-nota-servico.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status, j }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
async function senhaDoEmail(para) { const l = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }
const pdfOk = (b) => typeof b === 'string' && Buffer.from(b, 'base64').subarray(0, 5).toString() === '%PDF-';

await dono('config', { salvar: { empresa: { razao: 'NEXUM Tecnologia Ltda', cnpj: '12345678000199', endereco: 'Av. Brasil, 100', email: 'contato@nexum.test' } } });
await dono('liberacaoAuto', { ligada: false });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica')), cel = cl.find((c) => c.nome === 'Foz Celulares');
await dono('acesso', { acao: 'liberar', matriculas: [rh.matricula, cel.matricula] });
await dono('modoOrigem', { origem: 'NEXUMCELL', cobrar: true });
await dono('gerarMes', {});
const SP = await senhaDoEmail('rh@bemviver.test');
let e = await api('/api/entrar', { matricula: rh.matricula, senha: SP }); let T = 'Bearer ' + e.token;
T = 'Bearer ' + (await api('/api/trocarSenha', { atual: SP, nova: 'NexumForte9' }, T)).token;

// antes da baixa: não há nota
const fab = (await dono('cliente', { matricula: rh.matricula })).faturas.find((x) => x.situacao === 'ABERTA');
try { await api('/api/notaServico', { id: fab.id }, T); ok(false, 'nota de fatura aberta'); } catch (er) { ok(er.status === 404, 'fatura aberta não tem nota de serviço'); }

// baixa pelo dono → demonstrativo sem número (sem valor fiscal)
await dono('faturaAcao', { id: fab.id, acao: 'baixa', forma: 'PIX (manual)' });
let n = await api('/api/notaServico', { id: fab.id }, T); ok(pdfOk(n.base64) && n.oficial === false && /^Demonstrativo-/.test(n.nome), 'depois da baixa: demonstrativo em PDF, sem número oficial ' + n.nome);
const md = await dono('nota', { id: fab.id, acao: 'modelo' }); ok(pdfOk(md.base64) && md.oficial === false, 'dono vê o mesmo modelo');

// NFS-e registrada pelo dono → passa a ser nota com o número
await dono('nota', { id: fab.id, acao: 'anexar', numero: '000321', link: 'https://nfse.exemplo.gov.br/n/321', avisar: false });
n = await api('/api/notaServico', { id: fab.id }, T); ok(pdfOk(n.base64) && n.oficial === true && n.nome === 'Nota-fiscal-000321.pdf', 'com a NFS-e registrada: nota nº 000321');

// fatura de outra empresa (outro CNPJ) não abre
const fcel = (await dono('cliente', { matricula: cel.matricula })).faturas[0];
await dono('faturaAcao', { id: fcel.id, acao: 'baixa', forma: 'PIX (manual)' });
try { await api('/api/notaServico', { id: fcel.id }, T); ok(false, 'abriu nota de outro CNPJ'); } catch (er) { ok(er.status === 404, 'nota de outro CNPJ não abre'); }

// notas do Painel do Dono do NEXUM RH
const np = await api('/api/notasPainel', {}, T); ok(np.itens.length === 1 && np.itens[0].numero === '2026000777' && np.itens[0].temLink, 'lista só a nota do Painel da própria empresa: ' + JSON.stringify(np.itens.map((x) => x.numero)));
const ab = await api('/api/notaPainel', { id: 'pg_rh1_dez' }, T); ok(ab.url === 'https://nfse.exemplo.gov.br/n/777', 'abre o link oficial da nota do Painel');
const mo = await api('/api/notaPainel', { id: 'pg_rh1_dez', modelo: true }, T); ok(pdfOk(mo.base64), 'gera a nota do Painel no modelo NEXUM');
try { await api('/api/notaPainel', { id: 'pg_outra' }, T); ok(false, 'abriu nota de outra empresa'); } catch (er) { ok(er.status === 404, 'nota do Painel de outra empresa não abre'); }
try { await api('/api/notasPainel', {}); ok(false, 'sem login'); } catch (er) { ok(er.status === 401, 'sem login não lista'); }

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
