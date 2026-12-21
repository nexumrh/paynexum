// Programa Cliente Ouro (21/12/2026): desconto numa mensalidade para quem paga em dia, por mérito (sem sorteio).
// Tudo editável no Portal do Dono do NEXUM PAY (Integrações e configurações > Cliente Ouro); vem DESLIGADO.
// Regras (padrão):
//   - Quem participa: acesso liberado, sem pedido de cancelamento, nenhuma mensalidade vencida em aberto,
//     sistema marcado no programa e, se "comFidelidade" estiver desligado, sem Plano Fidelidade ativo.
//   - Sequência: mensalidades seguidas (as mais recentes) pagas até o vencimento + tolerância. Um atraso zera a contagem.
//   - Níveis: Ouro 10% (6 seguidas), Ouro Plus 20% (12), Ouro Max 30% (24, com pagamento automático ligado).
//   - O desconto entra sozinho numa mensalidade nova a cada "cicloMeses" (padrão 6), no nível que a empresa tem quando a mensalidade é gerada.
import { C, config, hoje, addDias, r2, brl, nomeComp, registrar } from './base.js';
const fidAtiva = (c, hj = hoje()) => !!(c?.fidelidade && !c.fidelidade.encerradaEm && c.fidelidade.fim >= hj); // igual a fidelidade.js (sem importar, para não criar ciclo)

export const OURO_PADRAO = {
  ligado: false, toleranciaDias: 0, cicloMeses: 6, comFidelidade: false,
  sistemas: { NEXUM_RH: true, NEXUMCELL: true, DATACON: true, AVULSO: false },
  niveis: [
    { nome: 'Ouro', meses: 6, pct: 10, exigeAuto: false },
    { nome: 'Ouro Plus', meses: 12, pct: 20, exigeAuto: false },
    { nome: 'Ouro Max', meses: 24, pct: 30, exigeAuto: true },
  ],
  titulo: 'Cliente Ouro NEXUM',
  texto: 'Pague as mensalidades em dia e ganhe desconto numa mensalidade a cada 6 meses: 10%, 20% ou 30%.',
};

export function cfgOuro(cfg) {
  const o = { ...OURO_PADRAO, ...(cfg.clienteOuro || {}) };
  o.sistemas = { ...OURO_PADRAO.sistemas, ...(cfg.clienteOuro?.sistemas || {}) };
  const nv = Array.isArray(cfg.clienteOuro?.niveis) && cfg.clienteOuro.niveis.length ? cfg.clienteOuro.niveis : OURO_PADRAO.niveis;
  o.niveis = nv.map((n) => ({ nome: String(n.nome || 'Ouro').slice(0, 30), meses: Math.max(1, Math.min(60, Number(n.meses) || 1)), pct: Math.max(0, Math.min(50, Number(n.pct) || 0)), exigeAuto: !!n.exigeAuto }))
    .filter((n) => n.pct > 0).sort((a, b) => a.meses - b.meses);
  o.toleranciaDias = Math.max(0, Math.min(15, Number(o.toleranciaDias) || 0));
  o.cicloMeses = Math.max(1, Math.min(24, Number(o.cicloMeses) || 6));
  return o;
}

const autoLigado = (c) => !!(c.debitoAuto || c.pixAuto?.status === 'ATIVO');
const mesesEntre = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + (Number(b.slice(5, 7)) - Number(a.slice(5, 7)));

/** Situação da empresa no programa, olhando as mensalidades antes da competência "ate" (ou todas). */
export async function situacaoOuro(c, cfg, ate = '') {
  const o = cfgOuro(cfg), hj = hoje(), motivos = [];
  if (c.situacaoAcesso !== 'LIBERADO') motivos.push('acesso ainda não liberado');
  if (c.cancelamento?.em) motivos.push('pedido de cancelamento');
  if (!o.sistemas[c.origem || 'AVULSO']) motivos.push('sistema fora do programa');
  if (!o.comFidelidade && fidAtiva(c)) motivos.push('já tem o desconto do Plano Fidelidade');
  const fs = (await C.faturas().where('matricula', '==', c.matricula).get()).docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((f) => f.tipo === 'MENSALIDADE' && f.situacao !== 'CANCELADA' && f.competencia && (!ate || f.competencia < ate));
  if (fs.some((f) => f.situacao === 'ABERTA' && f.vencimento < hj)) motivos.push('mensalidade vencida em aberto');
  let seguidas = 0;
  for (const f of fs.filter((x) => x.situacao === 'PAGA' || x.vencimento < hj).sort((a, b) => b.competencia.localeCompare(a.competencia))) {
    if (f.situacao === 'PAGA' && String(f.pagoData || '9999') <= addDias(f.vencimento, o.toleranciaDias)) seguidas++; else break;
  }
  const auto = autoLigado(c), nivel = [...o.niveis].reverse().find((n) => seguidas >= n.meses && (!n.exigeAuto || auto)) || null;
  const prox = o.niveis.find((n) => !nivel || n.meses > nivel.meses) || null;
  return { ligado: o.ligado, elegivel: !motivos.length, motivos, seguidas, nivel, proximo: prox ? { ...prox, faltam: Math.max(0, prox.meses - seguidas), precisaAuto: prox.exigeAuto && !auto } : null,
    autoLigado: auto, ultimoPremio: c.clienteOuro?.ultimoPremio || null, cicloMeses: o.cicloMeses, toleranciaDias: o.toleranciaDias, niveis: o.niveis, titulo: o.titulo, texto: o.texto };
}

/** Na criação de uma mensalidade: devolve o prêmio que entra nela (ou null). */
export async function premioOuro(c, comp, valor) {
  const cfg = await config(), o = cfgOuro(cfg);
  if (!o.ligado || !comp) return null;
  const s = await situacaoOuro(c, cfg, comp);
  if (!s.elegivel || !s.nivel) return null;
  const ult = c.clienteOuro?.ultimoPremio;
  if (ult?.competencia && mesesEntre(ult.competencia, comp) < o.cicloMeses) return null;
  const desconto = r2((valor * s.nivel.pct) / 100);
  if (!(desconto > 0) || !(valor - desconto > 0)) return null;
  return { nivel: s.nivel.nome, pct: s.nivel.pct, desconto, seguidas: s.seguidas, valorCheio: valor };
}

/** Grava o prêmio dado (depois que a fatura foi criada). */
export async function registrarPremio(matricula, comp, fid, pr) {
  await C.clientes().doc(matricula).set({ clienteOuro: { ultimoPremio: { competencia: comp, fatura: fid, nivel: pr.nivel, pct: pr.pct, desconto: pr.desconto, seguidas: pr.seguidas, em: Date.now() } } }, { merge: true });
  await registrar('Cliente Ouro', `${matricula} · ${nomeComp(comp)} · ${pr.nivel} ${pr.pct}% (${brl(pr.desconto)})`, 'Cliente Ouro', matricula);
}

/** Lista para o Portal do Dono: quem está em qual nível e quem ganhou. */
export async function painelOuro(todos) {
  const cfg = await config(), o = cfgOuro(cfg), out = [];
  for (const c of (await todos(C.clientes())).filter((x) => x.situacaoAcesso !== 'EXCLUIDO')) {
    const s = await situacaoOuro({ ...c, matricula: c.matricula || c.id }, cfg);
    out.push({ matricula: c.matricula || c.id, nome: c.nome, origem: c.origem, elegivel: s.elegivel, motivos: s.motivos, seguidas: s.seguidas, nivel: s.nivel?.nome || '', pct: s.nivel?.pct || 0, ultimoPremio: s.ultimoPremio });
  }
  out.sort((a, b) => b.seguidas - a.seguidas);
  return { config: o, itens: out };
}
