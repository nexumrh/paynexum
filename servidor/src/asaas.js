// Asaas: clientes, cobranças (boleto + PIX + cartão), segunda via, cancelamento e conferência.
import { env, erro, C, config, soD, r2, hoje, texto, registrar, nomeComp, ORIGENS } from './base.js';

export const asaasLigado = () => !!env('ASAAS_API_KEY');
export const asaasBase = () => env('ASAAS_URL') || (/_hmlg_/.test(env('ASAAS_API_KEY')) ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3');
export const asaasSandbox = () => /sandbox/.test(asaasBase());

export async function asaas(caminho, opts = {}) {
  if (!asaasLigado()) throw erro('O Asaas ainda não está configurado no servidor do Nexum Pay (segredo ASAAS_API_KEY).', 503);
  const r = await fetch(asaasBase() + caminho, { ...opts, headers: { access_token: env('ASAAS_API_KEY'), 'Content-Type': 'application/json', 'User-Agent': 'NexumPay', ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw erro('Asaas: ' + (j.errors?.map((e) => e.description).join(' ') || r.status), r.status === 404 ? 404 : 502);
  return j;
}

export const PAGO = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'];
export const STATUS_NOME = { PENDING: 'Aguardando pagamento', OVERDUE: 'Vencido', RECEIVED: 'Pago', CONFIRMED: 'Pago (confirmado)', RECEIVED_IN_CASH: 'Pago (em dinheiro)', REFUNDED: 'Estornado', DELETED: 'Cancelado', AWAITING_RISK_ANALYSIS: 'Em análise' };
const FORMA = { BOLETO: 'Boleto', PIX: 'PIX', CREDIT_CARD: 'Cartão de crédito', DEBIT_CARD: 'Cartão de débito', UNDEFINED: 'Asaas' };
export const formaAsaas = (p) => { const f = FORMA[p?.billingType]; return !f || f === 'Asaas' ? 'Asaas' : f + ' (Asaas)'; };

/** Cliente do Asaas do cliente Nexum Pay (procura pelo CPF/CNPJ; cria se não existir). */
export async function clienteAsaas(cli) {
  if (cli.asaasCliente) return cli.asaasCliente;
  const doc = soD(cli.doc);
  if (doc.length !== 11 && doc.length !== 14) throw erro(`O cliente ${cli.nome} está sem CPF/CNPJ válido. Corrija na ficha antes de gerar o boleto.`);
  let c = (await asaas('/customers?cpfCnpj=' + doc)).data?.[0];
  if (!c) c = await asaas('/customers', { method: 'POST', body: JSON.stringify({ name: cli.razao || cli.nome, cpfCnpj: doc, email: cli.email || undefined, mobilePhone: soD(cli.telefone) || undefined, externalReference: 'npay:' + cli.matricula, notificationDisabled: true, company: cli.nome }) });
  await C.clientes().doc(cli.matricula).set({ asaasCliente: c.id }, { merge: true });
  return c.id;
}

/** Dados de pagamento de uma cobrança: linha digitável, código de barras e PIX (copia e cola + QR). */
export async function dadosPagamento(id) {
  const p = await asaas('/payments/' + id);
  const out = { id: p.id, status: p.status, statusNome: STATUS_NOME[p.status] || p.status, invoiceUrl: p.invoiceUrl || '', bankSlipUrl: p.bankSlipUrl || '', valor: p.value, vencimento: p.dueDate, tipo: p.billingType, linhaDigitavel: '', codigoBarras: '', pixCopiaCola: '', pixImg: '' };
  if (!PAGO.includes(p.status) && p.status !== 'DELETED') {
    if (['BOLETO', 'UNDEFINED'].includes(p.billingType)) { try { const i = await asaas(`/payments/${id}/identificationField`); out.linhaDigitavel = i.identificationField || ''; out.codigoBarras = i.barCode || ''; out.nossoNumero = i.nossoNumero || ''; } catch { } }
    try { const q = await asaas(`/payments/${id}/pixQrCode`); out.pixCopiaCola = q.payload || ''; out.pixImg = q.encodedImage || ''; out.pixExpira = q.expirationDate || ''; } catch { }
  }
  return out;
}

/** Gera (ou reaproveita) a cobrança do Asaas de uma fatura e grava os dados de pagamento nela. */
export async function gerarBoleto(faturaId, por = 'Sistema') {
  const ref = C.faturas().doc(faturaId), f = (await ref.get()).data();
  if (!f) throw erro('Fatura não encontrada.', 404);
  if (f.situacao !== 'ABERTA') throw erro('Esta fatura não está em aberto.');
  if (f.asaas?.id && !['DELETED', 'REFUNDED'].includes(f.asaas.status)) {
    try { const d = await dadosPagamento(f.asaas.id); if (d.status !== 'DELETED') { await ref.set({ asaas: { ...f.asaas, ...d } }, { merge: true }); return { ...f.asaas, ...d }; } } catch (e) { if (e.status !== 404) throw e; }
  }
  const cli = (await C.clientes().doc(f.matricula).get()).data();
  if (!cli) throw erro('Cliente da fatura não encontrado.', 404);
  const cfg = await config(), customer = await clienteAsaas({ ...cli, matricula: f.matricula });
  const venc = f.vencimento < hoje() ? hoje() : f.vencimento;
  const corpo = { customer, billingType: cfg.cobranca.tipo || 'UNDEFINED', value: r2(f.valor), dueDate: venc, externalReference: 'npay:' + faturaId,
    description: texto(`${ORIGENS[f.origem]?.nome || 'NEXUM'} · ${f.descricao || 'Mensalidade'}${f.competencia ? ' · ' + nomeComp(f.competencia) : ''} · matrícula ${f.matricula}`, 480),
    fine: { value: Number(cfg.cobranca.multa) || 0 }, interest: { value: Number(cfg.cobranca.juros) || 0 } };
  if (Number(cfg.cobranca.desconto) > 0) corpo.discount = { value: Number(cfg.cobranca.desconto), dueDateLimitDays: 0, type: 'PERCENTAGE' };
  const p = await asaas('/payments', { method: 'POST', body: JSON.stringify(corpo) });
  const d = await dadosPagamento(p.id);
  const dados = { ...d, ambiente: /sandbox/.test(asaasBase()) ? 'SANDBOX' : 'PRODUCAO', criadoEm: Date.now(), por };
  await ref.set({ asaas: dados }, { merge: true });
  await registrar('Boleto gerado no Asaas', `${f.matricula} · ${faturaId} · ${p.id}`, por, faturaId);
  return dados;
}

/** Cancela a cobrança no Asaas (a fatura continua, sem boleto). */
export async function cancelarBoleto(faturaId, por = 'Sistema') {
  const ref = C.faturas().doc(faturaId), f = (await ref.get()).data();
  if (!f) throw erro('Fatura não encontrada.', 404);
  if (f.situacao === 'PAGA') throw erro('Fatura já paga: não dá para cancelar o boleto.');
  if (f.asaas?.id) { try { await asaas('/payments/' + f.asaas.id, { method: 'DELETE' }); } catch (e) { if (e.status !== 404) throw e; } }
  await ref.set({ asaas: f.asaas?.id ? { ...f.asaas, status: 'DELETED', statusNome: 'Cancelado', canceladoEm: Date.now(), canceladoPor: por, linhaDigitavel: '', codigoBarras: '', pixCopiaCola: '', pixImg: '' } : null }, { merge: true });
  await registrar('Boleto cancelado no Asaas', `${f.matricula} · ${faturaId}`, por, faturaId);
}

export async function saldoAsaas() { return asaas('/finance/balance'); }

/** NFS-e pelo Asaas (opcional): agenda a nota da cobrança paga. A prefeitura precisa estar configurada na conta Asaas. */
export async function agendarNfse(f, faturaId) {
  const cfg = await config();
  if (!cfg.nfse.ligada || !f.asaas?.id) return null;
  const nf = await asaas('/invoices', { method: 'POST', body: JSON.stringify({ payment: f.asaas.id, serviceDescription: texto(cfg.nfse.descricao + (f.competencia ? ` · ${nomeComp(f.competencia)}` : ''), 300), observations: `Nexum Pay · matrícula ${f.matricula} · fatura ${faturaId}`, value: r2(f.valorPago || f.valor), deductions: 0, effectiveDate: hoje(),
    municipalServiceCode: cfg.nfse.codigoServico || undefined, municipalServiceName: cfg.nfse.nomeServico || undefined, taxes: { retainIss: false, iss: Number(cfg.nfse.iss) || 0, cofins: 0, csll: 0, inss: 0, ir: 0, pis: 0 } }) });
  return { id: nf.id, status: nf.status, em: Date.now() };
}
