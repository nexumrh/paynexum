// NEXUM PAY — cartão sem susto (27/12/2026).
// O cartão salvo vale até o último dia do mês da validade (MM/AAAA). A partir de 15 dias antes:
//   · o app mostra no Início e em Pagamento o aviso com o botão "Trocar o cartão" (rota avisosPagamento);
//   · a rotina diária manda um e-mail só uma vez por cartão (marca cartao.avisoVenc = validade avisada).
// Trocar o cartão usa a rota que já existe (cartaoSalvar): só o token do Asaas fica guardado, nunca o número.
import { C, agora, hoje, difDias, emailOk, ORIGENS, registrar, APP_URL, notificarDono } from './base.js';
import { enviarEmail, htmlEmail, emailLigado } from './mensagens.js';

export const AVISO_DIAS = 15;
/** Último dia de validade do cartão (YYYY-MM-DD) a partir de "MM/AAAA" ou "MM/AA". */
export function fimValidade(validade) {
  const m = /^(\d{1,2})\/(\d{2}|\d{4})$/.exec(String(validade || '').trim()); if (!m) return '';
  const mes = +m[1], ano = m[2].length === 2 ? 2000 + +m[2] : +m[2]; if (mes < 1 || mes > 12) return '';
  return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
}
/** {fim, dias, situacao: 'vencido'|'vence'|'ok'} do cartão salvo (null sem cartão). */
export function situacaoCartao(cartao, hj = hoje()) {
  if (!cartao?.token && !cartao?.ultimos4) return null;
  const fim = fimValidade(cartao.validade); if (!fim) return null;
  const dias = difDias(fim, hj);
  return { fim, dias, situacao: dias < 0 ? 'vencido' : dias <= AVISO_DIAS ? 'vence' : 'ok' };
}

/** App: avisos de pagamento das contratações do mesmo CNPJ (cartão vencendo ou vencido, última recusa no débito automático). */
export async function avisosPagamento(grupo) {
  const hj = hoje(), cartoes = [], falhas = [];
  for (const x of grupo) {
    if (x.situacaoAcesso !== 'LIBERADO' && !x._login) continue;
    const s = situacaoCartao(x.cartao, hj), sis = ORIGENS[x.origem]?.nome || 'NEXUM';
    if (s && s.situacao !== 'ok') cartoes.push({ matricula: x.matricula, sistema: sis, bandeira: x.cartao.bandeira || '', ultimos4: x.cartao.ultimos4 || '', validade: x.cartao.validade || '', fim: s.fim, dias: s.dias, situacao: s.situacao, debitoAuto: x.debitoAuto?.modo === 'CARTAO' });
    if (x.falhaCartao?.em && agora() - x.falhaCartao.em < 20 * 864e5) falhas.push({ matricula: x.matricula, sistema: sis, em: x.falhaCartao.em, fatura: x.falhaCartao.fatura || '' });
  }
  return { cartoes, falhas, avisoDias: AVISO_DIAS };
}

/** Rotina diária: e-mail uma vez por cartão quando faltam 15 dias ou menos (ou já venceu e ainda está salvo). */
export async function avisarCartoesVencendo() {
  const r = { conferidos: 0, avisados: 0, semEmail: 0 }, hj = hoje();
  const docs = (await C.clientes().get()).docs.filter((d) => { const c = d.data(); return c.cartao?.token && c.situacaoAcesso === 'LIBERADO'; });
  for (const d of docs) {
    const c = d.data(), s = situacaoCartao(c.cartao, hj); r.conferidos++;
    if (!s || s.situacao === 'ok' || c.cartao.avisoVenc === c.cartao.validade) continue;
    const sis = ORIGENS[c.origem]?.nome || 'NEXUM', cartao = `${c.cartao.bandeira || 'Cartão'} final ${c.cartao.ultimos4 || ''}`.trim(), link = APP_URL() + '/?app=1&cartao=1';
    let enviado = false;
    if (emailOk(c.email) && emailLigado()) {
      const quando = s.situacao === 'vencido' ? `venceu em ${s.fim.split('-').reverse().join('/')}` : s.dias === 0 ? 'vence hoje' : `vence em ${s.dias} dia${s.dias === 1 ? '' : 's'}`;
      const corpo = `Olá!\n\nO cartão ${cartao} salvo no Nexum Pay para o ${sis} ${quando}.${c.debitoAuto?.modo === 'CARTAO' ? ' Ele está no débito automático: sem a troca, a próxima mensalidade não vai ser cobrada nele.' : ''}\n\nPara não ter susto no próximo pagamento, troque o cartão pelo app em Pagamento > Trocar cartão. Leva menos de um minuto e o número vai direto para o Asaas: o Nexum Pay guarda só a bandeira e os 4 últimos números.`;
      const x = await enviarEmail(c.email, `Seu cartão ${s.situacao === 'vencido' ? 'venceu' : 'vai vencer'} · Nexum Pay`, htmlEmail({ titulo: s.situacao === 'vencido' ? 'O cartão salvo venceu' : 'O cartão salvo vai vencer', destaque: [['Cartão', cartao], ['Validade', c.cartao.validade]], corpo, botao: 'Trocar o cartão', link })).catch(() => null);
      enviado = !!(x && x.ok !== false);
    } else r.semEmail++;
    await d.ref.set({ cartao: { ...c.cartao, avisoVenc: c.cartao.validade, avisoVencEm: agora(), avisoVencEmail: enviado } }, { merge: true });
    if (enviado) r.avisados++;
    await registrar('Aviso de cartão vencendo', `${d.id} · ${cartao} · ${c.cartao.validade}${enviado ? ' · e-mail enviado' : ' · sem e-mail (fica o aviso no app)'}`, 'Rotina', d.id);
    if (c.debitoAuto?.modo === 'CARTAO' && s.situacao === 'vencido') await notificarDono('PAGAMENTO', 'Cartão do débito automático venceu', `${c.nome} (${d.id}): o ${cartao} do débito automático venceu e ainda não foi trocado.`, { matricula: d.id }).catch(() => {});
  }
  return r;
}
