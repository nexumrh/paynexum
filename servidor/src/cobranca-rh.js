// Aviso da mensalidade na tela inicial do NEXUM RH (21/12/2026) e campanha de pontualidade.
// Rota /api/rh/mensalidade: o administrador logado no NEXUM RH vê a mensalidade da empresa dele quando faltam
// N dias (padrão 5) para vencer, até o pagamento. Vencida, o aviso muda de tom. Quem está em dia vê a campanha
// de pontualidade, se a NEXUM ligar no Portal do Dono (Integrações e configurações > Campanha de pontualidade).
// Só lê: não gera fatura, não cobra e não dá desconto sozinho.
import { db, C, erro, config, hoje, difDias, dataBr, nomeComp, brl, APP_URL, ORIGENS } from './base.js';

const vazio = { mostrar: false };

/** Mensalidades pagas até o vencimento, contadas da mais nova para trás, até a primeira paga com atraso. */
function sequenciaEmDia(pagas) {
  let n = 0;
  for (const f of pagas) { if (String(f.pagoData || '').slice(0, 10) <= f.vencimento) n++; else break; }
  return n;
}

export function campanhaPublica(cfg) {
  const c = cfg.campanhaPontual || {};
  if (!c.ligada) return null;
  return { titulo: String(c.titulo || '').slice(0, 80), texto: String(c.texto || '').slice(0, 300), premio: String(c.premio || '').slice(0, 120), regra: String(c.regra || '').slice(0, 200), minimoMeses: Math.max(1, Number(c.minimoMeses) || 1) };
}

/** Calcula o aviso a partir das faturas da empresa (separado para os testes). */
export function montarAviso(faturas, cfg, hj = hoje()) {
  const dias = Math.max(1, Math.min(15, Number(cfg.avisoRh?.diasAntes) || 5));
  const mens = faturas.filter((f) => f.situacao !== 'CANCELADA' && (f.tipo || 'MENSALIDADE') === 'MENSALIDADE');
  const abertas = mens.filter((f) => f.situacao === 'ABERTA').sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)));
  const pagas = mens.filter((f) => f.situacao === 'PAGA').sort((a, b) => String(b.vencimento).localeCompare(String(a.vencimento)));
  const vencidas = abertas.filter((f) => f.vencimento < hj);
  const emDia = vencidas.length === 0;
  const seq = sequenciaEmDia(pagas);
  const camp = campanhaPublica(cfg);
  const out = { mostrar: false, emDia, mesesEmDia: seq, diasAntes: dias };
  const alvo = vencidas[0] || abertas.find((f) => difDias(f.vencimento, hj) <= dias);
  if (alvo) {
    const faltam = difDias(alvo.vencimento, hj);
    out.mostrar = true;
    out.fatura = {
      id: alvo.id, valor: alvo.valor, valorTexto: brl(alvo.valor), vencimento: alvo.vencimento, vencimentoTexto: dataBr(alvo.vencimento),
      referencia: alvo.competencia ? nomeComp(alvo.competencia) : (alvo.descricao || ''), faltam,
      estado: faltam < 0 ? 'VENCIDA' : faltam === 0 ? 'HOJE' : 'PERTO',
      vencidas: vencidas.length,
      link: alvo.asaas?.invoiceUrl || `${APP_URL()}/?f=${encodeURIComponent(alvo.id)}`,
    };
  }
  if (camp && emDia) out.campanha = { ...camp, conquistou: seq >= camp.minimoMeses };
  return out;
}

export async function mensalidadeRh(token, auth) {
  let t; try { t = await auth.verifyIdToken(token); } catch { throw erro('Entre de novo no NEXUM RH.', 401, 'sessao'); }
  const u = (await db.collection('users').doc(t.uid).get()).data();
  if (!u || u.tipo !== 'rh' || u.ativo !== true || !u.tenantId || u.role !== 'admin' || u.contador) return vazio;
  if (u.exige2 === true && Number(u.ok2 || 0) !== Number(t.auth_time || -1)) return vazio;
  const ix = (await C.indice().doc(`NEXUM_RH_${String(u.tenantId).replace(/\//g, '_')}`).get()).data();
  const m = ix?.matricula, c = m ? (await C.clientes().doc(m).get()).data() : null;
  if (!c || c.situacaoAcesso === 'EXCLUIDO' || c.cancelamento?.em) return vazio;
  const cfg = await config();
  if (cfg.avisoRh && cfg.avisoRh.ligado === false) return vazio;
  const fs = (await C.faturas().where('matricula', '==', m).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  return { ...montarAviso(fs, cfg), sistema: ORIGENS[c.origem]?.nome || 'NEXUM RH', liberado: c.situacaoAcesso === 'LIBERADO', app: APP_URL() };
}
