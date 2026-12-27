// Servidor local de teste: o Worker com banco em memória e Asaas/Brevo/IA/sistemas simulados.
// node teste/servir.mjs  → http://localhost:8787
import http from 'http';
const BANCO = globalThis.__BANCO = new Map();
const fetchReal = globalThis.fetch;
const LOG = globalThis.__LOG = [];
let pagSeq = 0; const PAGS = new Map();
const resp = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const EMPRESAS_CELL = [
  { id: 'e_20261101120000', nome: 'Foz Celulares', razao: 'Foz Celulares Ltda', doc: '11222333000181', email: 'contato@fozcel.test', telefone: '45999990001', responsavel: 'Carla Mendes', plano: 'Loja', valor: 79.99, diaVencimento: 5, situacao: 'EM_DIA', ativo: true },
  { id: 'e_20261102120000', nome: 'Mega Cell Centro', razao: 'Mega Cell Comércio ME', doc: '22333444000172', email: 'financeiro@megacell.test', telefone: '45999990002', responsavel: 'Rafael Souza', plano: 'Loja', valor: 159.98, diaVencimento: 15, situacao: 'EM_DIA', ativo: true },
];
const EMPRESAS_DC = [
  { id: 'TID001', nome: 'Ponto Digital', razao: 'Ponto Digital Eireli', doc: '33444555000181', email: 'adm@pontodigital.test', telefone: '45999990003', responsavel: 'Juliana Prado', plano: 'Profissional', valor: 199.9, diaVencimento: 10, situacao: 'ATIVA', ativo: true },
];
globalThis.fetch = async (url, op = {}) => {
  const u = String(url), corpo = op.body ? JSON.parse(op.body) : null;
  if (u.includes('asaas.com')) {
    const p = u.replace(/^.*\/v3/, '');
    LOG.push(['asaas', op.method || 'GET', p]);
    if (p.startsWith('/customers')) return resp(op.method === 'POST' ? { id: 'cus_' + (++pagSeq) } : { data: [] });
    if (p === '/payments' && op.method === 'POST') { const id = 'pay_' + (++pagSeq); PAGS.set(id, { id, status: 'PENDING', value: corpo.value, dueDate: corpo.dueDate, billingType: corpo.billingType, invoiceUrl: 'https://sandbox.asaas.com/i/' + id }); return resp(PAGS.get(id)); }
    let m;
    if (p === '/creditCard/tokenizeCreditCard') { if (corpo.creditCard.holderName === 'RECUSADO') return resp({ errors: [{ description: 'Cartão recusado pela operadora.' }] }, 400); return resp({ creditCardNumber: corpo.creditCard.number.slice(-4), creditCardBrand: 'VISA', creditCardToken: 'tok_' + corpo.creditCard.number.slice(-4) }); }
    if ((m = /^\/payments\/(\w+)\/payWithCreditCard$/.exec(p))) { if (corpo.creditCardToken === 'tok_0000' || corpo.creditCard?.holderName === 'RECUSADO') return resp({ errors: [{ description: 'Transação não autorizada.' }] }, 400); const x = PAGS.get(m[1]); if (!x) return resp({ errors: [{ description: 'não encontrado' }] }, 404); x.status = 'CONFIRMED'; x.billingType = 'CREDIT_CARD'; x.paymentDate = '2026-12-08'; return resp(x); }
    if (p === '/pix/automatic/authorizations' && op.method === 'POST') { globalThis.__PA = { id: 'pa_1', status: 'CREATED' }; return resp({ id: 'pa_1', status: 'CREATED', immediateQrCode: { payload: '00020101021226990014br.gov.bcb.pix2577pix-automatico.teste/recorrencia/123456789012345', encodedImage: 'i'.repeat(300) } }); }
    if ((m = /^\/pix\/automatic\/authorizations\/(\w+)$/.exec(p))) { if (op.method === 'DELETE') { globalThis.__PA.status = 'CANCELLED'; return resp({ deleted: true }); } return resp(globalThis.__PA || {}); }
    if ((m = /^\/payments\/(\w+)\/identificationField$/.exec(p))) return resp({ identificationField: '00190000090275928800021932978170187890000005000', barCode: '00191878900000050000000002759288002193297817', nossoNumero: '123' });
    if ((m = /^\/payments\/(\w+)\/pixQrCode$/.exec(p))) return resp({ payload: '00020126580014br.gov.bcb.pix0136nexum-teste-pix5204000053039865802BR5905NEXUM6009FOZ62070503***6304ABCD', encodedImage: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' });
    if ((m = /^\/payments\/(\w+)$/.exec(p))) { if (op.method === 'DELETE') { PAGS.delete(m[1]); return resp({ deleted: true }); } return PAGS.has(m[1]) ? resp(PAGS.get(m[1])) : resp({ errors: [{ description: 'não encontrado' }] }, 404); }
    if (p === '/finance/balance') return resp({ balance: 1234.56 });
    if (p === '/invoices') return resp({ id: 'inv_1', status: 'SCHEDULED' });
    return resp({});
  }
  if (u.includes('api.brevo.com')) { LOG.push(['brevo', corpo?.subject || corpo?.contactNumbers, (corpo?.attachment || []).map((a) => a.name), (corpo?.to || []).map((t) => t.email).join(','), corpo?.htmlContent || corpo?.textContent || '']); return resp({ messageId: 'x' }); }
  if (u.includes('api.groq.com')) { LOG.push(['ia', corpo.messages.at(-1).content]); return resp({ choices: [{ message: { content: 'Sua próxima fatura vence no dia indicado em Faturas. Você pode pagar com PIX, que compensa na hora.' } }] }); }
  if (u.startsWith('https://cell.test') || u.startsWith('https://datacon.test')) {
    LOG.push(['origem', u, corpo.acao, corpo.id || '']);
    if (corpo.acao === 'clientes') return resp({ itens: u.includes('cell') ? EMPRESAS_CELL : EMPRESAS_DC });
    if (corpo.acao === 'teste') return resp({ sistema: u.includes('cell') ? 'NexumCell' : 'DATACON', mensagem: 'Conectado.' });
    if (corpo.acao === 'pagamento') return resp({ ok: true, liberou: true });
    // licenças em bônus do Plano Fidelidade (servidor novo da NexumCell)
    if (corpo.acao === 'licencasBrinde') { if (globalThis.__FALHAR_LIC) return resp({ erro: 'Ação inválida.' }, 400); const ja = (globalThis.__LIC ||= {})[corpo.ref]; globalThis.__LIC[corpo.ref] = corpo.q; return resp({ ok: true, loja: 'Foz Celulares Matriz', lojaId: 'l_1', q: corpo.q, ...(ja ? { repetido: true } : {}) }); }
    // servidor antigo da NexumCell: ainda não conhece as ações de cancelamento
    if (['cancelar', 'bloquear', 'desbloquear', 'excluir'].includes(corpo.acao)) return resp({ ok: true, lojas: 1, logins: 2 });
    return resp({ ok: true });
  }
  return fetchReal(url, op);
};
Object.assign(process.env, { ASAAS_API_KEY: '$aact_hmlg_teste', ASAAS_WEBHOOK_TOKEN: 'tok', BREVO_API_KEY: 'x', BREVO_REMETENTE: 'pay@nexum.test', GROQ_API_KEY: 'x', NEXUM_PAY_SEGREDO: 'a'.repeat(40), DONO_EMAIL: 'dono@nexum.test', NEXUMCELL_URL: 'https://cell.test/api/nexum-pay', DATACON_URL: 'https://datacon.test/nexumPay', APP_URL: 'http://localhost:8788' });
// NEXUM RH: empresas no mesmo banco
BANCO.set('tenants/t_rh1', { nome: 'Clínica Bem Viver', cnpj: '44555666000154', plano: 'profissional', email: 'rh@bemviver.test', telefone: '45999990004', expiraTs: '2026-12-08T03:00:00.000Z', trial: false });
BANCO.set('tenants/t_rh2', { nome: 'Auto Peças Iguaçu', cnpj: '55666777000181', plano: 'essencial', email: 'contato@autopecas.test', telefone: '45999990005', expiraTs: '2026-12-20T03:00:00.000Z', trial: false });
BANCO.set('users/rh2adm', { tipo: 'rh', role: 'admin', ativo: true, tenantId: 't_rh2', email: 'adm@autopecas.test', nome: 'Paulo Adm' });
BANCO.set('users/rh2func', { tipo: 'rh', role: 'operador', ativo: true, tenantId: 't_rh2', email: 'func@autopecas.test' });
BANCO.set('notasFiscais/pg_rh1_dez', { tid: 't_rh1', empresa: 'Clínica Bem Viver', pagamentoId: 'pg_rh1_dez', numero: '2026000777', codigo: 'XK9-22', valor: 349, competencia: '08/12/2026 a 07/01/2027', emitidaEm: '2026-12-10T12:00:00.000Z', link: 'https://nfse.exemplo.gov.br/n/777', pdf: '', registradaEm: '2026-12-10T13:00:00.000Z' });
BANCO.set('notasFiscais/pg_outra', { tid: 't_outra', empresa: 'Outra Empresa', pagamentoId: 'pg_outra', numero: '2026000999', valor: 99, competencia: '', emitidaEm: '2026-12-11T12:00:00.000Z', link: '', pdf: 'data:application/pdf;base64,JVBERi0xLjQgb3V0cmE=' });
BANCO.set('users/rh1adm', { tipo: 'rh', role: 'admin', ativo: true, tenantId: 't_rh1', email: 'adm@bemviver.test', exige2: true, ok2: 1000 });
BANCO.set('plataforma/equipe', { membros: { 'sup@teste.com': { papel: 'suporte', nome: 'Ana Suporte', ativo: true } } });
BANCO.set('plataforma/waWebStatus', { status: 'conectado', vivoEm: new Date().toISOString() });

const { default: worker } = await import('./servidor-teste.mjs');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^[A-Z_]+$/.test(k)));
const ctx = { waitUntil: (p) => p.catch?.(() => null) };
http.createServer(async (rq, rs) => {
  let b = ''; rq.on('data', (c) => (b += c)); await new Promise((r) => rq.on('end', r));
  if (rq.url.startsWith('/__falharLic')) { globalThis.__FALHAR_LIC = rq.url.endsWith('=1'); rs.writeHead(200); return rs.end('ok'); }
  if (rq.url === '/__contas') { Object.assign(globalThis.__CONTAS = globalThis.__CONTAS || {}, JSON.parse(b || '{}')); rs.writeHead(200); return rs.end('ok'); }
  if (rq.url === '/__revog') { rs.writeHead(200, { 'content-type': 'application/json' }); return rs.end(JSON.stringify(globalThis.__REVOG || [])); }
  if (rq.url === '/__log') { rs.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return rs.end(JSON.stringify(LOG)); }
  if (rq.url.startsWith('/__doc/')) { rs.writeHead(200, { 'content-type': 'application/json' }); return rs.end(JSON.stringify(BANCO.get(rq.url.slice(7)) || null)); }
  if (rq.url.startsWith('/__banco?p=')) { const col = decodeURIComponent(rq.url.split('=')[1]); rs.writeHead(200, { 'content-type': 'application/json' }); return rs.end(JSON.stringify([...BANCO.entries()].filter(([k]) => k.startsWith(col + '/')).map(([k, v]) => ({ id: k.slice(col.length + 1), ...v })))); }
  if (rq.url.startsWith('/__mexer?p=')) { const k = decodeURIComponent(rq.url.split('=')[1]); BANCO.set(k, { ...(BANCO.get(k) || {}), ...JSON.parse(b || '{}') }); rs.writeHead(200); return rs.end('ok'); }
  if (rq.url === '/__rotinas') { await worker.scheduled({ cron: '0 * * * *' }, env, ctx); rs.writeHead(200, { 'access-control-allow-origin': '*' }); return rs.end('ok'); }
  if (rq.url.startsWith('/__pagar/')) { const id = rq.url.split('/').pop(); const p = PAGS.get(id); if (p) { p.status = 'RECEIVED'; p.paymentDate = new Date().toISOString().slice(0, 10); } rs.writeHead(200); return rs.end(p ? 'pago' : 'sem'); }
  const r = await worker.fetch(new Request('http://localhost:8787' + rq.url, { method: rq.method, headers: rq.headers, body: ['GET', 'HEAD'].includes(rq.method) ? undefined : b }), env, ctx);
  rs.writeHead(r.status, Object.fromEntries(r.headers)); rs.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log('servidor de teste em http://localhost:8787'));
