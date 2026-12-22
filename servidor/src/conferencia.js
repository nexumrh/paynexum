// Conferência diária com o Asaas (22/12/2026). Compara o que o Asaas recebeu com as baixas do Nexum Pay e aponta:
//  1. pago no Asaas e aberto aqui (a baixa automática corrige sozinha na conferência das abertas; aqui fica o registro);
//  2. baixado aqui como Asaas, mas o Asaas não mostra pago (estornado, removido ou ainda pendente);
//  3. valor pago diferente do valor que o Asaas recebeu;
//  4. recebido no Asaas sem fatura do Nexum Pay (pagamento avulso, outra cobrança ou referência perdida).
// Roda na rotina diária (junto com a régua) e pelo botão "Conferir agora" do Portal do Dono. Só lê o Asaas: não corrige nada sozinha.
import { C, agora, hoje, r2, brl, dataBr, notificarDono } from './base.js';
import { asaas, asaasLigado, PAGO, STATUS_NOME } from './asaas.js';

const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function pagamentosAsaas(de, ate) {
  const out = [];
  for (let off = 0; off < 2000; off += 100) {
    const j = await asaas(`/payments?paymentDate%5Bge%5D=${de}&paymentDate%5Ble%5D=${ate}&limit=100&offset=${off}`);
    out.push(...(j.data || []));
    if (!j.hasMore) break;
  }
  return out.filter((p) => PAGO.includes(p.status));
}

export async function conferenciaAsaas({ dias = 7, avisar = false } = {}) {
  if (!asaasLigado()) return { ligado: false, itens: [], em: agora() };
  const ate = hoje(), de = somaDias(ate, -Math.min(Math.max(Number(dias) || 7, 1), 60));
  const recebidos = await pagamentosAsaas(de, ate);
  const fats = (await C.faturas().get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((f) => f.asaas?.id);
  const porAsaas = new Map(fats.map((f) => [f.asaas.id, f]));
  const itens = [];
  for (const p of recebidos) {
    const f = porAsaas.get(p.id);
    if (!f) { if (!/^npay:/.test(p.externalReference || '')) itens.push({ tipo: 'SEM_FATURA', asaasId: p.id, valor: p.value, data: p.paymentDate, descricao: p.description || '', cliente: p.customer || '', texto: `Recebido no Asaas sem fatura do Nexum Pay: ${brl(p.value)} em ${dataBr(p.paymentDate)}${p.description ? ' (' + p.description + ')' : ''}.` }); continue; }
    if (f.situacao === 'ABERTA') itens.push({ tipo: 'PAGO_SEM_BAIXA', fatura: f.id, matricula: f.matricula, asaasId: p.id, valor: p.value, data: p.paymentDate, texto: `Pago no Asaas e ainda aberta aqui: ${f.id} · ${brl(p.value)} em ${dataBr(p.paymentDate)}.` });
    else if (f.situacao === 'PAGA' && Math.abs(r2(f.valorPago ?? f.valor) - r2(p.value)) > 0.05) itens.push({ tipo: 'VALOR_DIFERENTE', fatura: f.id, matricula: f.matricula, asaasId: p.id, valor: p.value, valorAqui: f.valorPago ?? f.valor, data: p.paymentDate, texto: `Valor diferente: ${f.id} baixada por ${brl(f.valorPago ?? f.valor)}, o Asaas recebeu ${brl(p.value)}.` });
  }
  // baixas do período feitas como Asaas que o Asaas não confirma
  const recIds = new Set(recebidos.map((p) => p.id));
  const baixadas = fats.filter((f) => f.situacao === 'PAGA' && /asaas/i.test(f.forma || '') && String(f.pagoData || '') >= de && !recIds.has(f.asaas.id));
  for (const f of baixadas.slice(0, 40)) {
    try {
      const p = await asaas('/payments/' + f.asaas.id);
      if (!PAGO.includes(p.status)) itens.push({ tipo: 'BAIXA_SEM_PAGAMENTO', fatura: f.id, matricula: f.matricula, asaasId: f.asaas.id, valor: f.valorPago ?? f.valor, data: f.pagoData, status: STATUS_NOME[p.status] || p.status, texto: `Baixada aqui, mas no Asaas está "${STATUS_NOME[p.status] || p.status}": ${f.id} · ${brl(f.valorPago ?? f.valor)}.` });
    } catch (e) { itens.push({ tipo: 'BAIXA_SEM_PAGAMENTO', fatura: f.id, matricula: f.matricula, asaasId: f.asaas.id, valor: f.valorPago ?? f.valor, data: f.pagoData, status: 'não encontrada no Asaas', texto: `Baixada aqui, mas a cobrança não foi encontrada no Asaas: ${f.id}.` }); }
  }
  const r = { ligado: true, de, ate, recebidos: recebidos.length, totalRecebido: r2(recebidos.reduce((s, p) => s + (Number(p.value) || 0), 0)), itens, em: agora() };
  await C.estado().set({ conferencia: { ...r, itens: itens.slice(0, 100) } }, { merge: true });
  if (avisar && itens.length) await notificarDono('INTEGRACAO', `Conferência com o Asaas: ${itens.length} diferença(s)`, itens.slice(0, 3).map((i) => i.texto).join(' ') + (itens.length > 3 ? ` E mais ${itens.length - 3}.` : ''), {});
  return r;
}

export const ROTAS_DONO_CONF = {
  /** Última conferência guardada (rápido) ou uma nova na hora ({ agora: true }). */
  async conferenciaAsaas(d) {
    if (d && d.agora) return conferenciaAsaas({ dias: d.dias || 7 });
    const est = (await C.estado().get()).data() || {};
    return est.conferencia || { ligado: asaasLigado(), itens: [], em: 0 };
  },
};
