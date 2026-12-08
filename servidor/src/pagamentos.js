// Cartão e débito automático do Nexum Pay (pelo Asaas).
//  · Cartão de crédito: o cliente cadastra o cartão no app. O número vai direto ao Asaas, que devolve um token
//    (tokenização). O Nexum Pay guarda só o token, a bandeira e os 4 últimos dígitos (nunca o número nem o CVV).
//  · Débito automático no cartão: no dia do vencimento a rotina cobra a fatura no cartão salvo (até 3 tentativas, com 2 dias entre elas).
//  · Débito automático no PIX (Pix Automático do Banco Central): o cliente autoriza uma vez, no app do banco, ao pagar a
//    próxima fatura pelo QR Code; depois as mensalidades são debitadas sozinhas no vencimento.
//  · Cartão de débito: pela página segura do Asaas (a API do Asaas não aceita débito direto).
import { C, erro, agora, hoje, addDias, difDias, r2, brl, soD, texto, emailOk, config, registrar, notificarDono, nomeComp, ORIGENS } from './base.js';
import { asaas, asaasLigado, clienteAsaas, gerarBoleto, dadosPagamento, PAGO, formaAsaas } from './asaas.js';
import { enviarEmail, htmlEmail } from './mensagens.js';
import { baixar } from './faturas.js';

const ipDe = (req) => req?.headers?.get?.('CF-Connecting-IP') || req?.headers?.get?.('X-Forwarded-For')?.split(',')[0] || '';
const luhn = (n) => { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; } return s % 10 === 0; };
const bandeiraDe = (n) => /^4/.test(n) ? 'VISA' : /^(5[1-5]|2[2-7])/.test(n) ? 'MASTERCARD' : /^3[47]/.test(n) ? 'AMEX' : /^(4011|4312|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/.test(n) ? 'ELO' : /^(606282|3841)/.test(n) ? 'HIPERCARD' : 'CARTÃO';

/** Valida e monta os dados do cartão e do titular no formato do Asaas. */
function montarCartao(d, cli) {
  const k = d.cartao || {}, t = d.titular || {};
  const numero = soD(k.numero), mes = soD(k.mes).padStart(2, '0'), anoR = soD(k.ano), ano = anoR.length === 2 ? '20' + anoR : anoR, cvv = soD(k.cvv), nome = texto(k.nome, 60);
  if (numero.length < 13 || numero.length > 19 || !luhn(numero)) throw erro('Número do cartão inválido. Confira os dígitos.');
  if (!(+mes >= 1 && +mes <= 12) || ano.length !== 4) throw erro('Validade do cartão inválida (mês/ano).');
  const fim = new Date(Date.UTC(+ano, +mes, 0)); if (fim < new Date()) throw erro('Este cartão está vencido.');
  if (cvv.length < 3 || cvv.length > 4) throw erro('Código de segurança (CVV) inválido.');
  if (nome.length < 3) throw erro('Digite o nome como está impresso no cartão.');
  const doc = soD(t.cpfCnpj || cli.doc), cep = soD(t.cep), email = String(t.email || cli.email || '').trim(), fone = soD(t.telefone || cli.telefone);
  if (doc.length !== 11 && doc.length !== 14) throw erro('Informe o CPF ou CNPJ do titular do cartão.');
  if (cep.length !== 8) throw erro('Informe o CEP do titular do cartão.');
  if (!soD(t.numeroEndereco) && !String(t.numeroEndereco || '').trim()) throw erro('Informe o número do endereço do titular.');
  if (!emailOk(email)) throw erro('Informe um e-mail válido do titular.');
  if (fone.length < 10) throw erro('Informe o telefone do titular com DDD.');
  return {
    creditCard: { holderName: nome, number: numero, expiryMonth: mes, expiryYear: ano, ccv: cvv },
    creditCardHolderInfo: { name: texto(t.nome || nome, 80), email, cpfCnpj: doc, postalCode: cep, addressNumber: texto(t.numeroEndereco, 10), addressComplement: texto(t.complemento, 40) || undefined, phone: fone, mobilePhone: fone },
    resumo: { bandeira: bandeiraDe(numero), ultimos4: numero.slice(-4), validade: `${mes}/${ano}`, titular: texto(t.nome || nome, 80) },
  };
}

const publicoPag = (c) => ({
  cartao: c.cartao?.token ? { bandeira: c.cartao.bandeira, ultimos4: c.cartao.ultimos4, validade: c.cartao.validade, titular: c.cartao.titular, salvoEm: c.cartao.salvoEm } : null,
  debitoAuto: c.debitoAuto || null,
  pixAuto: c.pixAuto ? { status: c.pixAuto.status, desde: c.pixAuto.ativadoEm || null, criadoEm: c.pixAuto.criadoEm, qr: c.pixAuto.status === 'PENDENTE' ? c.pixAuto.qr || null : null } : null,
  falhaCartao: c.falhaCartao || null,
});

/** Cobra uma fatura no cartão (token salvo ou dados digitados). Devolve o status do Asaas. */
export async function cobrarNoCartao(faturaId, { token, dados, ip, por = 'Cliente (app)' } = {}) {
  const ref = C.faturas().doc(faturaId), f = (await ref.get()).data();
  if (!f) throw erro('Fatura não encontrada.', 404);
  if (f.situacao !== 'ABERTA') return { status: 'JA_PAGA' };
  const a = await gerarBoleto(faturaId, por);
  if (a.tipo && !['UNDEFINED', 'CREDIT_CARD'].includes(a.tipo)) {   // cobrança PIX/boleto pura não aceita cartão: refaz como "o cliente escolhe"
    try { await asaas('/payments/' + a.id, { method: 'DELETE' }); } catch (e) { }
    await ref.set({ asaas: { ...a, status: 'DELETED' } }, { merge: true });
  }
  const atual = (await ref.get()).data().asaas, pid = atual?.status === 'DELETED' ? (await gerarBoleto(faturaId, por)).id : atual.id;
  const corpo = token ? { creditCardToken: token } : { creditCard: dados.creditCard, creditCardHolderInfo: dados.creditCardHolderInfo };
  if (ip) corpo.remoteIp = ip;
  let p;
  try { p = await asaas(`/payments/${pid}/payWithCreditCard`, { method: 'POST', body: JSON.stringify(corpo) }); }
  catch (e) { throw erro('O cartão foi recusado: ' + texto(e.message, 200) + ' Confira os dados ou use outro cartão.', 402); }
  if (PAGO.includes(p.status)) {
    await baixar(faturaId, { valorPago: p.value, forma: 'Cartão de crédito (Asaas)', data: p.paymentDate || p.clientPaymentDate || hoje(), asaasStatus: p.status, por });
  } else await ref.set({ asaas: { ...(await dadosPagamento(pid).catch(() => ({ id: pid }))) } }, { merge: true });
  return { status: p.status };
}

export const ROTAS_PAGAMENTO = {
  async pagamentos(d, req, c) { return { ...publicoPag(c), asaas: asaasLigado() }; },

  /** Cadastra (ou troca) o cartão. {cartao:{nome,numero,mes,ano,cvv}, titular:{nome,cpfCnpj,email,telefone,cep,numeroEndereco,complemento}, debitoAuto} */
  async cartaoSalvar(d, req, c) {
    if (!asaasLigado()) throw erro('Pagamento com cartão indisponível no momento.', 503);
    const m = montarCartao(d, c), customer = await clienteAsaas(c);
    let tk;
    try { tk = await asaas('/creditCard/tokenizeCreditCard', { method: 'POST', body: JSON.stringify({ customer, creditCard: m.creditCard, creditCardHolderInfo: m.creditCardHolderInfo, remoteIp: ipDe(req) }) }); }
    catch (e) {
      if (/habilit|permiss|not allowed|não autorizad/i.test(e.message)) throw erro('Salvar cartão ainda não está liberado na conta Asaas da NEXUM. Você pode pagar com cartão sem salvar. (O Asaas precisa habilitar a tokenização.)', 409);
      throw erro('Não foi possível validar o cartão: ' + texto(e.message, 200), 402);
    }
    if (!tk?.creditCardToken) throw erro('O Asaas não devolveu o token do cartão. Tente de novo.', 502);
    const cartao = { token: tk.creditCardToken, bandeira: tk.creditCardBrand || m.resumo.bandeira, ultimos4: tk.creditCardNumber || m.resumo.ultimos4, validade: m.resumo.validade, titular: m.resumo.titular, salvoEm: agora() };
    const upd = { cartao, falhaCartao: null };
    if (d.debitoAuto) upd.debitoAuto = { modo: 'CARTAO', desde: agora() };
    await C.clientes().doc(c.matricula).set(upd, { merge: true });
    await registrar('Cartão cadastrado', `${c.matricula} · ${cartao.bandeira} final ${cartao.ultimos4}${d.debitoAuto ? ' · débito automático ligado' : ''}`, 'Cliente (app)', c.matricula);
    return publicoPag({ ...c, ...upd });
  },

  async cartaoRemover(d, req, c) {
    const upd = { cartao: null, ...(c.debitoAuto?.modo === 'CARTAO' ? { debitoAuto: null } : {}) };
    await C.clientes().doc(c.matricula).set(upd, { merge: true });
    await registrar('Cartão removido', c.matricula, 'Cliente (app)', c.matricula);
    return publicoPag({ ...c, ...upd });
  },

  /** Paga uma fatura agora no cartão: {id, salvo:true} ou {id, cartao, titular, salvar, debitoAuto} */
  async pagarCartao(d, req, c) {
    if (!asaasLigado()) throw erro('Pagamento com cartão indisponível no momento.', 503);
    const ref = C.faturas().doc(String(d.id || '')), f = (await ref.get()).data();
    if (!f || f.matricula !== c.matricula) throw erro('Fatura não encontrada.', 404);
    let r, cli = c;
    if (d.salvo) { if (!c.cartao?.token) throw erro('Nenhum cartão salvo.'); r = await cobrarNoCartao(ref.id, { token: c.cartao.token, ip: ipDe(req) }); }
    else {
      if (d.salvar) { const p = await ROTAS_PAGAMENTO.cartaoSalvar(d, req, c); cli = { ...c, cartao: { ...p.cartao, token: (await C.clientes().doc(c.matricula).get()).data().cartao?.token } }; r = await cobrarNoCartao(ref.id, { token: cli.cartao.token, ip: ipDe(req) }); }
      else r = await cobrarNoCartao(ref.id, { dados: montarCartao(d, c), ip: ipDe(req) });
    }
    const nova = (await ref.get()).data();
    return { status: r.status, paga: nova.situacao === 'PAGA', pagamento: publicoPag((await C.clientes().doc(c.matricula).get()).data()) };
  },

  /** Liga/desliga o débito automático: {modo:'CARTAO'|'PIX'|'OFF'} */
  async debitoAutomatico(d, req, c) {
    const modo = String(d.modo || '').toUpperCase();
    if (modo === 'CARTAO') {
      if (!c.cartao?.token) throw erro('Cadastre um cartão primeiro.');
      if (c.pixAuto?.id && c.pixAuto.status !== 'CANCELADO') await cancelarPixAuto(c, 'Trocou para cartão');
      await C.clientes().doc(c.matricula).set({ debitoAuto: { modo: 'CARTAO', desde: agora() } }, { merge: true });
    } else if (modo === 'OFF') {
      if (c.pixAuto?.id && c.pixAuto.status !== 'CANCELADO') await cancelarPixAuto(c, 'Desligado pelo cliente');
      await C.clientes().doc(c.matricula).set({ debitoAuto: null }, { merge: true });
    } else if (modo === 'PIX') return ROTAS_PAGAMENTO.pixAutoAtivar(d, req, c);
    else throw erro('Escolha cartão, PIX ou desligar.');
    await registrar('Débito automático', `${c.matricula} · ${modo === 'OFF' ? 'desligado' : 'no cartão'}`, 'Cliente (app)', c.matricula);
    return publicoPag((await C.clientes().doc(c.matricula).get()).data());
  },

  /** Pix Automático: cria a autorização (Jornada 3) junto com o QR Code da próxima fatura em aberto. */
  async pixAutoAtivar(d, req, c) {
    if (!asaasLigado()) throw erro('Débito automático indisponível no momento.', 503);
    if (c.pixAuto?.status === 'ATIVO') return publicoPag(c);
    const abertas = (await C.faturas().where('matricula', '==', c.matricula).get()).docs.filter((x) => x.data().situacao === 'ABERTA').sort((a, b) => a.data().vencimento.localeCompare(b.data().vencimento));
    const f0 = abertas[0]; if (!f0) throw erro('O débito automático no PIX é ativado junto com o pagamento da próxima fatura. Ainda não há fatura em aberto: tente quando ela for gerada.');
    const f = f0.data(), customerId = await clienteAsaas(c);
    let au;
    try {
      au = await asaas('/pix/automatic/authorizations', { method: 'POST', body: JSON.stringify({
        frequency: 'MONTHLY', contractId: ('NPAY' + c.matricula + Date.now().toString(36)).slice(0, 35), startDate: hoje(), customerId,
        description: texto(`${ORIGENS[c.origem]?.nome || 'NEXUM'} mensalidade`, 35), paymentCreationMode: 'MANUAL', retryPolicy: 'ALLOW_THREE_IN_SEVEN_DAYS',
        immediateQrCode: { originalValue: r2(f.valor), expirationSeconds: 3 * 86400, description: texto(`${f.descricao || 'Mensalidade'} ${f.competencia ? nomeComp(f.competencia) : ''}`, 35) } }) });
    } catch (e) {
      if (/habilit|não está disponível|not available|permiss/i.test(e.message)) throw erro('O Pix Automático ainda não está liberado na conta Asaas da NEXUM. Use o débito automático no cartão ou fale com o suporte.', 409);
      throw erro('Não foi possível ativar o Pix Automático: ' + texto(e.message, 200), 502);
    }
    const qr = acharQr(au);
    const pixAuto = { id: au.id, status: 'PENDENTE', criadoEm: agora(), faturaInicial: f0.id, valorInicial: r2(f.valor), qr };
    await C.clientes().doc(c.matricula).set({ pixAuto, debitoAuto: { modo: 'PIX', desde: agora() } }, { merge: true });
    await registrar('Pix Automático solicitado', `${c.matricula} · ${au.id}`, 'Cliente (app)', c.matricula);
    return publicoPag({ ...c, pixAuto, debitoAuto: { modo: 'PIX' } });
  },
};

/** Procura o QR Code (copia e cola + imagem) na resposta da autorização, onde quer que o Asaas o devolva. */
function acharQr(o) {
  let payload = '', img = '';
  const ver = (x, prof = 0) => { if (!x || typeof x !== 'object' || prof > 4) return; for (const [k, v] of Object.entries(x)) {
    if (typeof v === 'string') { if (!payload && /payload|copyPaste|copiaECola|emv/i.test(k) && v.length > 30) payload = v; if (!img && /encodedImage|image|qrCodeImage/i.test(k) && v.length > 200) img = v; }
    else ver(v, prof + 1); } };
  ver(o); return payload || img ? { payload, img } : null;
}

export async function cancelarPixAuto(c, motivo) {
  try { await asaas(`/pix/automatic/authorizations/${c.pixAuto.id}`, { method: 'DELETE' }); } catch (e) { }
  await C.clientes().doc(c.matricula).set({ pixAuto: { ...c.pixAuto, status: 'CANCELADO', canceladoEm: agora(), motivo }, ...(c.debitoAuto?.modo === 'PIX' ? { debitoAuto: null } : {}) }, { merge: true });
}

const STATUS_AUT = { ACTIVE: 'ATIVO', CREATED: 'PENDENTE', CANCELLED: 'CANCELADO', EXPIRED: 'CANCELADO', REFUSED: 'CANCELADO' };

/** Webhook do Asaas: eventos da autorização do Pix Automático e pagamentos sem referência npay (o 1º pagamento do QR da autorização). */
export async function webhookPixAuto(event, corpo) {
  const ev = String(event || '');
  if (/^PIX_AUTOMATIC/.test(ev)) {
    const a = corpo.pixAutomaticAuthorization || corpo.authorization || corpo.pixAutomaticRecurringAuthorization || corpo.payload || {};
    const id = a.id || corpo.pixAutomaticAuthorizationId || corpo.authorizationId; if (!id) return { ignorado: true };
    const cs = (await C.clientes().where('pixAuto.id', '==', id).get()).docs; if (!cs.length) return { semCliente: true };
    const st = STATUS_AUT[a.status] || (/ACTIVATED|APPROVED/.test(ev) ? 'ATIVO' : /CANCEL|EXPIR|REFUS|REJECT/.test(ev) ? 'CANCELADO' : null);
    if (st) for (const d of cs) await atualizarPixAuto(d, st);
    return { ok: true };
  }
  return { ignorado: true };
}
async function atualizarPixAuto(doc, st) {
  const c = doc.data(), antes = c.pixAuto?.status; if (antes === st) return;
  const upd = { pixAuto: { ...c.pixAuto, status: st, ...(st === 'ATIVO' ? { ativadoEm: agora(), qr: null } : {}), ...(st === 'CANCELADO' ? { canceladoEm: agora() } : {}) } };
  if (st === 'CANCELADO' && c.debitoAuto?.modo === 'PIX') upd.debitoAuto = null;
  await doc.ref.set(upd, { merge: true });
  await registrar('Pix Automático ' + (st === 'ATIVO' ? 'ativado' : 'cancelado'), doc.id, 'Asaas', doc.id);
  if (st === 'ATIVO') await notificarDono('PAGAMENTO', 'Débito automático ativado', `${c.nome} (${doc.id}) ativou o débito automático no PIX.`).catch(() => {});
}

/** Pagamento recebido sem a referência npay: pode ser o QR da autorização (1ª fatura do Pix Automático). */
export async function pagamentoSemReferencia(payment) {
  const auId = payment.pixAutomaticAuthorizationId || payment.pixAutomaticAuthorization?.id;
  let docs = auId ? (await C.clientes().where('pixAuto.id', '==', auId).get()).docs : [];
  if (!docs.length && payment.customer) docs = (await C.clientes().where('asaasCliente', '==', payment.customer).get()).docs.filter((d) => d.data().pixAuto?.status === 'PENDENTE');
  for (const d of docs) {
    const c = d.data(), fid = c.pixAuto?.faturaInicial; if (!fid) continue;
    const f = (await C.faturas().doc(fid).get()).data(); if (!f || f.situacao !== 'ABERTA' || Math.abs(r2(f.valor) - r2(payment.value)) > 0.05) continue;
    await baixar(fid, { valorPago: payment.value, forma: 'PIX Automático (Asaas)', data: payment.paymentDate || hoje(), asaasStatus: payment.status });
    if (c.pixAuto.status === 'PENDENTE') await atualizarPixAuto(d, 'ATIVO');
    return { ok: true, fatura: fid };
  }
  return { ignorado: true };
}

/** Rotina diária: confere autorizações pendentes, agenda o Pix Automático (2 a 10 dias úteis antes) e cobra no cartão no vencimento. */
export async function debitosAutomaticos() {
  if (!asaasLigado()) return { desligado: true };
  const r = { pixConferidos: 0, pixAgendados: 0, cartaoCobrados: 0, cartaoFalhas: 0 }, hj = hoje();
  const clientes = (await C.clientes().get()).docs.filter((d) => d.data().debitoAuto || d.data().pixAuto?.status === 'PENDENTE');
  for (const d of clientes) {
    let c = d.data();
    try {
      // 1) autorização pendente: confere no Asaas
      if (c.pixAuto?.status === 'PENDENTE') {
        r.pixConferidos++;
        try { const a = await asaas('/pix/automatic/authorizations/' + c.pixAuto.id); const st = STATUS_AUT[a.status]; if (st && st !== 'PENDENTE') { await atualizarPixAuto(d, st); c = (await d.ref.get()).data(); } } catch (e) { }
        if (c.pixAuto?.status === 'PENDENTE' && agora() - c.pixAuto.criadoEm > 7 * 864e5) { await atualizarPixAuto(d, 'CANCELADO'); continue; }
      }
      const abertas = (await C.faturas().where('matricula', '==', d.id).get()).docs.filter((x) => x.data().situacao === 'ABERTA');
      // 2) Pix Automático ativo: cria a instrução de cada fatura entre 3 e 12 dias antes do vencimento
      if (c.debitoAuto?.modo === 'PIX' && c.pixAuto?.status === 'ATIVO') {
        for (const x of abertas) {
          const f = x.data(), falta = difDias(f.vencimento, hj);
          if (f.pixAuto?.agendado || falta < 3 || falta > 12) continue;
          if (f.asaas?.id && !['DELETED', 'REFUNDED'].includes(f.asaas.status)) { try { await asaas('/payments/' + f.asaas.id, { method: 'DELETE' }); } catch (e) { } }
          const customer = await clienteAsaas({ ...c, matricula: d.id });
          const p = await asaas('/payments', { method: 'POST', body: JSON.stringify({ customer, billingType: 'PIX', value: r2(f.valor), dueDate: f.vencimento, externalReference: 'npay:' + x.id,
            pixAutomaticAuthorizationId: c.pixAuto.id, description: texto(`${ORIGENS[f.origem]?.nome || 'NEXUM'} · ${f.descricao || 'Mensalidade'} · débito automático`, 480) }) });
          const dados = await dadosPagamento(p.id).catch(() => ({ id: p.id, status: p.status }));
          await x.ref.set({ asaas: { ...dados, criadoEm: agora(), por: 'Pix Automático' }, pixAuto: { agendado: true, em: agora(), autorizacao: c.pixAuto.id } }, { merge: true });
          r.pixAgendados++;
        }
      }
      // 3) Cartão: cobra no vencimento (e até 2 novas tentativas, a cada 2 dias)
      if (c.debitoAuto?.modo === 'CARTAO' && c.cartao?.token) {
        for (const x of abertas) {
          const f = x.data(), t = f.cartaoAuto || { tentativas: 0 };
          if (f.vencimento > hj || t.tentativas >= 3 || (t.ultimaEm && agora() - t.ultimaEm < 2 * 864e5 - 36e5)) continue;
          try { const res = await cobrarNoCartao(x.id, { token: c.cartao.token, por: 'Débito automático (cartão)' }); await x.ref.set({ cartaoAuto: { tentativas: t.tentativas + 1, ultimaEm: agora(), status: res.status } }, { merge: true }); r.cartaoCobrados++; }
          catch (e) {
            r.cartaoFalhas++; const n = t.tentativas + 1;
            await x.ref.set({ cartaoAuto: { tentativas: n, ultimaEm: agora(), erro: texto(e.message, 200) } }, { merge: true });
            await d.ref.set({ falhaCartao: { em: agora(), fatura: x.id, motivo: texto(e.message, 200) } }, { merge: true });
            if (emailOk(c.email)) await enviarEmail(c.email, `Não conseguimos cobrar no seu cartão · ${ORIGENS[c.origem]?.nome || 'NEXUM'}`, htmlEmail({ titulo: 'Pagamento no cartão não aprovado',
              destaque: [['Valor', brl(f.valor)], ['Cartão', `${c.cartao.bandeira} final ${c.cartao.ultimos4}`]],
              corpo: `Olá!\n\nTentamos cobrar a sua mensalidade no cartão cadastrado (débito automático), mas o pagamento não foi aprovado.${n < 3 ? ' Vamos tentar de novo em 2 dias.' : ''}\n\nPara não ficar em atraso, pague pelo app Nexum Pay com PIX, boleto ou outro cartão, ou atualize o cartão cadastrado.` })).catch(() => {});
          }
        }
      }
    } catch (e) { console.error('debitoAuto', d.id, e.message); }
  }
  return r;
}
