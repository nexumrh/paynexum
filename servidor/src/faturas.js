// Faturas: criação, geração do mês e do carnê, baixa (pagamento), recibo/NFS-e, régua de cobrança.
import { db, C, erro, config, agora, hoje, addDias, difDias, competencia, addMeses, vencimentoDe, r2, brl, dataBr, nomeComp, texto, primeiro, registrar, notificarDono, proximoNumero, ORIGENS, APP_URL } from './base.js';
import { gerarBoleto, asaasLigado, agendarNfse, asaas, PAGO, formaAsaas, STATUS_NOME } from './asaas.js';
import { enviarEmail, enviarWhatsapp, htmlEmail, preencher, registrarDisparo } from './mensagens.js';
import { reciboPdf } from './pdf.js';
import { avisarPagamento, avisarAtraso } from './integracoes.js';
import { premioOuro, registrarPremio } from './cliente-ouro.js';

export const idFatura = (m, comp) => `${m}_${comp}`;

/** Cria uma fatura. Mensalidade: id fixo matrícula_AAAA-MM (não duplica). Avulsa: id automático. */
export async function criarFatura({ matricula, competencia: comp, valor, vencimento, descricao, tipo = 'MENSALIDADE', por = 'Sistema', boleto }) {
  const cli = (await C.clientes().doc(matricula).get()).data();
  if (!cli) throw erro('Cliente não encontrado.', 404);
  const valorAuto = valor === undefined || valor === null;
  valor = r2(valor ?? cli.valorMensal);
  if (!(valor > 0)) throw erro('Informe um valor maior que zero.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(vencimento || ''))) vencimento = vencimentoDe(comp || competencia(), cli.diaVencimento || 10);
  const ref = tipo === 'MENSALIDADE' && comp ? C.faturas().doc(idFatura(matricula, comp)) : C.faturas().doc();
  if (tipo === 'MENSALIDADE' && comp) { const s = (await ref.get()).data(); if (s && s.situacao !== 'CANCELADA') return { id: ref.id, ja: true, ...s }; }
  const f = { matricula, origem: cli.origem || 'AVULSO', clienteNome: cli.nome, tipo, competencia: comp || '', descricao: texto(descricao || (tipo === 'MENSALIDADE' ? `Mensalidade ${ORIGENS[cli.origem]?.nome || ''}`.trim() : 'Cobrança avulsa'), 160),
    valor, vencimento, situacao: 'ABERTA', criadoEm: agora(), criadoPor: por, lembretes: {}, asaas: null };
  // Cliente Ouro: desconto numa mensalidade a cada ciclo para quem paga em dia (só com o programa ligado e valor automático)
  let ouro = null;
  if (tipo === 'MENSALIDADE' && comp && valorAuto) { ouro = await premioOuro({ matricula, ...cli }, comp, valor).catch(() => null); if (ouro) { f.valor = r2(valor - ouro.desconto); f.descontoOuro = ouro; } }
  await ref.set(f);
  if (ouro) await registrarPremio(matricula, comp, ref.id, ouro).catch(() => null);
  const cfg = await config();
  if ((boleto ?? cfg.cobranca.boletoAuto) && asaasLigado()) { try { f.asaas = await gerarBoleto(ref.id, por); } catch (e) { await ref.set({ erroBoleto: texto(e.message, 200) }, { merge: true }); } }
  return { id: ref.id, ...f };
}

/** Clientes que devem receber cobrança mensal. */
export async function clientesCobraveis() {
  const cfg = await config();
  return (await C.clientes().get()).docs.map((d) => ({ matricula: d.id, ...d.data() }))
    .filter((c) => c.cobrar !== false && c.ativoOrigem !== false && Number(c.valorMensal) > 0 && c.situacaoAcesso !== 'EXCLUIDO' && (c.origem === 'AVULSO' || cfg.origens[c.origem]?.cobrar));
}

/** Gera as mensalidades de uma competência (ou só das que vencem nos próximos N dias, na rotina). */
export async function gerarMes(comp, por = 'Rotina automática', soProximas = false) {
  const cfg = await config(), lista = await clientesCobraveis(); let criadas = 0, ja = 0;
  for (const c of lista) {
    const venc = vencimentoDe(comp, c.diaVencimento || cfg.cobranca.diaPadrao);
    if (soProximas && difDias(venc, hoje()) > cfg.cobranca.gerarDiasAntes) continue;
    if (c.inicioCobranca && comp < c.inicioCobranca) continue;
    const r = await criarFatura({ matricula: c.matricula, competencia: comp, vencimento: venc, por }).catch(() => null);
    if (r?.ja) ja++; else if (r) criadas++;
  }
  if (criadas) await registrar('Mensalidades geradas', `${nomeComp(comp)}: ${criadas} nova(s)`, por);
  return { criadas, ja, clientes: lista.length };
}

/** Carnê: gera as próximas N mensalidades (com boleto e PIX) de um cliente. */
export async function gerarCarne(matricula, meses, por) {
  const cli = (await C.clientes().doc(matricula).get()).data(); if (!cli) throw erro('Cliente não encontrado.', 404);
  meses = Math.min(24, Math.max(1, Number(meses) || 12));
  let comp = competencia(); const hj = hoje(); if (vencimentoDe(comp, cli.diaVencimento || 10) < hj) comp = addMeses(comp, 1);
  const out = [];
  for (let i = 0; i < meses; i++) out.push(await criarFatura({ matricula, competencia: addMeses(comp, i), por, boleto: true }));
  await registrar('Carnê gerado', `${matricula}: ${meses} mensalidade(s)`, por, matricula);
  return out;
}

const varsFatura = (cli, f, id) => ({ nome: primeiro(cli.responsavel || cli.nome) || cli.nome, empresa: cli.nome, sistema: ORIGENS[f.origem]?.nome || 'NEXUM', competencia: f.competencia ? nomeComp(f.competencia) : f.descricao, valor: brl(f.valorPago ?? f.valor), vencimento: dataBr(f.vencimento), matricula: f.matricula, link: f.tipo === 'MULTA' && f.asaas?.invoiceUrl ? f.asaas.invoiceUrl : `${APP_URL()}/?f=${encodeURIComponent(id)}` });

/** Dá baixa na fatura: grava, avisa o dono, manda recibo (PDF) por e-mail e WhatsApp, libera no sistema de origem. */
export async function baixar(id, { valorPago, forma, data, por = 'Asaas', asaasStatus } = {}) {
  const ref = C.faturas().doc(id);
  const f = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref), x = s.data();
    if (!x) throw erro('Fatura não encontrada.', 404);
    if (x.situacao === 'PAGA') return null;
    if (x.situacao === 'CANCELADA' && por !== 'Asaas') throw erro('Fatura cancelada.');
    const upd = { situacao: 'PAGA', pagoEm: agora(), pagoData: data || hoje(), valorPago: r2(valorPago ?? x.valor), forma: forma || 'Manual', baixaPor: por, ...(asaasStatus && x.asaas ? { asaas: { ...x.asaas, status: asaasStatus, statusNome: STATUS_NOME[asaasStatus] || asaasStatus, pixImg: '' } } : {}) };
    tx.set(ref, upd, { merge: true });
    return { ...x, ...upd };
  });
  if (!f) return { ja: true };
  const cli = (await C.clientes().doc(f.matricula).get()).data() || {}, cfg = await config();
  const numero = await proximoNumero('recibo', 'R');
  await ref.set({ recibo: numero }, { merge: true }); f.recibo = numero;
  await notificarDono('PAGAMENTO', `Pagamento recebido · ${brl(f.valorPago)}`, `${cli.nome || f.matricula} (${ORIGENS[f.origem]?.nome || ''}) pagou ${f.competencia ? nomeComp(f.competencia) : f.descricao} por ${f.forma}.`, { matricula: f.matricula, fatura: id });
  await registrar('Fatura paga', `${f.matricula} · ${id} · ${brl(f.valorPago)} · ${f.forma}`, por, id);
  // NFS-e pelo Asaas (opcional)
  try { const nf = await agendarNfse(f, id); if (nf) await ref.set({ nfse: nf }, { merge: true }); } catch (e) { await ref.set({ nfse: { erro: texto(e.message, 200), em: agora() } }, { merge: true }); }
  // recibo em PDF por e-mail
  const v = varsFatura(cli, f, id);
  try {
    const pdf = await reciboPdf({ id, f, cli: { ...cli, matricula: f.matricula }, emp: cfg.empresa, numero });
    const r = await enviarEmail(cli.email, `Pagamento confirmado · ${v.sistema} · ${v.competencia}`, htmlEmail({ titulo: 'Pagamento confirmado', destaque: [['Valor pago', v.valor], ['Referência', v.competencia], ['Recibo', numero]],
      corpo: `Olá, ${v.nome}!\n\nRecebemos o pagamento da ${f.tipo === 'MULTA' ? 'multa de encerramento do contrato' : f.tipo === 'MENSALIDADE' ? 'sua mensalidade' : 'sua cobrança'} do ${v.sistema}. O recibo em PDF está anexado a este e-mail${f.tipo === 'MULTA' ? '. A nota fiscal de serviço chega por e-mail assim que for emitida' : cfg.nfse.ligada ? ' e a nota fiscal de serviço chega em seguida' : ''}.\n\nObrigado por ser cliente NEXUM.`, ...(f.tipo === 'MULTA' ? {} : { link: `${APP_URL()}/`, botao: 'Ver no Nexum Pay' }) }), [{ nome: `Recibo-${numero}.pdf`, base64: pdf }]);
    await registrarDisparo({ matricula: f.matricula, fatura: id, tipo: 'pago', canal: 'email', ok: r.ok, motivo: r.motivo || '' });
  } catch (e) { await registrarDisparo({ matricula: f.matricula, fatura: id, tipo: 'pago', canal: 'email', ok: false, motivo: texto(e.message, 200) }); }
  if (cfg.regua.whatsapp && cli.telefone) { const w = await enviarWhatsapp(cli.telefone, preencher(cfg.textos.pago, v), { nome: cli.responsavel || cli.nome, empresa: cli.nome }).catch((e) => ({ ok: false, motivo: e.message })); await registrarDisparo({ matricula: f.matricula, fatura: id, tipo: 'pago', canal: 'whatsapp', ok: w.ok, motivo: w.motivo || w.canal || '' }); }
  // a multa de um contrato encerrado não libera nada no sistema de origem
  if (f.tipo !== 'MULTA' && !cli.cancelamento?.em) await avisarPagamento(f, id);
  // pagamento adiantado (pedido do cliente): quita as mensalidades cobertas (ver pedidos.js)
  if (f.tipo === 'ADIANTADO' && f.adiantado) await import('./pedidos.js').then((x) => x.adiantadoPago(id, f)).catch((e) => notificarDono('PEDIDO', 'Pagamento adiantado sem quitar os meses', `${cli.nome || f.matricula}: ${e.message}. Confira as mensalidades em Faturas.`, { matricula: f.matricula }));
  return { ok: true, recibo: numero };
}

/** Confere no Asaas as faturas em aberto com cobrança (caso o webhook não tenha chegado). */
export async function conferirAsaas(limite = 60) {
  if (!asaasLigado()) return { conferidas: 0 };
  const abertas = (await C.faturas().where('situacao', '==', 'ABERTA').get()).docs.filter((d) => d.data().asaas?.id && d.data().asaas.status !== 'DELETED').slice(0, limite);
  let pagas = 0;
  for (const d of abertas) {
    try {
      const p = await asaas('/payments/' + d.data().asaas.id);
      if (PAGO.includes(p.status)) { await baixar(d.id, { valorPago: p.value, forma: formaAsaas(p), data: p.paymentDate || p.clientPaymentDate, asaasStatus: p.status }); pagas++; }
      else if (p.status !== d.data().asaas.status) await d.ref.set({ asaas: { ...d.data().asaas, status: p.status, statusNome: STATUS_NOME[p.status] || p.status } }, { merge: true });
    } catch { }
  }
  return { conferidas: abertas.length, pagas };
}

/** Envia um lembrete/cobrança de uma fatura agora (e-mail e/ou WhatsApp). */
export async function lembrar(id, { tipo, canais, por = 'Cobrança automática' } = {}) {
  const ref = C.faturas().doc(id), f = (await ref.get()).data(); if (!f || f.situacao !== 'ABERTA') return { ok: false, motivo: 'Fatura não está em aberto' };
  const cli = (await C.clientes().doc(f.matricula).get()).data() || {}, cfg = await config();
  const dias = difDias(f.vencimento, hoje()); tipo = tipo || (dias > 0 ? 'lembrete' : dias === 0 ? 'vence_hoje' : 'atraso');
  const v = varsFatura(cli, f, id), msg = preencher(cfg.textos[tipo] || cfg.textos.lembrete, v), out = [];
  canais = canais || [cfg.regua.email && 'email', cfg.regua.whatsapp && 'whatsapp'].filter(Boolean);
  if (canais.includes('email')) {
    const tit = tipo === 'atraso' ? 'Mensalidade em atraso' : tipo === 'vence_hoje' ? 'Sua mensalidade vence hoje' : 'Lembrete de vencimento';
    const r = await enviarEmail(cli.email, `${tit} · ${v.sistema} · ${v.competencia}`, htmlEmail({ titulo: tit, destaque: [['Valor', v.valor], ['Vencimento', v.vencimento], ['Matrícula', f.matricula]], corpo: msg.replace(/\s*https?:\/\/\S+$/, '') + (f.asaas?.linhaDigitavel ? `\n\nLinha digitável do boleto:\n${f.asaas.linhaDigitavel}` : ''), link: v.link, botao: 'Pagar agora' }));
    out.push({ canal: 'email', ...r }); await registrarDisparo({ matricula: f.matricula, fatura: id, tipo, canal: 'email', ok: r.ok, motivo: r.motivo || '', por });
  }
  if (canais.includes('whatsapp')) {
    const r = cli.telefone ? await enviarWhatsapp(cli.telefone, msg, { nome: cli.responsavel || cli.nome, empresa: cli.nome }).catch((e) => ({ ok: false, motivo: e.message })) : { ok: false, motivo: 'Sem telefone' };
    out.push({ canal: 'whatsapp', ...r }); await registrarDisparo({ matricula: f.matricula, fatura: id, tipo, canal: 'whatsapp', ok: r.ok, motivo: r.motivo || r.canal || '', por });
  }
  await ref.set({ lembretes: { ...(f.lembretes || {}), [`${tipo}_${hoje()}`]: agora() }, ultimoLembrete: agora() }, { merge: true });
  return { ok: out.some((x) => x.ok), envios: out };
}

/** Régua diária: lembretes antes, no dia e depois do vencimento + aviso de atraso aos sistemas. */
export async function regua() {
  const cfg = await config(); if (!cfg.regua.ligada) return { desligada: true };
  const hj = hoje(), abertas = (await C.faturas().where('situacao', '==', 'ABERTA').get()).docs;
  let enviados = 0; const atrasos = new Map();
  for (const d of abertas) {
    const f = d.data(), dias = difDias(f.vencimento, hj);
    const cli = (await C.clientes().doc(f.matricula).get()).data(); if (!cli || cli.lembretes === false) continue;
    if (dias < 0) { const a = atrasos.get(f.matricula) || { cli: { matricula: f.matricula, ...cli }, dias: 0, total: 0, qtd: 0 }; a.dias = Math.max(a.dias, -dias); a.total += f.valor; a.qtd++; atrasos.set(f.matricula, a); }
    const tipo = dias > 0 && cfg.regua.antes.includes(dias) ? 'lembrete' : dias === 0 && cfg.regua.antes.includes(0) ? 'vence_hoje' : dias < 0 && cfg.regua.depois.includes(-dias) ? 'atraso' : null;
    if (!tipo || f.lembretes?.[`${tipo}_${hj}`]) continue;
    await lembrar(d.id, { tipo }); enviados++;
  }
  let sistemas = 0;
  for (const a of atrasos.values()) { if (a.dias >= (cfg.regua.avisarOrigemDias || 1) && !a.cli.cancelamento?.em) { try { if (await avisarAtraso(a.cli, a.dias, a.total, a.qtd)) sistemas++; } catch { } } }
  // atraso vira notificação para o dono (1 por cliente por dia)
  for (const a of atrasos.values()) if ([1, 5, 10, 15, 30].includes(a.dias)) await notificarDono('ATRASO', `${a.cli.nome}: ${a.dias} dia(s) de atraso`, `${a.qtd} fatura(s) em aberto · ${brl(a.total)}.`, { matricula: a.cli.matricula });
  return { enviados, atrasados: atrasos.size, sistemas };
}
