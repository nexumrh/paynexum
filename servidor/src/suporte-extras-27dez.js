// NEXUM PAY · suporte do app (27/12/2026): horário de atendimento, posição na fila, ações dentro da conversa
// (PIX, boleto, recibo, nota, carnê) e pedidos para a equipe (Solution). Usado por suporte.js e pelas rotas do cliente.
// Regra dela (20/12): sem botão "Falar com atendente"; a equipe entra quando a assistente não entende ou no 3º pedido.
import { C, agora, hoje, brl, dataBr, nomeComp, texto } from './base.js';

export const ATEND_PADRAO = {
  // 0 = domingo ... 6 = sábado; dia sem horário = fechado
  dias: { 1: ['08:00', '18:00'], 2: ['08:00', '18:00'], 3: ['08:00', '18:00'], 4: ['08:00', '18:00'], 5: ['08:00', '18:00'] },
  minutos: 5, // tempo médio de cada atendimento, para estimar a espera na fila
};
export function cfgAtendimento(cfg) {
  const a = cfg?.atendimento || {}, dias = a.dias && typeof a.dias === 'object' ? a.dias : ATEND_PADRAO.dias;
  return { dias, minutos: Math.min(60, Math.max(1, Number(a.minutos) || ATEND_PADRAO.minutos)) };
}
const NOMES = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const min = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hora = (hhmm) => { const [h, m] = String(hhmm).split(':'); return Number(h) + 'h' + (Number(m) ? String(m).padStart(2, '0') : ''); };
/** Texto curto do horário: "seg a sex, 8h às 18h" (junta dias seguidos com o mesmo horário). */
export function textoHorario(a) {
  const grupos = [];
  for (let d = 1; d <= 7; d++) {
    const k = d % 7, h = a.dias[k]; if (!h || !h[0] || !h[1]) continue;
    const ult = grupos[grupos.length - 1];
    if (ult && ult.h === h.join('-') && ult.fim === (k + 6) % 7) ult.fim = k; else grupos.push({ ini: k, fim: k, h: h.join('-') });
  }
  if (!grupos.length) return 'sem horário definido';
  return grupos.map((g) => `${g.ini === g.fim ? CURTO[g.ini] : CURTO[g.ini] + ' a ' + CURTO[g.fim]}, ${hora(g.h.split('-')[0])} às ${hora(g.h.split('-')[1])}`).join('; ');
}
/** Agora (horário de Brasília): aberto ou fechado e, se fechado, quando a equipe volta. */
export function infoHorario(cfg, ms = agora()) {
  const a = cfgAtendimento(cfg), b = new Date(ms - 3 * 3600e3), dow = b.getUTCDay(), m = b.getUTCHours() * 60 + b.getUTCMinutes();
  const h = a.dias[dow], aberto = !!(h && m >= min(h[0]) && m < min(h[1]));
  let volta = '';
  if (!aberto) {
    for (let i = 0; i <= 7; i++) {
      const d = (dow + i) % 7, x = a.dias[d]; if (!x || !x[0]) continue;
      if (i === 0 && m >= min(x[0])) continue;
      volta = `${i === 0 ? 'hoje' : i === 1 ? 'amanhã' : NOMES[d]} às ${hora(x[0])}`; break;
    }
  }
  return { aberto, horario: textoHorario(a), volta, minutos: a.minutos };
}
/** Posição do atendimento na fila de espera (status FILA, por ordem de entrada). */
export async function posicaoFila(id, cfg) {
  const fila = (await C.chamados().where('status', '==', 'FILA').get()).docs.map((q) => ({ id: q.id, em: q.data().filaEm || q.data().atualizadoEm || 0 })).sort((a, b) => a.em - b.em);
  const i = fila.findIndex((x) => x.id === id); if (i < 0) return null;
  const a = cfgAtendimento(cfg); return { posicao: i + 1, total: fila.length, minutos: (i + 1) * a.minutos };
}
/** Informação de atendimento para o app (horário, fila e visto). */
export async function infoAtendimento(ch, cfg) {
  const h = infoHorario(cfg), fila = ch && ch.status === 'FILA' ? await posicaoFila(ch.id, cfg) : null;
  return { ...h, fila };
}
/** Frase que a assistente usa quando chama a equipe, com o horário quando estiver fechado. */
export function fraseChamar(cfg, protocolo, prazoHoras) {
  const h = infoHorario(cfg);
  if (!h.aberto) return `Pronto! Passei a sua mensagem para a equipe NEXUM. Agora estamos fora do horário de atendimento (${h.horario}). A equipe volta ${h.volta || 'no próximo dia útil'} e responde por aqui. Você pode fechar o app: a resposta fica guardada. Protocolo ${protocolo}.`;
  return `Pronto! Chamei a equipe NEXUM. Um atendente responde por aqui em até ${prazoHoras} horas (normalmente bem antes). Você pode fechar o app: a resposta fica guardada. Protocolo ${protocolo}.`;
}

/* ---------- ações dentro da conversa ---------- */
const rotulo = (f) => `${f.competencia ? 'Mensalidade ' + nomeComp(f.competencia) : f.descricao || 'Fatura'} · ${brl(f.valor)}`;
/** Botões que a assistente manda junto da resposta: pagar (PIX e boleto), recibo, nota fiscal e carnê. */
export function acoesPara(op, fs) {
  const ab = fs.filter((f) => f.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const pg = fs.filter((f) => f.situacao === 'PAGA').sort((a, b) => String(b.pagoData).localeCompare(String(a.pagoData)));
  if (op === 'pagar' || op === 'abertas') return ab.slice(0, 3).map((f) => ({ tipo: 'pagar', id: f.id, rotulo: rotulo(f), det: `vence ${dataBr(f.vencimento)}${f.vencimento < hoje() ? ' (em atraso)' : ''}`, pix: !!f.asaas?.pixCopiaCola, boleto: !!f.asaas?.linhaDigitavel }));
  if (op === 'recibo') return pg.slice(0, 3).map((f) => ({ tipo: 'recibo', id: f.id, rotulo: rotulo(f), det: `pago em ${dataBr(f.pagoData)}` }));
  if (op === 'nota') return pg.slice(0, 3).map((f) => ({ tipo: 'nota', id: f.id, rotulo: rotulo(f), det: f.nfse?.numero ? `nota nº ${f.nfse.numero}` : `pago em ${dataBr(f.pagoData)}` }));
  if (op === 'carne' && ab.length) return [{ tipo: 'carne', rotulo: `Carnê com ${ab.length} parcela${ab.length === 1 ? '' : 's'}` }];
  return [];
}

/* ---------- pedidos para a equipe (Solution) ---------- */
export const PEDIDOS = [
  ['acordo', 'acordo do atraso', /\bacordo\b|parcelar (a |o )?(d[ií]vida|atras|d[eé]bito)|renegoci|negociar/i],
  ['plano', 'mudança de plano', /(mudar|trocar|alterar|mudan[cç]a) (de |o |do )?plano|upgrade|downgrade|plano (maior|menor)/i],
  ['vencimento', 'troca do dia do vencimento', /(trocar|mudar|alterar|mudan[cç]a|troca)\b.{0,25}\b(dia|data)\b.{0,20}vencimento/i],
  ['dados', 'alteração dos dados de cobrança', /(alterar|mudar|trocar|atualizar|corrigir)\b.{0,30}\b(cnpj|endere[cç]o|e-?mail de cobran|raz[aã]o social|respons[aá]vel financeiro|dados (de cobran|da empresa|cadastr))/i],
  ['adiantado', 'pagamento adiantado com desconto', /adiant|pagar .{0,20}\b(3|6|12|tr[eê]s|seis|doze) meses/i],
  ['comprovante', 'conferência de comprovante', /comprovante|j[aá] paguei|paguei por fora|paguei (no|em) dinheiro|agendei o pagamento/i],
];
export function detectarPedido(t) { const s = String(t || ''); const p = PEDIDOS.find(([, , re]) => re.test(s)); return p ? { tipo: p[0], nome: p[1] } : null; }
/** Abre o pedido na fila do Solution se o módulo de pedidos estiver no servidor (globalThis.__npayCriarPedido). */
export async function abrirPedido(cli, tipo, txt, chamadoId) {
  const fn = globalThis.__npayCriarPedido;
  if (typeof fn !== 'function') return null;
  try { return await fn(cli, { tipo, texto: texto(txt, 1000), origem: 'chat', chamado: chamadoId }); } catch (e) { return null; }
}
