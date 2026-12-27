// NEXUM PAY — falha no pagamento vira ajuda (27/12/2026).
// O registro das falhas é do falhas.js (pay_falhas, Portal do Dono > Financeiro > Falhas de pagamento, aviso quando muita gente falha).
// Este módulo acrescenta, por cima das rotas de pagamento do app (pagar, pagarCartao, cartaoSalvar):
//   · o código de ajuda (ajuda: recusado|limite|dados|indisponivel|outro) que o app usa para mostrar "O que fazer";
//   · o aviso à equipe (Solution) de cada cliente que não conseguiu pagar: notificação FALHA_PAGAMENTO no sino,
//     no máximo uma por empresa, fatura e forma de pagamento a cada 6 horas (pay_falhas_aviso guarda quando avisou).
// Erro de digitação (400), de sessão, de acesso ou "não encontrado" não avisa ninguém.
import { C, db, agora, texto, r2, notificarDono, ORIGENS, exigirCliente } from './base.js';

const AVISO_HORAS = 6;
/** Mensagem/status do erro → código do "O que fazer" no app. */
export function codigoAjuda(msg = '', status = 0) {
  const m = String(msg).toLowerCase();
  if (status === 503 || status === 409 || /indispon[ií]vel|não está liberado|nao esta liberado/.test(m)) return 'indisponivel';
  if (/limite|saldo|insuficiente|insufficient/.test(m)) return 'limite';
  if (/inv[aá]lid|vencid|expirad|c[oó]digo de seguran|cvv/.test(m)) return 'dados';
  if (status === 402 || /recusad|não autorizad|nao autorizad|negad|declin|denied/.test(m)) return 'recusado';
  return 'outro';
}

async function avisarEquipe(c, faturaId, f, tipo, motivo) {
  const chave = `${c?.matricula || 'sem'}_${faturaId || 'sem'}_${tipo}`.replace(/[^\w-]/g, '_').slice(0, 140), ref = db.collection('pay_falhas_aviso').doc(chave);
  const ult = (await ref.get()).data()?.em || 0;
  if (agora() - ult < AVISO_HORAS * 3600e3) return true; // já avisado há pouco: a equipe já sabe
  await ref.set({ em: agora(), matricula: c?.matricula || '', fatura: faturaId || '', tipo });
  const nomeTipo = { PIX: 'PIX ou boleto', CARTAO: 'cartão' }[tipo] || 'pagamento', valor = r2(f?.valor || 0);
  await notificarDono('FALHA_PAGAMENTO', `Cliente não conseguiu pagar (${nomeTipo}): ${texto(c?.nome || c?.matricula || 'cliente', 60)}`,
    `${c?.nome || ''} (${c?.matricula || ''}, ${ORIGENS[c?.origem]?.nome || 'NEXUM'}) tentou pagar${valor ? ' R$ ' + valor.toFixed(2).replace('.', ',') : ''} com ${nomeTipo} no app e deu erro: ${texto(motivo, 200)}. O app mostrou o que fazer. Se precisar, fale com o cliente.`,
    { matricula: c?.matricula || '', fatura: faturaId || '' });
  return true;
}

/** Embrulha uma rota de pagamento do app. */
export function comAjuda(rota, tipo) {
  return async (d, req) => {
    try { return await rota(d, req); }
    catch (e) {
      const st = e.status || 500;
      if ([400, 401, 403, 404].includes(st) || ['sessao', 'trocarSenha', 'manutencao', 'papel'].includes(e.codigo)) throw e;
      let f = null, c = null;
      try { if (d?.id) f = (await C.faturas().doc(String(d.id)).get()).data() || null; } catch { }
      try { if (f?.matricula) { const x = (await C.clientes().doc(f.matricula).get()).data(); if (x) c = { matricula: f.matricula, ...x }; } } catch { }
      if (!c) { try { c = await exigirCliente(req, { soLiberado: false }); } catch { } }
      e.ajuda = codigoAjuda(e.message, st);
      try { e.avisado = await avisarEquipe(c, d?.id ? String(d.id) : '', f, tipo, e.message); } catch { e.avisado = false; }
      throw e;
    }
  };
}
