// Pedidos dos clientes pelo app do Nexum Pay e fila do Solution (27/12/2026, pedido da Wevellen).
// O cliente pede pelo app: acordo de atraso, mudança de plano, alteração dos dados de cobrança, comprovante de pagamento,
// troca do dia do vencimento e pagamento adiantado (3, 6 ou 12 meses com desconto). Nada muda sem a aprovação do Solution
// (equipe de suporte e financeiro no Portal da Equipe, ou a proprietária), e cada ação grava quem fez e quando.
//   Cliente:  POST /api/pedidos {acao: 'listar'|'novo'|'cancelar'|'aceitar'|'recusar'|'responder'}
//   Solution: POST /api/dono/pedidosFila, pedidoVer, pedidoAcao (também para a equipe do CRM NEXUM: suporte, financeiro e coordenador)
//   Dono:     POST /api/dono/pedidosConfig (prazos, descontos do pagamento adiantado, parcelas do acordo)
// Coleções: pay_pedidos (o pedido e o histórico) e pay_comprovantes (a imagem ou o PDF do comprovante, id = pedido).
import { db, C, erro, config, agora, hoje, addDias, difDias, competencia, addMeses, vencimentoDe, r2, brl, dataBr, nomeComp, texto, soD, docFmt, emailOk, registrar, notificarDono, proximoNumero, exigirCliente, ROTAS_EQUIPE_CRM, ORIGENS, APP_URL } from './base.js';
import { grupoCnpj } from './cliente.js';
import { criarFatura, baixar, idFatura } from './faturas.js';
import { gerarBoleto, cancelarBoleto, asaasLigado } from './asaas.js';
import { RH_PLANOS, RH_FID_PADRAO, fidAtiva, valorComFidelidade } from './fidelidade.js';
import { enviarEmail, htmlEmail } from './mensagens.js';
import { acaoSolution } from './solution.js'; // Histórico das ações do Solution (pay_acoes)

const P = () => db.collection('pay_pedidos');
const CP = () => db.collection('pay_comprovantes');

export const TIPOS = { acordo: 'Acordo de atraso', plano: 'Mudança de plano', dados: 'Dados de cobrança', comprovante: 'Comprovante de pagamento', vencimento: 'Troca do dia do vencimento', adiantado: 'Pagamento adiantado' };
export const STATUS = { ABERTO: 'Recebido', EM_ANALISE: 'Em análise', AGUARDANDO_CLIENTE: 'Esperando você', CONCLUIDO: 'Concluído', RECUSADO: 'Não aprovado', CANCELADO: 'Cancelado' };
const ABERTOS = ['ABERTO', 'EM_ANALISE', 'AGUARDANDO_CLIENTE'];
// padrão definido em 27/12/2026 (a proprietária muda no Portal do Dono do Nexum Pay > Integrações e configurações > Pedidos dos clientes)
export const PEDIDOS_PADRAO = { ligado: true, prazoHoras: { acordo: 24, plano: 48, dados: 48, comprovante: 24, vencimento: 48, adiantado: 24 },
  adiantado: { ligado: true, descontos: { 3: 3, 6: 6, 12: 10 }, venceDias: 3 }, acordo: { maxParcelas: 6, validadeDias: 3, limiteEquipe: 20, limiteDono: 50 } };
const PAPEIS_EQUIPE = ['CRM_SUPORTE', 'CRM_FINANCEIRO', 'CRM_COORDENADOR'];
const MAX_ARQUIVO = 900000; // caracteres do data URL (o documento do Firestore aceita até 1 MB)
const LIM_PLANO_EQUIPE = 20, LIM_PLANO_DONO = 50;

export async function cfgPedidos() {
  const c = (await config()).pedidos || {}, p = PEDIDOS_PADRAO;
  const desc = { ...p.adiantado.descontos, ...((c.adiantado || {}).descontos || {}) };
  for (const k of Object.keys(desc)) desc[k] = Math.min(30, Math.max(0, r2(desc[k])));
  return { ligado: c.ligado !== false, prazoHoras: Object.fromEntries(Object.keys(TIPOS).map((k) => [k, Math.min(240, Math.max(1, Number((c.prazoHoras || {})[k]) || p.prazoHoras[k]))])),
    adiantado: { ligado: (c.adiantado || {}).ligado !== false, descontos: desc, venceDias: Math.min(15, Math.max(1, Number((c.adiantado || {}).venceDias) || p.adiantado.venceDias)) },
    acordo: { ...p.acordo, ...(c.acordo || {}), maxParcelas: Math.min(12, Math.max(1, Number((c.acordo || {}).maxParcelas) || p.acordo.maxParcelas)), validadeDias: Math.min(15, Math.max(1, Number((c.acordo || {}).validadeDias) || p.acordo.validadeDias)) } };
}

// ---------------------------------------------------------------- utilidades
const sistemaDe = (o) => ORIGENS[o]?.nome || 'NEXUM';
function cnpjOk(c) {
  c = soD(c); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = (n) => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +c[12] && dv(13) === +c[13];
}
function cpfOk(c) { c = soD(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false; for (const t of [9, 10]) { let s = 0; for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i); if (((s * 10) % 11) % 10 !== +c[t]) return false; } return true; }
const docOk = (d) => cnpjOk(d) || cpfOk(d);
const telOk = (t) => { const d = soD(t); return !d || (d.length >= 10 && d.length <= 13); };
const ipDe = (req) => req?.headers?.get?.('CF-Connecting-IP') || (req?.headers?.get?.('X-Forwarded-For') || '').split(',')[0] || '';
const aparelhoDe = (req) => texto(req?.headers?.get?.('User-Agent'), 160);

/** Preço de cada plano do NEXUM RH: cheio (Painel do Dono do Nexum Pay) e da fidelidade (Painel do Dono do RH). */
async function planosRh() {
  const cfg = await config(), fd = (await db.collection('plataforma').doc('fidelidade').get()).data() || {};
  const cheios = { ...Object.fromEntries(Object.entries(RH_PLANOS).map(([k, p]) => [k, p.cheio])), ...(cfg.origens.NEXUM_RH?.precos || {}) }, fiel = { ...RH_FID_PADRAO.precos, ...(fd.precos || {}) };
  return Object.keys(RH_PLANOS).map((k) => ({ k, nome: RH_PLANOS[k].nome, limite: RH_PLANOS[k].limite, cheio: r2(cheios[k]), fiel: r2(fiel[k]) || r2(cheios[k]) }));
}
const LIMITE_TXT = (n) => (n >= 99999 ? 'funcionários ilimitados' : `até ${n} funcionários`);

/** Contratações do mesmo CNPJ que o cliente logado pode usar (a do login e as liberadas). */
async function minhas(c) { return (await grupoCnpj(c)).filter((x) => x.matricula === c.matricula || x.situacaoAcesso === 'LIBERADO'); }
async function alvoDe(c, matricula) {
  const l = await minhas(c), x = l.find((y) => y.matricula === String(matricula || c.matricula));
  if (!x) throw erro('Contratação não encontrada.', 404);
  return x;
}
async function faturasDe(m) { return (await C.faturas().where('matricula', '==', m).get()).docs.map((d) => ({ id: d.id, ...d.data() })); }
const fatResumo = (f) => ({ id: f.id, descricao: f.competencia ? `Mensalidade de ${nomeComp(f.competencia)}` : f.descricao, valor: r2(f.valor), vencimento: f.vencimento, tipo: f.tipo });

/** Meses que o pagamento adiantado cobre: a partir do mês atual, pulando os que já estão pagos. */
function mesesCobertos(fs, meses) {
  const porComp = new Map(fs.filter((f) => f.tipo === 'MENSALIDADE' && f.competencia && f.situacao !== 'CANCELADA').map((f) => [f.competencia, f]));
  const out = []; let comp = competencia();
  for (let i = 0; out.length < meses && i < meses + 24; i++, comp = addMeses(comp, 1)) { const f = porComp.get(comp); if (f && f.situacao !== 'ABERTA') continue; out.push(comp); }
  return out;
}
function calcAdiantado(c, cfgP, meses) {
  const pct = r2(cfgP.adiantado.descontos[meses] || 0), mensal = r2(c.valorMensal), cheio = r2(mensal * meses), total = r2(cheio * (1 - pct / 100));
  return { meses, pct, mensal, cheio, total, economia: r2(cheio - total) };
}

/** O que o cliente pode pedir para cada contratação (planos com preço, faturas vencidas, dados, adiantado). */
async function opcoesDe(x, cfgP) {
  const fs = await faturasDe(x.matricula), hj = hoje(), abertas = fs.filter((f) => f.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const o = { matricula: x.matricula, origem: x.origem, sistema: sistemaDe(x.origem), plano: x.plano || '', valorMensal: r2(x.valorMensal), diaVencimento: x.diaVencimento || 10,
    vencidas: abertas.filter((f) => f.vencimento < hj).map(fatResumo), abertas: abertas.map(fatResumo),
    dados: { razao: x.razao || x.nome || '', doc: x.doc || '', endereco: x.endereco || '', email: x.email || '', financeiro: { nome: x.financeiro?.nome || x.responsavel || '', email: x.financeiro?.email || '', telefone: x.financeiro?.telefone || x.telefone || '' } },
    fidelidade: fidAtiva(x) ? { fim: x.fidelidade.fim, plano: x.fidelidade.plano || '' } : null };
  if (x.origem === 'NEXUM_RH') {
    const fid = fidAtiva(x);
    o.planos = (await planosRh()).map((p) => ({ k: p.k, nome: p.nome, limite: LIMITE_TXT(p.limite), cheio: p.cheio, preco: fid ? p.fiel : p.cheio, atual: p.k === (x.plano || 'essencial') }));
    o.planoNome = RH_PLANOS[x.plano]?.nome || x.plano || '';
  } else o.planoNome = x.plano || '';
  o.adiantado = cfgP.adiantado.ligado && o.valorMensal > 0 && !o.vencidas.length ? Object.keys(cfgP.adiantado.descontos).map(Number).sort((a, b) => a - b).map((n) => calcAdiantado(x, cfgP, n)) : [];
  return o;
}

/** O pedido como o cliente vê (sem e-mail de quem atendeu e sem notas internas). */
function pub(id, p) {
  const prop = p.proposta ? { faturas: (p.proposta.faturas || []).map((f) => ({ descricao: f.descricao, valor: f.valor, vencimento: f.vencimento })), original: p.proposta.original, total: p.proposta.total, parcelas: p.proposta.parcelas, valorParcela: p.proposta.valorParcela, ultimaParcela: p.proposta.ultimaParcela,
    primeiroVencimento: p.proposta.primeiroVencimento, validade: p.proposta.validade, obs: p.proposta.obs || '', vencida: p.status === 'AGUARDANDO_CLIENTE' && p.proposta.validade < hoje() } : null;
  return { id, numero: p.numero, tipo: p.tipo, tipoNome: TIPOS[p.tipo] || p.tipo, matricula: p.matricula, sistema: p.sistema, status: p.status, statusNome: STATUS[p.status] || p.status, criadoEm: p.criadoEm, prazoEm: p.prazoEm, atualizadoEm: p.atualizadoEm || p.criadoEm,
    resumo: p.resumo || '', resultado: p.resultado || '', proposta: prop, aberto: ABERTOS.includes(p.status), podeCancelar: ABERTOS.includes(p.status), podeAceitar: p.tipo === 'acordo' && p.status === 'AGUARDANDO_CLIENTE' && !!p.proposta && p.proposta.validade >= hoje(),
    historico: (p.historico || []).filter((h) => h.publico !== false).map((h) => ({ em: h.em, quem: h.quem, texto: h.texto })) };
}
const hist = (quem, txt, publico = true, extra = {}) => ({ em: agora(), quem: texto(quem, 80), texto: texto(txt, 600), publico, ...extra });
async function gravarPedido(id, upd, h) {
  const ref = P().doc(id), p = (await ref.get()).data();
  await ref.set({ ...upd, atualizadoEm: agora(), ...(h ? { historico: [...(p?.historico || []), ...(Array.isArray(h) ? h : [h])].slice(-80) } : {}) }, { merge: true });
  return { ...p, ...upd };
}
async function avisarCliente(p, titulo, corpo) {
  const cli = (await C.clientes().doc(p.matricula).get()).data() || {};
  if (!emailOk(cli.email)) return { ok: false, motivo: 'sem e-mail' };
  try { return await enviarEmail(cli.email, `${titulo} · ${p.numero} · Nexum Pay`, htmlEmail({ titulo, destaque: [['Pedido', p.numero], ['Assunto', TIPOS[p.tipo]]], corpo, link: `${APP_URL()}/#pedidos`, botao: 'Ver no Nexum Pay' })); } catch (e) { return { ok: false, motivo: e.message }; }
}

// ---------------------------------------------------------------- pedido novo (cliente)
async function novo(d, c, req) {
  const cfgP = await cfgPedidos(); if (!cfgP.ligado) throw erro('Os pedidos pelo app estão desligados no momento. Fale com o suporte.');
  const tipo = String(d.tipo || ''); if (!TIPOS[tipo]) throw erro('Escolha o que você quer pedir.');
  const x = await alvoDe(c, d.matricula); if (x.situacaoAcesso !== 'LIBERADO') throw erro('Esta contratação ainda não está liberada no Nexum Pay.');
  const meus = (await P().where('matricula', '==', x.matricula).get()).docs.map((q) => ({ id: q.id, ...q.data() }));
  if (meus.filter((p) => p.criadoEm > agora() - 864e5).length >= 10) throw erro('Você já fez muitos pedidos hoje. Acompanhe os que estão abertos ou fale com o suporte.', 429);
  const obs = texto(d.obs, 500), op = await opcoesDe(x, cfgP), det = { obs };
  let resumo = '', arquivo = null;
  const jaAberto = (filtro) => meus.find((p) => ABERTOS.includes(p.status) && p.tipo === tipo && (!filtro || filtro(p)));
  if (tipo !== 'comprovante' && jaAberto()) throw erro(`Você já tem um pedido de ${TIPOS[tipo].toLowerCase()} em andamento (${jaAberto().numero}). Acompanhe em Meus pedidos.`);
  if (tipo === 'acordo') {
    if (!op.vencidas.length) throw erro('Não há faturas vencidas nesta contratação. O acordo é para quem está com mensalidades em atraso.');
    const ids = Array.isArray(d.faturas) && d.faturas.length ? d.faturas.map(String) : op.vencidas.map((f) => f.id), fs = op.vencidas.filter((f) => ids.includes(f.id));
    if (!fs.length) throw erro('Escolha pelo menos uma fatura vencida.');
    const parcelas = Math.min(cfgP.acordo.maxParcelas, Math.max(1, Math.floor(Number(d.parcelas) || 1)));
    Object.assign(det, { faturas: fs, total: r2(fs.reduce((t, f) => t + f.valor, 0)), parcelas });
    resumo = `${fs.length} fatura${fs.length === 1 ? '' : 's'} vencida${fs.length === 1 ? '' : 's'} (${brl(det.total)}), quer pagar em ${parcelas} vez${parcelas === 1 ? '' : 'es'}`;
  } else if (tipo === 'plano') {
    if (x.origem === 'NEXUM_RH') {
      const pl = (op.planos || []).find((p) => p.k === String(d.plano || ''));
      if (!pl) throw erro('Escolha o plano novo.');
      if (pl.atual) throw erro('Este já é o seu plano.');
      const atual = (op.planos || []).find((p) => p.atual);
      Object.assign(det, { plano: pl.k, planoNome: pl.nome, limite: pl.limite, preco: pl.preco, cheio: pl.cheio, planoAtual: atual?.k || x.plano || '', planoAtualNome: atual?.nome || op.planoNome, precoAtual: op.valorMensal, fidelidade: !!op.fidelidade });
      resumo = `De ${det.planoAtualNome} para ${pl.nome} (${brl(pl.preco)} por mês)`;
    } else {
      const t = texto(d.planoTexto, 200); if (t.length < 3) throw erro('Escreva qual plano você quer.');
      Object.assign(det, { planoTexto: t, planoAtualNome: op.planoNome, precoAtual: op.valorMensal });
      resumo = `De ${op.planoNome || 'plano atual'} para: ${t}`;
    }
  } else if (tipo === 'dados') {
    const a = op.dados, n = d.dados || {}, novoD = { razao: texto(n.razao ?? a.razao, 160), doc: soD(n.doc ?? a.doc), endereco: texto(n.endereco ?? a.endereco, 240), email: texto(n.email ?? a.email, 120).toLowerCase(),
      financeiro: { nome: texto(n.financeiro?.nome ?? a.financeiro.nome, 100), email: texto(n.financeiro?.email ?? a.financeiro.email, 120).toLowerCase(), telefone: soD(n.financeiro?.telefone ?? a.financeiro.telefone) } };
    if (novoD.razao.length < 3) throw erro('Escreva a razão social (ou o nome de quem paga).');
    if (novoD.doc !== soD(a.doc) && !docOk(novoD.doc)) throw erro('Confira o CNPJ (ou o CPF): os números não conferem.');
    if (!emailOk(novoD.email)) throw erro('Confira o e-mail de cobrança.');
    if (novoD.financeiro.email && !emailOk(novoD.financeiro.email)) throw erro('Confira o e-mail do responsável financeiro.');
    if (!telOk(novoD.financeiro.telefone)) throw erro('Confira o telefone do responsável financeiro (com DDD).');
    const mud = [];
    if (novoD.razao !== a.razao) mud.push('razão social'); if (novoD.doc !== soD(a.doc)) mud.push('CNPJ'); if (novoD.endereco !== a.endereco) mud.push('endereço'); if (novoD.email !== String(a.email).toLowerCase()) mud.push('e-mail de cobrança');
    if (novoD.financeiro.nome !== a.financeiro.nome || novoD.financeiro.email !== String(a.financeiro.email).toLowerCase() || novoD.financeiro.telefone !== soD(a.financeiro.telefone)) mud.push('responsável financeiro');
    if (!mud.length) throw erro('Nada mudou. Altere o que precisa e envie de novo.');
    Object.assign(det, { antes: { ...a, doc: soD(a.doc) }, novo: novoD, mudou: mud });
    resumo = `Mudar ${mud.join(', ')}`;
  } else if (tipo === 'comprovante') {
    const f = op.abertas.find((y) => y.id === String(d.fatura || ''));
    if (!f) throw erro('Escolha a fatura que você pagou.');
    if (jaAberto((p) => p.detalhes?.fatura?.id === f.id)) throw erro('Você já mandou um comprovante desta fatura. Ele está sendo conferido.');
    const arq = String(d.arquivo || '');
    if (!/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(arq)) throw erro('Mande uma foto (JPG ou PNG) ou um PDF do comprovante.');
    if (arq.length > MAX_ARQUIVO) throw erro('O arquivo ficou grande demais. Tire a foto de novo ou mande um print.');
    if (arq.length < 300) throw erro('O arquivo parece vazio. Tire a foto de novo.');
    const valor = r2(d.valor), data = /^\d{4}-\d{2}-\d{2}$/.test(String(d.data || '')) ? d.data : hoje();
    if (!(valor > 0)) throw erro('Informe o valor que você pagou.');
    if (data > hoje()) throw erro('A data do pagamento não pode ser depois de hoje.');
    Object.assign(det, { fatura: f, valor, data, tipoArquivo: arq.slice(5, arq.indexOf(';')) }); arquivo = arq;
    resumo = `${f.descricao} (${brl(f.valor)}): pagou ${brl(valor)} em ${dataBr(data)}`;
  } else if (tipo === 'vencimento') {
    const dia = Math.floor(Number(d.dia)); if (!(dia >= 1 && dia <= 28)) throw erro('Escolha um dia entre 1 e 28.');
    if (dia === Number(x.diaVencimento)) throw erro('Este já é o dia do seu vencimento.');
    Object.assign(det, { dia, diaAtual: Number(x.diaVencimento) || 10 });
    resumo = `Do dia ${det.diaAtual} para o dia ${dia}`;
  } else if (tipo === 'adiantado') {
    if (!cfgP.adiantado.ligado) throw erro('O pagamento adiantado não está disponível agora.');
    if (op.vencidas.length) throw erro('Há faturas vencidas nesta contratação. Pague as vencidas ou peça um acordo antes de adiantar meses.');
    const meses = Math.floor(Number(d.meses)), a = op.adiantado.find((y) => y.meses === meses);
    if (!a) throw erro('Escolha 3, 6 ou 12 meses.');
    const comps = mesesCobertos(await faturasDe(x.matricula), meses);
    Object.assign(det, { ...a, competencias: comps });
    resumo = `${meses} meses (${nomeComp(comps[0])} a ${nomeComp(comps.at(-1))}) por ${brl(a.total)}, com ${a.pct}% de desconto`;
  }
  const numero = await proximoNumero('pedido', 'PED'), criadoEm = agora(), prazoEm = criadoEm + cfgP.prazoHoras[tipo] * 3600e3;
  const ref = P().doc();
  const p = { numero, tipo, matricula: x.matricula, origem: x.origem, sistema: sistemaDe(x.origem), clienteNome: x.nome || '', doc: soD(x.doc), status: 'ABERTO', criadoEm, prazoEm, atualizadoEm: criadoEm, resumo, detalhes: det,
    pedidoPor: { matricula: c.matricula, ip: ipDe(req), aparelho: aparelhoDe(req) }, temArquivo: !!arquivo, historico: [hist('Você', `Pedido enviado: ${resumo}.${obs ? ' Observação: ' + obs : ''}`)] };
  await ref.set(p);
  if (arquivo) await CP().doc(ref.id).set({ arquivo, matricula: x.matricula, em: criadoEm });
  await notificarDono('PEDIDO', `Pedido do cliente · ${TIPOS[tipo]}`, `${x.nome} (${sistemaDe(x.origem)}): ${resumo}. Prazo ${new Date(prazoEm - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')}. Responda no Portal da Equipe > Pedidos dos clientes.`, { matricula: x.matricula, pedido: ref.id });
  await registrar('Pedido do cliente', `${numero} · ${TIPOS[tipo]} · ${resumo}`, x.nome || 'Cliente', x.matricula);
  return { pedido: pub(ref.id, p) };
}

/** Pedido aberto pela assistente no chat do suporte (suporte-extras-27dez.js chama globalThis.__npayCriarPedido).
 *  Sem os campos do formulário: a equipe responde, monta a proposta (acordo) ou conclui à mão; o cliente pode completar pelo app. */
async function pedidoDoChat(cli, { tipo, texto: txt, chamado }) {
  if (!TIPOS[tipo] || !cli?.matricula) return null;
  const cfgP = await cfgPedidos(); if (!cfgP.ligado) return null;
  const meus = (await P().where('matricula', '==', cli.matricula).get()).docs.map((q) => ({ id: q.id, ...q.data() }));
  const ja = meus.find((p) => ABERTOS.includes(p.status) && p.tipo === tipo);
  if (ja) { await gravarPedido(ja.id, {}, hist('Você', `Pelo chat do suporte: ${texto(txt, 400)}`)); return { id: ja.id, numero: ja.numero, ja: true }; }
  if (meus.filter((p) => p.criadoEm > agora() - 864e5).length >= 10) return null;
  const numero = await proximoNumero('pedido', 'PED'), criadoEm = agora(), ref = P().doc(), resumo = `Pelo chat do suporte: "${texto(txt, 160)}"`;
  await ref.set({ numero, tipo, matricula: cli.matricula, origem: cli.origem, sistema: sistemaDe(cli.origem), clienteNome: cli.nome || '', doc: soD(cli.doc), status: 'ABERTO', criadoEm, prazoEm: criadoEm + cfgP.prazoHoras[tipo] * 3600e3, atualizadoEm: criadoEm,
    resumo, detalhes: { origem: 'chat', texto: texto(txt, 1000), chamado: chamado || '' }, pedidoPor: { matricula: cli.matricula, via: 'chat' }, temArquivo: false, historico: [hist('Você', resumo)] });
  await notificarDono('PEDIDO', `Pedido do cliente pelo chat · ${TIPOS[tipo]}`, `${cli.nome} (${sistemaDe(cli.origem)}): ${texto(txt, 200)}. Responda no Portal da Equipe > Pedidos dos clientes.`, { matricula: cli.matricula, pedido: ref.id });
  return { id: ref.id, numero };
}
globalThis.__npayCriarPedido = pedidoDoChat;

// ---------------------------------------------------------------- aplicar (Solution aprovou)
/** Mensalidades em aberto que ainda vão vencer: muda o valor e/ou o vencimento (cancela o boleto e gera outro com o valor novo). */
async function ajustarAbertas(m, { valor, dia }, motivo) {
  const hj = hoje(), fs = (await faturasDe(m)).filter((f) => f.situacao === 'ABERTA' && f.tipo === 'MENSALIDADE' && f.vencimento >= hj);
  let n = 0;
  for (const f of fs) {
    const upd = {};
    if (valor != null && r2(f.valor) !== r2(valor) && !f.descontoOuro) upd.valor = r2(valor);
    if (dia != null) { const nv = vencimentoDe(f.competencia || f.vencimento.slice(0, 7), dia); if (nv >= hj && nv !== f.vencimento) upd.vencimento = nv; }
    if (!Object.keys(upd).length) continue;
    const temBoleto = f.asaas?.id && f.asaas.status !== 'DELETED';
    if (temBoleto) await cancelarBoleto(f.id, motivo);
    await C.faturas().doc(f.id).set({ ...upd, ajustadaPor: motivo, ajustadaEm: agora() }, { merge: true });
    if (temBoleto && asaasLigado()) await gerarBoleto(f.id, motivo).catch(() => null);
    n++;
  }
  return n;
}

async function aplicarPlano(p, eu, d) {
  const c = (await C.clientes().doc(p.matricula).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  const motivo = `Pedido ${p.numero}`, quando = new Date().toISOString();
  if (p.origem === 'NEXUM_RH') {
    const pls = await planosRh(), pl = pls.find((x) => x.k === p.detalhes.plano); if (!pl) throw erro('Plano não encontrado.');
    const fid = fidAtiva(c), lim = fid ? 0 : eu.papel === 'DONO' ? LIM_PLANO_DONO : LIM_PLANO_EQUIPE, desc = Math.max(0, Math.round(Number(d.desconto) || 0));
    if (desc > lim) throw erro(lim ? `O desconto máximo é ${lim}%.` : 'Cliente no Plano Fidelidade: a mudança sai sem desconto (a fidelidade já tem o preço dela).');
    const mensal = r2(pl.cheio * (1 - desc / 100)), tid = c.origemId;
    let fidN = null;
    if (fid && c.fidelidade.tipo !== 'percentual') fidN = { ...c.fidelidade, plano: pl.k, planoNome: pl.nome, cheio: pl.cheio, mensal: pl.fiel, descontoMensal: r2(pl.cheio - pl.fiel), planoMudouEm: quando, planoMudouPor: motivo };
    if (tid) {
      const tr = db.collection('tenants').doc(tid), t = (await tr.get()).data() || {};
      await tr.set({ plano: pl.k, mensalidade: mensal, planoAlterado: { via: 'nexum-pay', em: quando, de: t.plano || c.plano || '', para: pl.k, mensal, desconto: desc, por: eu.nome, porEmail: eu.email || '', pedido: p.numero },
        ...(fidN && t.fidelidade ? { fidelidade: { ...t.fidelidade, plano: pl.k, mensal: pl.fiel, cheio: pl.cheio, descontoMensal: r2(pl.cheio - pl.fiel) } } : {}) }, { merge: true });
    }
    const novoC = { ...c, ...(fidN ? { fidelidade: fidN } : {}) }, valorMensal = valorComFidelidade(novoC, mensal);
    await C.clientes().doc(p.matricula).set({ plano: pl.k, valorOrigem: mensal, valorMensal, ...(fidN ? { fidelidade: fidN } : {}), planoAlterado: { em: agora(), por: eu.nome, pedido: p.numero } }, { merge: true });
    const aj = await ajustarAbertas(p.matricula, { valor: valorMensal }, motivo);
    return { texto: `Plano mudado para ${pl.nome}. A mensalidade passa a ${brl(valorMensal)}${desc ? ` (${desc}% de desconto)` : ''}${fid ? ', com o preço do Plano Fidelidade' : ''}${aj ? `; ${aj} fatura${aj === 1 ? '' : 's'} em aberto já com o valor novo` : '; vale a partir da próxima fatura'}.`, valorMensal };
  }
  // NexumCell e DATACON: o Solution informa o plano e o valor (o plano no próprio sistema muda lá)
  const nome = texto(d.planoNome || p.detalhes.planoTexto, 80), valor = r2(d.valor);
  if (nome.length < 2) throw erro('Escreva o nome do plano novo.');
  if (!(valor > 0)) throw erro('Informe a mensalidade do plano novo.');
  const valorMensal = valorComFidelidade(c, valor);
  await C.clientes().doc(p.matricula).set({ plano: nome, valorOrigem: valor, valorMensal, valorManual: true, planoAlterado: { em: agora(), por: eu.nome, pedido: p.numero } }, { merge: true });
  const aj = await ajustarAbertas(p.matricula, { valor: valorMensal }, motivo);
  return { texto: `Plano mudado para ${nome}. A mensalidade passa a ${brl(valorMensal)}${aj ? `; ${aj} fatura${aj === 1 ? '' : 's'} em aberto já com o valor novo` : '; vale a partir da próxima fatura'}.`, valorMensal, aviso: `Mude o plano também dentro do ${p.sistema}.` };
}

async function aplicarDados(p, eu) {
  const c = (await C.clientes().doc(p.matricula).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  const n = p.detalhes.novo, docMudou = soD(n.doc) !== soD(c.doc);
  // os dados de cobrança são da empresa: valem para todas as contratações liberadas do mesmo CNPJ
  const grupo = (await grupoCnpj({ matricula: p.matricula, ...c })).filter((x) => x.matricula === p.matricula || x.situacaoAcesso === 'LIBERADO');
  for (const x of grupo) {
    await C.clientes().doc(x.matricula).set({ razao: n.razao, doc: soD(n.doc), endereco: n.endereco, email: n.email, financeiro: n.financeiro, cobrancaManual: { em: agora(), por: eu.nome, pedido: p.numero }, ...(docMudou ? { asaasCliente: '' } : {}) }, { merge: true });
  }
  return { texto: `Dados de cobrança atualizados (${p.detalhes.mudou.join(', ')})${grupo.length > 1 ? ` nas ${grupo.length} contratações deste CNPJ` : ''}.${docMudou ? ' A partir de agora, entre no Nexum Pay com o CNPJ novo.' : ''}`, docMudou };
}

async function aplicarComprovante(p, eu, d) {
  const id = p.detalhes.fatura.id, ref = C.faturas().doc(id), f = (await ref.get()).data();
  if (!f) throw erro('Fatura não encontrada.', 404);
  if (f.situacao === 'PAGA') return { texto: `A fatura já estava paga (recibo ${f.recibo || ''}).`, ja: true };
  if (f.situacao !== 'ABERTA') throw erro('Esta fatura não está mais em aberto.');
  const valor = r2(d.valor ?? p.detalhes.valor), data = /^\d{4}-\d{2}-\d{2}$/.test(String(d.data || '')) ? d.data : p.detalhes.data;
  if (!(valor > 0)) throw erro('Informe o valor conferido.');
  // tira o boleto/PIX do Asaas antes de dar a baixa, para o cliente não pagar duas vezes
  if (f.asaas?.id && f.asaas.status !== 'DELETED') { try { await cancelarBoleto(id, `Comprovante ${p.numero}`); } catch (e) { throw erro(`Não consegui cancelar o boleto no Asaas (${e.message}). Confira no Asaas se a fatura já foi paga por lá.`); } }
  const r = await baixar(id, { valorPago: valor, forma: 'Comprovante conferido', data, por: `${eu.nome} (pedido ${p.numero})` });
  await ref.set({ comprovante: { pedido: p.numero, conferidoPor: eu.nome, em: agora() } }, { merge: true });
  return { texto: `Pagamento de ${brl(valor)} confirmado${r.recibo ? `. Recibo ${r.recibo} enviado para o e-mail da empresa` : ''}.` };
}

async function aplicarVencimento(p, eu) {
  const c = (await C.clientes().doc(p.matricula).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  const dia = p.detalhes.dia, motivo = `Pedido ${p.numero}`;
  await C.clientes().doc(p.matricula).set({ diaVencimento: dia, diaManual: true, vencimentoAlterado: { em: agora(), de: c.diaVencimento || 10, para: dia, por: eu.nome, pedido: p.numero } }, { merge: true });
  const aj = await ajustarAbertas(p.matricula, { dia }, motivo);
  // NEXUM RH: a validade da licença acompanha o vencimento novo quando ele é mais tarde (nunca encurta)
  let validade = '';
  if (p.origem === 'NEXUM_RH' && c.origemId) {
    const tr = db.collection('tenants').doc(c.origemId), t = (await tr.get()).data() || {}, atual = String(typeof t.expiraTs === 'string' ? t.expiraTs : t.expiraTs?.toDate?.()?.toISOString?.() || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(atual)) { const cand = vencimentoDe(atual.slice(0, 7), dia); if (cand > atual) { await tr.set({ expiraTs: new Date(cand + 'T12:00:00Z') }, { merge: true }); validade = cand; } }
  }
  return { texto: `O vencimento passou para o dia ${dia}${aj ? `; ${aj} fatura${aj === 1 ? '' : 's'} em aberto com a data nova` : '; vale a partir da próxima fatura'}.`, validade };
}

async function aplicarAdiantado(p, eu) {
  const c = (await C.clientes().doc(p.matricula).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  const fs = await faturasDe(p.matricula), hj = hoje(), cfgP = await cfgPedidos();
  if (fs.some((f) => f.situacao === 'ABERTA' && f.vencimento < hj)) throw erro('O cliente está com faturas vencidas. Resolva o atraso antes do pagamento adiantado.');
  const det = p.detalhes, comps = mesesCobertos(fs, det.meses);
  // usa o valor que o cliente viu no pedido (o desconto e a mensalidade daquele momento)
  const total = r2(det.mensal * comps.length * (1 - det.pct / 100)), venc = addDias(hj, cfgP.adiantado.venceDias);
  const desc = texto(`Pagamento adiantado de ${comps.length} mensalidades (${nomeComp(comps[0])} a ${nomeComp(comps.at(-1))}) com ${det.pct}% de desconto`, 160);
  const f = await criarFatura({ matricula: p.matricula, valor: total, vencimento: venc, descricao: desc, tipo: 'ADIANTADO', por: `${eu.nome} (pedido ${p.numero})`, boleto: true });
  await C.faturas().doc(f.id).set({ adiantado: { pedido: p.numero, pedidoId: p.id, competencias: comps, meses: comps.length, pct: det.pct, valorMensal: det.mensal } }, { merge: true });
  return { texto: `Cobrança gerada: ${brl(total)} com vencimento em ${dataBr(venc)}. Ao pagar, as mensalidades de ${nomeComp(comps[0])} a ${nomeComp(comps.at(-1))} ficam quitadas.`, faturaId: f.id };
}

/** Chamado por baixar() quando a fatura do pagamento adiantado é paga: quita as mensalidades cobertas. */
export async function adiantadoPago(id, f) {
  const a = f.adiantado; if (!a || !Array.isArray(a.competencias)) return { sem: true };
  const cli = (await C.clientes().doc(f.matricula).get()).data() || {}, dia = cli.diaVencimento || 10, valorCada = r2(a.valorMensal * (1 - a.pct / 100));
  let quitadas = 0;
  for (const comp of a.competencias) {
    const ref = C.faturas().doc(idFatura(f.matricula, comp)), s = (await ref.get()).data();
    if (s && s.situacao === 'PAGA') continue;
    if (s?.asaas?.id && s.asaas.status !== 'DELETED') await cancelarBoleto(ref.id, 'Pagamento adiantado').catch(() => null);
    await ref.set({ ...(s || {}), matricula: f.matricula, origem: f.origem, clienteNome: f.clienteNome || cli.nome || '', tipo: 'MENSALIDADE', competencia: comp, descricao: `Mensalidade ${ORIGENS[f.origem]?.nome || ''} (paga no adiantado)`.trim(), valor: valorCada,
      vencimento: s?.vencimento || vencimentoDe(comp, dia), situacao: 'PAGA', pagoEm: agora(), pagoData: f.pagoData || hoje(), valorPago: 0, forma: 'Pagamento adiantado', recibo: f.recibo || '', coberta: { fatura: id, recibo: f.recibo || '', pedido: a.pedido }, baixaPor: 'Pagamento adiantado',
      criadoEm: s?.criadoEm || agora(), criadoPor: s?.criadoPor || 'Pagamento adiantado', lembretes: s?.lembretes || {}, ...(s?.asaas ? { asaas: { ...s.asaas, status: 'DELETED', statusNome: 'Cancelado', linhaDigitavel: '', codigoBarras: '', pixCopiaCola: '', pixImg: '' } } : { asaas: null }) });
    quitadas++;
  }
  // NEXUM RH: a licença vale até o vencimento do mês seguinte ao último coberto
  if (f.origem === 'NEXUM_RH' && cli.origemId) {
    const tr = db.collection('tenants').doc(cli.origemId), t = (await tr.get()).data() || {}, atual = String(typeof t.expiraTs === 'string' ? t.expiraTs : t.expiraTs?.toDate?.()?.toISOString?.() || '').slice(0, 10);
    const ate = vencimentoDe(addMeses(a.competencias.at(-1), 1), dia);
    if (!atual || ate > atual) await tr.set({ expiraTs: new Date(ate + 'T12:00:00Z') }, { merge: true });
  }
  if (a.pedidoId) await gravarPedido(a.pedidoId, {}, hist('Sistema', `Pagamento recebido. As mensalidades de ${nomeComp(a.competencias[0])} a ${nomeComp(a.competencias.at(-1))} estão quitadas.`));
  await registrar('Pagamento adiantado quitou mensalidades', `${f.matricula} · ${a.competencias.join(', ')}`, 'Pagamento adiantado', id);
  return { quitadas };
}

/** O cliente aceitou o acordo: cancela as faturas vencidas escolhidas e gera as parcelas com boleto e PIX. */
async function aplicarAcordo(id, p, c, req) {
  const pr = p.proposta, motivo = `Acordo ${p.numero}`, atuais = [];
  for (const f0 of pr.faturas) { const s = (await C.faturas().doc(f0.id).get()).data(); if (!s || s.situacao !== 'ABERTA' || s.matricula !== p.matricula) throw erro('Uma das faturas do acordo mudou (pode ter sido paga). Peça uma proposta nova em Meus pedidos.'); atuais.push({ id: f0.id, ...s }); }
  const aceite = { em: agora(), ip: ipDe(req), aparelho: aparelhoDe(req), matricula: c.matricula };
  await gravarPedido(id, { status: 'CONCLUIDO', aceite, aplicando: true }, hist('Você', 'Acordo aceito no app.'));
  for (const f of atuais) {
    if (f.asaas?.id && f.asaas.status !== 'DELETED') await cancelarBoleto(f.id, motivo).catch(() => null);
    await C.faturas().doc(f.id).set({ situacao: 'CANCELADA', canceladaEm: agora(), canceladaPor: motivo, acordo: { pedido: p.numero, pedidoId: id } }, { merge: true });
  }
  const novas = [];
  for (let i = 0; i < pr.parcelas; i++) {
    const valor = i === pr.parcelas - 1 ? pr.ultimaParcela : pr.valorParcela, venc = i === 0 ? pr.primeiroVencimento : addMesesData(pr.primeiroVencimento, i);
    const f = await criarFatura({ matricula: p.matricula, valor, vencimento: venc, descricao: `${motivo} · parcela ${i + 1} de ${pr.parcelas}`, tipo: 'ACORDO', por: motivo, boleto: true });
    await C.faturas().doc(f.id).set({ acordo: { pedido: p.numero, pedidoId: id, parcela: i + 1, de: pr.parcelas } }, { merge: true });
    novas.push({ id: f.id, valor, vencimento: venc });
  }
  const resultado = `Acordo feito: ${pr.parcelas} parcela${pr.parcelas === 1 ? '' : 's'} (${novas.map((x) => `${brl(x.valor)} em ${dataBr(x.vencimento)}`).join('; ')}). As faturas antigas foram substituídas.`;
  await gravarPedido(id, { resultado, aplicando: false, faturasNovas: novas }, hist('Sistema', resultado));
  await registrar('Acordo aceito pelo cliente', `${p.numero} · ${p.matricula} · ${brl(pr.total)} em ${pr.parcelas}x`, c.nome || 'Cliente', p.matricula);
  await notificarDono('PEDIDO', `Acordo aceito · ${p.numero}`, `${p.clienteNome}: ${resultado}`, { matricula: p.matricula, pedido: id });
  return { resultado, novas };
}
function addMesesData(iso, n) { const [a, m, d] = iso.split('-').map(Number), comp = addMeses(`${a}-${String(m).padStart(2, '0')}`, n); return vencimentoDe(comp, d); }

// ---------------------------------------------------------------- rotas do cliente
async function rotaCliente(d, req) {
  const c = await exigirCliente(req), acao = String(d.acao || 'listar');
  if (acao === 'novo') return novo(d, c, req);
  const mats = (await minhas(c)).map((x) => x.matricula);
  if (acao === 'listar') {
    const cfgP = await cfgPedidos(), itens = [];
    for (const m of mats) itens.push(...(await P().where('matricula', '==', m).get()).docs.map((q) => pub(q.id, q.data())));
    itens.sort((a, b) => (b.aberto - a.aberto) || (b.atualizadoEm - a.atualizadoEm));
    const opcoes = [];
    if (d.opcoes !== false) for (const x of await minhas(c)) if (x.situacaoAcesso === 'LIBERADO') opcoes.push(await opcoesDe(x, cfgP));
    return { ligado: cfgP.ligado, itens: itens.slice(0, 60), opcoes, tipos: TIPOS, maxParcelas: cfgP.acordo.maxParcelas };
  }
  const id = String(d.id || ''), ref = P().doc(id), p = (await ref.get()).data();
  if (!p || !mats.includes(p.matricula)) throw erro('Pedido não encontrado.', 404);
  if (acao === 'cancelar') {
    if (!ABERTOS.includes(p.status)) throw erro('Este pedido já foi encerrado.');
    const n = await gravarPedido(id, { status: 'CANCELADO', encerradoEm: agora() }, hist('Você', 'Pedido cancelado por você.'));
    return { pedido: pub(id, n) };
  }
  if (acao === 'responder') {
    const t = texto(d.texto, 500); if (t.length < 2) throw erro('Escreva a mensagem.');
    if (!ABERTOS.includes(p.status)) throw erro('Este pedido já foi encerrado. Faça um pedido novo ou fale com o suporte.');
    const n = await gravarPedido(id, p.status === 'AGUARDANDO_CLIENTE' && p.tipo !== 'acordo' ? { status: 'EM_ANALISE' } : {}, hist('Você', t));
    return { pedido: pub(id, n) };
  }
  if (acao === 'aceitar' || acao === 'recusar') {
    if (p.tipo !== 'acordo' || p.status !== 'AGUARDANDO_CLIENTE' || !p.proposta) throw erro('Não há proposta de acordo esperando a sua resposta.');
    if (acao === 'recusar') {
      const n = await gravarPedido(id, { status: 'EM_ANALISE', proposta: { ...p.proposta, recusadaEm: agora() } }, hist('Você', `Proposta recusada.${d.motivo ? ' ' + texto(d.motivo, 300) : ''}`));
      await notificarDono('PEDIDO', `Proposta de acordo recusada · ${p.numero}`, `${p.clienteNome} recusou a proposta.${d.motivo ? ' Motivo: ' + texto(d.motivo, 200) : ''}`, { matricula: p.matricula, pedido: id });
      return { pedido: pub(id, n) };
    }
    if (d.aceito !== true) throw erro('Marque que leu e aceita as condições do acordo.');
    if (p.proposta.validade < hoje()) throw erro('A proposta venceu. Peça uma nova em Meus pedidos.');
    const r = await aplicarAcordo(id, p, c, req);
    return { pedido: pub(id, (await ref.get()).data()), ...r };
  }
  throw erro('Ação inválida.');
}

// ---------------------------------------------------------------- rotas do Solution (Portal da Equipe) e do dono
function exigirPapel(eu) {
  if (String(eu.papel || '').startsWith('CRM_') && !PAPEIS_EQUIPE.includes(eu.papel)) throw erro('A sua função na equipe não atende os pedidos dos clientes. Fale com a proprietária.', 403, 'semAcesso');
}
const filaItem = (id, p) => ({ id, numero: p.numero, tipo: p.tipo, tipoNome: TIPOS[p.tipo], status: p.status, statusNome: STATUS[p.status], matricula: p.matricula, sistema: p.sistema, origem: p.origem, clienteNome: p.clienteNome, resumo: p.resumo,
  criadoEm: p.criadoEm, prazoEm: p.prazoEm, atualizadoEm: p.atualizadoEm, atrasado: ABERTOS.includes(p.status) && p.status !== 'AGUARDANDO_CLIENTE' && p.prazoEm < agora(), responsavel: p.responsavel || null, encerradoEm: p.encerradoEm || null, encerradoPor: p.encerradoPor || null });

const ROTAS_DONO_PED = {
  async pedidosFila(d, req, eu) {
    exigirPapel(eu);
    const todos = (await P().get()).docs.map((q) => filaItem(q.id, q.data()));
    const abertos = todos.filter((p) => ABERTOS.includes(p.status)), resumo = { abertos: abertos.length, atrasados: abertos.filter((p) => p.atrasado).length, esperandoCliente: abertos.filter((p) => p.status === 'AGUARDANDO_CLIENTE').length,
      porTipo: Object.fromEntries(Object.keys(TIPOS).map((k) => [k, abertos.filter((p) => p.tipo === k).length])) };
    if (d.resumo) return { resumo };
    const f = String(d.filtro || 'abertos'), lim = agora() - 60 * 864e5;
    let itens = f === 'abertos' ? abertos : f === 'atrasados' ? abertos.filter((p) => p.atrasado) : f === 'encerrados' ? todos.filter((p) => !ABERTOS.includes(p.status) && (p.encerradoEm || p.atualizadoEm) >= lim) : todos.filter((p) => (p.atualizadoEm || p.criadoEm) >= lim);
    if (d.tipo && TIPOS[d.tipo]) itens = itens.filter((p) => p.tipo === d.tipo);
    itens.sort((a, b) => (f === 'abertos' || f === 'atrasados' ? (a.status === 'AGUARDANDO_CLIENTE') - (b.status === 'AGUARDANDO_CLIENTE') || a.prazoEm - b.prazoEm : (b.atualizadoEm || 0) - (a.atualizadoEm || 0)));
    return { resumo, itens: itens.slice(0, 300), tipos: TIPOS, status: STATUS, agora: agora() };
  },

  async pedidoVer(d, req, eu) {
    exigirPapel(eu);
    const id = String(d.id || ''), p = (await P().doc(id).get()).data(); if (!p) throw erro('Pedido não encontrado.', 404);
    const c = (await C.clientes().doc(p.matricula).get()).data() || {}, cfgP = await cfgPedidos(), fs = await faturasDe(p.matricula), hj = hoje();
    const cliente = { matricula: p.matricula, nome: c.nome, razao: c.razao, doc: docFmt(c.doc), email: c.email, telefone: c.telefone, responsavel: c.responsavel, plano: c.plano, valorMensal: c.valorMensal, diaVencimento: c.diaVencimento, situacaoAcesso: c.situacaoAcesso, sistema: sistemaDe(c.origem), origem: c.origem,
      fidelidade: fidAtiva(c) ? { fim: c.fidelidade.fim, plano: c.fidelidade.plano || '', tipo: c.fidelidade.tipo } : null };
    const abertas = fs.filter((f) => f.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento)).map((f) => ({ ...fatResumo(f), vencida: f.vencimento < hj, boleto: !!(f.asaas?.id && f.asaas.status !== 'DELETED') }));
    const out = { pedido: { id, ...p, ...filaItem(id, p) }, cliente, abertas, config: { acordo: cfgP.acordo, limitePlano: fidAtiva(c) ? 0 : eu.papel === 'DONO' ? LIM_PLANO_DONO : LIM_PLANO_EQUIPE, limiteAcordo: eu.papel === 'DONO' ? cfgP.acordo.limiteDono : cfgP.acordo.limiteEquipe }, eu: { nome: eu.nome, papel: eu.papel } };
    if (p.tipo === 'plano' && p.origem === 'NEXUM_RH') out.planos = (await planosRh()).map((x) => ({ ...x, limite: LIMITE_TXT(x.limite) }));
    if (p.tipo === 'adiantado') out.coberturaAgora = mesesCobertos(fs, p.detalhes.meses);
    if (p.temArquivo) { const a = (await CP().doc(id).get()).data(); out.arquivo = a?.arquivo || ''; }
    return out;
  },

  async pedidoAcao(d, req, eu) {
    exigirPapel(eu);
    const id = String(d.id || ''), ref = P().doc(id), p0 = (await ref.get()).data(); if (!p0) throw erro('Pedido não encontrado.', 404);
    const p = { id, ...p0 }, acao = String(d.acao || ''), quem = eu.nome || eu.email, assinatura = { nome: eu.nome, email: eu.email || '', papel: eu.papel };
    const aberto = ABERTOS.includes(p.status);
    if (acao === 'assumir') {
      if (!aberto) throw erro('Este pedido já foi encerrado.');
      const n = await gravarPedido(id, { responsavel: { ...assinatura, em: agora() }, ...(p.status === 'ABERTO' ? { status: 'EM_ANALISE' } : {}) }, hist(quem, `${eu.nome} assumiu o pedido.`, false));
      return { pedido: filaItem(id, n) };
    }
    if (acao === 'nota') {
      const t = texto(d.texto, 600); if (t.length < 2) throw erro('Escreva a mensagem.');
      const publico = d.publico === true, perguntar = publico && d.esperarCliente === true && aberto;
      const n = await gravarPedido(id, { ...(perguntar ? { status: 'AGUARDANDO_CLIENTE' } : {}), ...(!p.responsavel && aberto ? { responsavel: { ...assinatura, em: agora() } } : {}) }, hist(publico ? 'Equipe NEXUM' : quem, t, publico, { por: eu.nome }));
      if (publico) await avisarCliente(p, 'Resposta sobre o seu pedido', `Olá!\n\nA equipe NEXUM respondeu o seu pedido de ${TIPOS[p.tipo].toLowerCase()}:\n\n"${t}"\n\nVocê pode responder e acompanhar em Meus pedidos, no Nexum Pay.`);
      return { pedido: filaItem(id, n) };
    }
    if (!aberto) throw erro('Este pedido já foi encerrado.');
    if (acao === 'recusar') {
      const motivo = texto(d.motivo, 500); if (motivo.length < 5) throw erro('Escreva o motivo para o cliente (ele vê no app).');
      const n = await gravarPedido(id, { status: 'RECUSADO', resultado: motivo, encerradoEm: agora(), encerradoPor: assinatura }, hist('Equipe NEXUM', `Pedido não aprovado: ${motivo}`, true, { por: eu.nome }));
      await registrar('Pedido do cliente recusado', `${p.numero} · ${TIPOS[p.tipo]} · ${motivo}`, eu.nome, p.matricula);
      await avisarCliente(p, 'Seu pedido não foi aprovado', `Olá!\n\nO seu pedido de ${TIPOS[p.tipo].toLowerCase()} não foi aprovado.\n\nMotivo: ${motivo}\n\nSe tiver dúvida, fale com o suporte pelo Nexum Pay.`);
      return { pedido: filaItem(id, n) };
    }
    if (acao === 'proposta') {
      if (p.tipo !== 'acordo') throw erro('A proposta é só para o acordo de atraso.');
      const cfgP = await cfgPedidos(), hj = hoje(), ids = Array.isArray(d.faturas) ? d.faturas.map(String) : [];
      const fs = []; for (const fid of ids) { const s = (await C.faturas().doc(fid).get()).data(); if (!s || s.matricula !== p.matricula || s.situacao !== 'ABERTA') throw erro('Uma das faturas escolhidas não está em aberto.'); fs.push({ id: fid, ...s }); }
      if (!fs.length) throw erro('Escolha as faturas que entram no acordo.');
      const original = r2(fs.reduce((t, f) => t + f.valor, 0)), total = r2(d.total ?? original), parcelas = Math.floor(Number(d.parcelas) || 1);
      const lim = eu.papel === 'DONO' ? cfgP.acordo.limiteDono : cfgP.acordo.limiteEquipe;
      if (!(total > 0)) throw erro('Informe o valor total do acordo.');
      if (total < r2(original * (1 - lim / 100))) throw erro(`O desconto máximo no acordo é ${lim}% (mínimo de ${brl(original * (1 - lim / 100))}).`);
      if (!(parcelas >= 1 && parcelas <= cfgP.acordo.maxParcelas)) throw erro(`O acordo vai de 1 a ${cfgP.acordo.maxParcelas} parcelas.`);
      const valorParcela = r2(Math.floor((total / parcelas) * 100) / 100), ultimaParcela = r2(total - valorParcela * (parcelas - 1));
      if (valorParcela < 10) throw erro('Cada parcela precisa ser de pelo menos R$ 10,00.');
      const primeiro = /^\d{4}-\d{2}-\d{2}$/.test(String(d.primeiroVencimento || '')) ? d.primeiroVencimento : addDias(hj, 3);
      if (primeiro < hj || difDias(primeiro, hj) > 30) throw erro('O primeiro vencimento precisa ser entre hoje e os próximos 30 dias.');
      const validade = addDias(hj, Math.min(15, Math.max(1, Number(d.validadeDias) || cfgP.acordo.validadeDias)));
      const proposta = { faturas: fs.map(fatResumo), original, total, desconto: r2(original - total), parcelas, valorParcela, ultimaParcela, primeiroVencimento: primeiro, validade, obs: texto(d.obs, 400), por: assinatura, em: agora() };
      const resumo = `${brl(total)} em ${parcelas} parcela${parcelas === 1 ? '' : 's'}${parcelas > 1 ? ` de ${brl(valorParcela)}` : ''}, primeira em ${dataBr(primeiro)}`;
      const n = await gravarPedido(id, { status: 'AGUARDANDO_CLIENTE', proposta, responsavel: p.responsavel || { ...assinatura, em: agora() } }, hist('Equipe NEXUM', `Proposta de acordo: ${resumo}${proposta.desconto > 0 ? ` (desconto de ${brl(proposta.desconto)})` : ''}. Vale até ${dataBr(validade)}.${proposta.obs ? ' ' + proposta.obs : ''}`, true, { por: eu.nome }));
      await registrar('Proposta de acordo montada', `${p.numero} · ${resumo}`, eu.nome, p.matricula);
      await acaoSolution({ tipos: ['acordo', ...(proposta.desconto > 0 ? ['desconto'] : [])], eu, matricula: p.matricula, nome: p.clienteNome, resumo: `Proposta de acordo ${p.numero}: ${resumo}`, antes: { total: original }, depois: { total }, valor: total, rota: 'pedidoAcao' }).catch(() => null);
      await avisarCliente(p, 'Sua proposta de acordo está pronta', `Olá!\n\nPreparamos o acordo das mensalidades em atraso: ${resumo}${proposta.desconto > 0 ? `, com desconto de ${brl(proposta.desconto)}` : ''}.\n\nAbra o Nexum Pay, confira e aceite em Meus pedidos. A proposta vale até ${dataBr(validade)}.`);
      return { pedido: filaItem(id, n) };
    }
    if (acao === 'concluir') {
      const t = texto(d.texto, 500); if (t.length < 5) throw erro('Escreva o que foi feito (o cliente vê).');
      const n = await gravarPedido(id, { status: 'CONCLUIDO', resultado: t, encerradoEm: agora(), encerradoPor: assinatura, aprovadoPor: assinatura, concluidoAMao: true }, hist('Equipe NEXUM', `Pedido concluído. ${t}`, true, { por: eu.nome }));
      await registrar('Pedido do cliente concluído à mão', `${p.numero} · ${TIPOS[p.tipo]} · ${t}`, eu.nome, p.matricula);
      await avisarCliente(p, 'Seu pedido foi concluído', `Olá!\n\nO seu pedido de ${TIPOS[p.tipo].toLowerCase()} foi concluído.\n\n${t}`);
      return { pedido: filaItem(id, n), resultado: t };
    }
    if (acao === 'aprovar') {
      if (p.tipo === 'acordo') throw erro('No acordo, monte a proposta: o cliente aceita no app.');
      if (p.detalhes?.origem === 'chat') throw erro('Este pedido veio pelo chat e não tem os dados do formulário. Peça ao cliente para fazer o pedido pelo app (Pedidos à NEXUM) ou conclua à mão depois de resolver.');
      const ap = { plano: aplicarPlano, dados: aplicarDados, comprovante: aplicarComprovante, vencimento: aplicarVencimento, adiantado: aplicarAdiantado }[p.tipo];
      await gravarPedido(id, { aplicando: true }, null);
      let r;
      try { r = await ap(p, eu, d); } catch (e) { await gravarPedido(id, { aplicando: false }, hist(quem, `Não foi possível aplicar: ${e.message}`, false)); throw e; }
      const n = await gravarPedido(id, { status: 'CONCLUIDO', aplicando: false, resultado: r.texto, encerradoEm: agora(), encerradoPor: assinatura, aprovadoPor: assinatura, ...(r.faturaId ? { faturaId: r.faturaId } : {}) },
        [hist('Equipe NEXUM', `Pedido aprovado. ${r.texto}`, true, { por: eu.nome }), ...(d.nota ? [hist(quem, texto(d.nota, 400), false)] : [])]);
      await registrar('Pedido do cliente aprovado', `${p.numero} · ${TIPOS[p.tipo]} · ${r.texto}`, eu.nome, p.matricula);
      await acaoSolution({ tipos: { plano: ['plano'], dados: ['dados'], comprovante: ['baixa'], vencimento: ['vencimento'], adiantado: ['fatura', 'desconto'] }[p.tipo], eu, matricula: p.matricula, nome: p.clienteNome, fatura: r.faturaId || p.detalhes?.fatura?.id || '', resumo: `Pedido ${p.numero} (${TIPOS[p.tipo]}): ${r.texto}`, valor: r.valorMensal ?? (p.tipo === 'comprovante' ? (d.valor ?? p.detalhes?.valor) : p.tipo === 'adiantado' ? p.detalhes?.total : null), rota: 'pedidoAcao' }).catch(() => null);
      await avisarCliente(p, 'Seu pedido foi aprovado', `Olá!\n\nO seu pedido de ${TIPOS[p.tipo].toLowerCase()} foi aprovado.\n\n${r.texto}`);
      return { pedido: filaItem(id, n), resultado: r.texto, aviso: r.aviso || '' };
    }
    throw erro('Ação inválida.');
  },

  async pedidosConfig(d, req, eu) {
    if (eu.papel !== 'DONO') throw erro('Só a proprietária muda as configurações dos pedidos.', 403, 'semAcesso');
    if (d.salvar && typeof d.salvar === 'object') {
      const x = d.salvar, atual = ((await C.config().get()).data() || {}).pedidos || {}, n = { ...atual };
      if (typeof x.ligado === 'boolean') n.ligado = x.ligado;
      if (x.prazoHoras && typeof x.prazoHoras === 'object') n.prazoHoras = Object.fromEntries(Object.keys(TIPOS).map((k) => [k, Math.min(240, Math.max(1, Math.round(Number(x.prazoHoras[k] ?? atual.prazoHoras?.[k] ?? PEDIDOS_PADRAO.prazoHoras[k]) || 1)))]));
      if (x.adiantado && typeof x.adiantado === 'object') {
        const dsc = {}; for (const k of ['3', '6', '12']) dsc[k] = Math.min(30, Math.max(0, r2(x.adiantado.descontos?.[k] ?? atual.adiantado?.descontos?.[k] ?? PEDIDOS_PADRAO.adiantado.descontos[k])));
        n.adiantado = { ligado: x.adiantado.ligado !== false, descontos: dsc, venceDias: Math.min(15, Math.max(1, Math.round(Number(x.adiantado.venceDias) || PEDIDOS_PADRAO.adiantado.venceDias))) };
      }
      if (x.acordo && typeof x.acordo === 'object') n.acordo = { maxParcelas: Math.min(12, Math.max(1, Math.round(Number(x.acordo.maxParcelas) || 6))), validadeDias: Math.min(15, Math.max(1, Math.round(Number(x.acordo.validadeDias) || 3))),
        limiteEquipe: Math.min(50, Math.max(0, Math.round(Number(x.acordo.limiteEquipe ?? 20)))), limiteDono: Math.min(90, Math.max(0, Math.round(Number(x.acordo.limiteDono ?? 50)))) };
      await C.config().set({ pedidos: n }, { merge: true });
      const { limparCacheConfig } = await import('./base.js'); limparCacheConfig();
      await registrar('Configurações dos pedidos alteradas', JSON.stringify(n).slice(0, 380), eu.nome);
    }
    return { config: await cfgPedidos(), padrao: PEDIDOS_PADRAO, tipos: TIPOS };
  },
};

export const ROTAS_CLIENTE_PED = { pedidos: rotaCliente };
export { ROTAS_DONO_PED };
// a equipe do CRM NEXUM (Solution) usa a fila sem ser dona do Nexum Pay
for (const r of ['pedidosFila', 'pedidoVer', 'pedidoAcao']) if (!ROTAS_EQUIPE_CRM.includes(r)) ROTAS_EQUIPE_CRM.push(r);
export const VERSAO_PEDIDOS = 'PED-27-dez';
