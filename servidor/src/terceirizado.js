// Recrutamento terceirizado ligado ao NEXUM PAY (27/12/2026, pedido da Wevellen, item 5 da lista do Recrutamento; marca RST-27-dez).
// Quando a NEXUM faz a seleção para um cliente (pedidos em rsTerceirizado, empresa nexum-selecao do Recrutamento):
//   - cada candidato apresentado vira UMA cobrança pendente de "Recrutamento terceirizado por candidato" (catálogo, R$ 200);
//   - cada candidato marcado como contratado (pela empresa no NEXUM RH ou pela NEXUM) vira UMA cobrança pendente de
//     "Recrutamento terceirizado por contratado" (catálogo, R$ 400).
// A mesma pessoa apresentada de novo no mesmo pedido (outra vaga, tirada e posta de volta) não gera outra cobrança: as chaves
// de e-mail, telefone, inscrição e nome são comparadas dentro do pedido. Nada é cobrado do cliente sem a aprovação do Solution
// (proprietária, Financeiro e Coordenador). Aprovar cria uma fatura avulsa no NEXUM PAY do cliente (boleto e PIX pelo Asaas, como
// as outras), manda o e-mail ao cliente e devolve o texto pronto do WhatsApp para quem aprovou enviar.
// Candidatos apresentados antes de pay_config/geral.rst.desde (padrão 2026-12-27) ficam fora, para não cobrar de novo o que foi
// cobrado à mão no Painel do Dono. Contratações antes dessa data também.
//   Solution: POST /api/dono/rstFila {situacao?}, rstAprovar {ids, matricula, vencimento, obs, conferir?}, rstRecusar {ids, motivo},
//             rstVoltar {ids} (só a proprietária: recusada volta a pendente), rstConfig {ligado, desde} (só a proprietária)
//   Rotina de hora em hora: sincronizarRst() cria as pendências novas.
// Coleção só do servidor: pay_rst (uma pendência por candidato e tipo). No pedido (rsTerceirizado) o servidor grava só
// payCobranca { <idCandidato>: { candidato, contratado } } com a situação, para o Painel do Dono e o Recrutamento mostrarem.
import { db, C, erro, config, limparCacheConfig, agora, hoje, addDias, r2, brl, dataBr, texto, soD, primeiro, telWa, emailOk, sha256, normMatricula, registrar, notificarDono, ORIGENS, APP_URL } from './base.js';
import { criarFatura } from './faturas.js';
import { solCfg, acaoSolution } from './solution.js';
import { enviarEmail, htmlEmail, emailLigado, registrarDisparo } from './mensagens.js';

export const RST_VERSAO = 'RST-27-dez';
export const RST_PADRAO = { ligado: true, desde: '2026-12-27', venceDias: 5 };
const R = () => db.collection('pay_rst');
const PEDS = () => db.collection('rsTerceirizado');
const PODE = ['DONO', 'EQUIPE', 'FINANCEIRO', 'CRM_FINANCEIRO', 'CRM_COORDENADOR'];
const TIPOS = { candidato: { servico: 'rs_candidato', nome: 'Candidato apresentado' }, contratado: { servico: 'rs_contratado', nome: 'Candidato contratado' } };
export const SITUACOES = { PENDENTE: 'Esperando aprovação', PROCESSANDO: 'Sendo cobrada', COBRADO: 'Cobrada', RECUSADO: 'Sem cobrança' };
const exige = (eu) => { if (!PODE.includes(String(eu?.papel || ''))) throw erro('As cobranças da seleção terceirizada são do Financeiro, do Coordenador e da proprietária.', 403, 'semAcesso'); };
const exigeDona = (eu) => { if (String(eu?.papel || '') !== 'DONO') throw erro('Só a proprietária pode fazer isso.', 403, 'semAcesso'); };
const diaDe = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10) : '');
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const idSeg = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'x';

export async function rstCfg() {
  const c = (await config()).rst || {};
  return { ligado: c.ligado !== false, desde: /^\d{4}-\d{2}-\d{2}$/.test(c.desde || '') ? c.desde : RST_PADRAO.desde, venceDias: Math.min(30, Math.max(1, Number(c.venceDias) || RST_PADRAO.venceDias)) };
}

/** Chaves (com hash, sem guardar o contato) que dizem se é a mesma pessoa dentro do mesmo pedido. */
async function chavesDe(pedidoId, c) {
  const l = [], em = String(c.email || '').trim().toLowerCase(), tel = soD(c.telefone).replace(/^55(?=\d{10,11}$)/, ''), nm = norm(c.nome);
  if (emailOk(em)) l.push('e:' + em);
  if (tel.length >= 10) l.push('t:' + tel.slice(-11));
  if (c.appId) l.push('a:' + String(c.appId));
  if (nm.length >= 5) l.push('n:' + nm);
  return Promise.all(l.map(async (k) => (await sha256(pedidoId + '|' + k)).slice(0, 24)));
}

/** Cliente do NEXUM PAY que paga o pedido: pela empresa do NEXUM RH (tid) e, sem ela, pelo CNPJ. */
async function clienteDoPedido(p, cache) {
  const k = `${p.tid || ''}|${soD(p.cnpj)}`; if (cache && cache.has(k)) return cache.get(k);
  let out = null;
  if (p.tid) {
    const ix = (await C.indice().doc(`NEXUM_RH_${String(p.tid).replace(/\//g, '_')}`).get()).data(), m = ix?.matricula, c = m ? (await C.clientes().doc(m).get()).data() : null;
    if (c && c.situacaoAcesso !== 'EXCLUIDO') out = { matricula: m, nome: c.nome || '', por: 'Empresa do NEXUM RH' };
  }
  const doc = soD(p.cnpj);
  if (!out && (doc.length === 14 || doc.length === 11)) {
    const l = (await C.clientes().where('doc', '==', doc).get()).docs.map((x) => ({ matricula: x.id, ...x.data() })).filter((c) => c.situacaoAcesso !== 'EXCLUIDO')
      .sort((a, b) => Number(b.origem === 'NEXUM_RH') - Number(a.origem === 'NEXUM_RH') || Number(b.situacaoAcesso === 'LIBERADO') - Number(a.situacaoAcesso === 'LIBERADO') || a.matricula.localeCompare(b.matricula));
    if (l.length) out = { matricula: l[0].matricula, nome: l[0].nome || '', por: 'CNPJ do pedido', outras: l.slice(1, 4).map((c) => ({ matricula: c.matricula, nome: c.nome || '', sistema: ORIGENS[c.origem]?.nome || '' })) };
  }
  if (cache) cache.set(k, out);
  return out;
}

const resumoPed = (p) => ({ pedidoId: p.id, numero: texto(p.numero, 40), empresa: texto(p.empresa, 160), cnpj: soD(p.cnpj), tid: p.tid || '', origem: p.origem || '', email: texto(p.email, 120), whatsapp: soD(p.whatsapp), responsavel: texto(p.responsavel, 120) });

/** Lê os pedidos e cria as pendências que faltam (uma por candidato e tipo). Não cobra nada. */
export async function sincronizarRst({ forcar = false } = {}) {
  const cfg = await rstCfg(); if (!cfg.ligado) return { desligado: true };
  const est = (await C.estado().get()).data() || {};
  if (!forcar && agora() - (est.rstSincEm || 0) < 60e3) return { pulado: true };
  await C.estado().set({ rstSincEm: agora() }, { merge: true });
  const sol = await solCfg(), preco = (t) => r2((sol.servicos.find((s) => s.id === TIPOS[t].servico) || {}).preco);
  const peds = (await PEDS().get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const todos = (await R().get()).docs.map((d) => ({ id: d.id, ...d.data() })), porPed = new Map();
  for (const x of todos) { if (!porPed.has(x.pedidoId)) porPed.set(x.pedidoId, []); porPed.get(x.pedidoId).push(x); }
  const cache = new Map(); let novos = 0, ligados = 0, avisos = 0, destravados = 0;
  for (const p of peds) {
    const ex = porPed.get(p.id) || [], cands = Array.isArray(p.candidatos) ? p.candidatos : [];
    const garantir = async (c, tipo, em, chaves) => {
      const ja = ex.find((x) => x.tipo === tipo && (x.candIds || []).includes(c.id)) || ex.find((x) => x.tipo === tipo && (x.chaves || []).some((k) => chaves.includes(k)));
      if (ja) {
        if (!(ja.candIds || []).includes(c.id)) { const candIds = [...(ja.candIds || []), c.id], chs = [...new Set([...(ja.chaves || []), ...chaves])]; await R().doc(ja.id).set({ candIds, chaves: chs, repetido: (ja.repetido || 0) + 1, atualizadoEm: agora() }, { merge: true }); Object.assign(ja, { candIds, chaves: chs }); ligados++; }
        return;
      }
      const ref = R().doc(`rst_${idSeg(p.id)}_${idSeg(c.id)}_${tipo}`), cli = await clienteDoPedido(p, cache);
      const item = { ...resumoPed(p), tipo, servico: TIPOS[tipo].servico, candIds: [c.id], chaves, candidato: { nome: texto(c.nome, 120), vaga: texto(c.vaga, 160), por: texto(c.porNome, 80), decididoPor: texto(c.decididoPor, 80) },
        origemEm: em, precoNaCriacao: preco(tipo), situacao: 'PENDENTE', matriculaSugerida: cli?.matricula || '', clienteSugeridoPor: cli?.por || '', criadoEm: agora(), atualizadoEm: agora(), historico: [{ em: agora(), por: 'Sistema', acao: tipo === 'candidato' ? 'Candidato apresentado: cobrança esperando aprovação' : 'Candidato contratado: cobrança esperando aprovação' }] };
      const criou = await db.runTransaction(async (t) => { if ((await t.get(ref)).exists) return false; t.set(ref, item); return true; });
      if (criou) { ex.push({ id: ref.id, ...item }); novos++; }
    };
    for (const c of cands) {
      if (!c || !c.id) continue;
      const chaves = await chavesDe(p.id, c), emAp = String(c.em || '');
      if (diaDe(emAp) && diaDe(emAp) >= cfg.desde) await garantir(c, 'candidato', emAp, chaves);
      if (c.status === 'contratado') { const emCt = String(c.contratadoEm || c.decididoEm || new Date().toISOString()); if (diaDe(emCt) >= cfg.desde) await garantir(c, 'contratado', emCt, chaves); }
    }
    // avisos para o Solution: a pessoa saiu do pedido, a contratação foi desfeita ou o pedido foi cancelado (a pendência fica, o Solution decide)
    for (const x of ex) {
      if (x.situacao === 'PROCESSANDO' && !x.fatura && agora() - (x.travaEm || 0) > 10 * 60e3) { await R().doc(x.id).set({ situacao: 'PENDENTE', trava: null, travaEm: null }, { merge: true }); x.situacao = 'PENDENTE'; destravados++; }
      if (x.situacao !== 'PENDENTE') continue;
      const c = cands.find((y) => (x.candIds || []).includes(y.id));
      const aviso = !c ? 'O candidato foi tirado do pedido depois de apresentado.' : x.tipo === 'contratado' && c.status !== 'contratado' ? `A empresa mudou a situação para ${c.status === 'recusado' ? 'Não aprovado' : 'Apresentado'} depois de marcar como contratado.` : p.status === 'cancelado' ? 'O pedido foi cancelado depois que o candidato foi apresentado.' : '';
      if (aviso !== (x.aviso || '')) { await R().doc(x.id).set({ aviso, atualizadoEm: agora() }, { merge: true }); x.aviso = aviso; if (aviso) avisos++; }
    }
    await gravarResumoNoPedido(p, ex).catch(() => null);
  }
  if (novos) await notificarDono('RST', 'Seleção terceirizada: cobrança para aprovar', `${novos} cobrança(s) nova(s) da seleção terceirizada esperando aprovação no Solution.`, {}).catch(() => null);
  return { pedidos: peds.length, novos, ligados, avisos, destravados };
}

/** payCobranca no pedido: { idCandidato: { candidato: situação, contratado: situação, fatura } }. Só o servidor grava. */
async function gravarResumoNoPedido(p, itens) {
  const out = {};
  for (const x of itens) for (const cid of x.candIds || []) { const o = (out[cid] = out[cid] || {}); o[x.tipo] = x.situacao; if (x.fatura) o['fatura_' + x.tipo] = x.fatura; }
  if (JSON.stringify(out) === JSON.stringify(p.payCobranca || {})) return;
  await PEDS().doc(p.id).set({ payCobranca: out }, { merge: true });
  p.payCobranca = out;
}
async function atualizarPedido(pedidoId) {
  const p = (await PEDS().doc(pedidoId).get()).data(); if (!p) return;
  const itens = (await R().where('pedidoId', '==', pedidoId).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  await gravarResumoNoPedido({ id: pedidoId, ...p }, itens);
}

const pub = (x) => ({ id: x.id, tipo: x.tipo, tipoNome: TIPOS[x.tipo]?.nome || x.tipo, situacao: x.situacao, situacaoNome: SITUACOES[x.situacao] || x.situacao, candidato: x.candidato || {}, origemEm: x.origemEm || '', repetido: x.repetido || 0, aviso: x.aviso || '',
  precoNaCriacao: x.precoNaCriacao ?? null, fatura: x.fatura || '', valor: x.valor ?? null, matricula: x.matricula || '', motivo: x.motivo || '', decididoPor: x.decididoPor || '', decididoEm: x.decididoEm || null, criadoEm: x.criadoEm || null, historico: (x.historico || []).slice(-8) });

async function rstFila(d, req, eu) {
  exige(eu);
  const sinc = await sincronizarRst({ forcar: !!d.atualizar }).catch((e) => ({ erro: e.message }));
  const cfg = await rstCfg(), sol = await solCfg(), preco = (t) => { const s = sol.servicos.find((x) => x.id === TIPOS[t].servico) || {}; return { preco: r2(s.preco), ativo: s.ativo !== false && r2(s.preco) > 0, nome: s.nome || TIPOS[t].nome }; };
  const itens = (await R().get()).docs.map((x) => ({ id: x.id, ...x.data() }));
  const peds = new Map(), cache = new Map();
  for (const x of itens) {
    if (!peds.has(x.pedidoId)) peds.set(x.pedidoId, { pedidoId: x.pedidoId, numero: x.numero, empresa: x.empresa, cnpj: x.cnpj, tid: x.tid, origem: x.origem, email: x.email, whatsapp: x.whatsapp, responsavel: x.responsavel, itens: [] });
    peds.get(x.pedidoId).itens.push(pub(x));
  }
  const lista = [];
  for (const g of peds.values()) {
    g.itens.sort((a, b) => String(a.origemEm).localeCompare(String(b.origemEm)) || a.tipo.localeCompare(b.tipo));
    g.cliente = await clienteDoPedido(g, cache);
    g.pendentes = g.itens.filter((x) => x.situacao === 'PENDENTE').length;
    g.valorPendente = r2(g.itens.filter((x) => x.situacao === 'PENDENTE').reduce((s, x) => s + preco(x.tipo).preco, 0));
    g.ultimo = Math.max(...g.itens.map((x) => x.criadoEm || 0));
    if (d.situacao === 'pendentes' && !g.pendentes) continue;
    lista.push(g);
  }
  lista.sort((a, b) => Number(b.pendentes > 0) - Number(a.pendentes > 0) || b.ultimo - a.ultimo);
  const mes = hoje().slice(0, 7), pend = itens.filter((x) => x.situacao === 'PENDENTE');
  return { versao: RST_VERSAO, config: cfg, precos: { candidato: preco('candidato'), contratado: preco('contratado') }, sincronizacao: sinc, podeVoltar: eu.papel === 'DONO',
    resumo: { pendentes: pend.length, valorPendente: r2(pend.reduce((s, x) => s + preco(x.tipo).preco, 0)), cobradosMes: itens.filter((x) => x.situacao === 'COBRADO' && new Date((x.decididoEm || 0) - 3 * 3600e3).toISOString().slice(0, 7) === mes).length,
      valorCobradoMes: r2(itens.filter((x) => x.situacao === 'COBRADO' && new Date((x.decididoEm || 0) - 3 * 3600e3).toISOString().slice(0, 7) === mes).reduce((s, x) => s + (x.valor || 0), 0)), semCobranca: itens.filter((x) => x.situacao === 'RECUSADO').length },
    pedidos: lista.slice(0, 300) };
}

async function itensDe(ids) {
  const l = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 100); if (!l.length) throw erro('Escolha pelo menos uma cobrança.');
  const out = []; for (const id of l) { const x = (await R().doc(id).get()).data(); if (!x) throw erro('Cobrança não encontrada. Atualize a lista.', 404); out.push({ id, ...x }); }
  return out;
}

async function rstAprovar(d, req, eu) {
  exige(eu);
  const its = await itensDe(d.ids), pedidoId = its[0].pedidoId;
  if (its.some((x) => x.pedidoId !== pedidoId)) throw erro('Aprove as cobranças de um pedido de cada vez.');
  if (its.some((x) => x.situacao !== 'PENDENTE')) throw erro('Alguma dessas cobranças já foi decidida por outra pessoa. Atualize a lista.', 409);
  const sugerido = await clienteDoPedido(its[0]), m = normMatricula(d.matricula || sugerido?.matricula || '');
  if (!m) throw erro('Este cliente ainda não tem cadastro no NEXUM PAY. Cadastre a empresa em Clientes (Avulso) e informe a matrícula.', 400, 'semCliente');
  const c = (await C.clientes().doc(m).get()).data(); if (!c || c.situacaoAcesso === 'EXCLUIDO') throw erro('Matrícula não encontrada no NEXUM PAY.', 404, 'semCliente');
  const sol = await solCfg(), linhas = [];
  for (const t of ['candidato', 'contratado']) {
    const q = its.filter((x) => x.tipo === t); if (!q.length) continue;
    const s = sol.servicos.find((x) => x.id === TIPOS[t].servico);
    if (!s || s.ativo === false) throw erro(`O serviço "${TIPOS[t].nome}" está desativado no catálogo de serviços extras.`);
    if (!(Number(s.preco) > 0)) throw erro(`Defina o preço de "${s.nome}" no catálogo de serviços extras antes de cobrar.`);
    linhas.push({ tipo: t, nome: s.nome, quantidade: q.length, preco: r2(s.preco), valor: r2(s.preco * q.length), pessoas: q.map((x) => x.candidato?.nome || '') });
  }
  const total = r2(linhas.reduce((s, l) => s + l.valor, 0)), cfg = await rstCfg();
  const venc = /^\d{4}-\d{2}-\d{2}$/.test(d.vencimento || '') ? d.vencimento : addDias(hoje(), cfg.venceDias); if (venc < hoje()) throw erro('O vencimento não pode ser antes de hoje.');
  const numero = its[0].numero || '', obs = texto(d.obs, 80);
  const descricao = texto(`Seleção terceirizada${numero ? ' ' + numero : ''}: ${linhas.map((l) => `${l.quantidade} ${l.tipo === 'candidato' ? (l.quantidade === 1 ? 'candidato apresentado' : 'candidatos apresentados') : (l.quantidade === 1 ? 'contratado' : 'contratados')} x ${brl(l.preco)}`).join(' e ')}${obs ? ' · ' + obs : ''}`, 160);
  if (d.conferir) return { conferir: true, matricula: m, cliente: c.nome || '', sistema: ORIGENS[c.origem]?.nome || 'Avulso', email: c.email || '', linhas, total, vencimento: venc, descricao };
  // trava: duas pessoas aprovando ao mesmo tempo não geram duas faturas
  const trava = (await sha256(agora() + eu.email + Math.random())).slice(0, 16);
  await db.runTransaction(async (t) => {
    const snaps = []; for (const x of its) snaps.push(await t.get(R().doc(x.id)));
    if (snaps.some((s) => s.data()?.situacao !== 'PENDENTE')) throw erro('Alguma dessas cobranças já foi decidida por outra pessoa. Atualize a lista.', 409);
    for (const x of its) t.set(R().doc(x.id), { situacao: 'PROCESSANDO', trava, travaEm: agora() }, { merge: true });
  });
  let f;
  try { f = await criarFatura({ matricula: m, valor: total, vencimento: venc, descricao, tipo: 'AVULSA', por: eu.nome, boleto: d.boleto !== false }); }
  catch (e) { for (const x of its) await R().doc(x.id).set({ situacao: 'PENDENTE', trava: null, travaEm: null }, { merge: true }); throw e; }
  const servico = { id: 'rs_terceirizado', nome: 'Recrutamento terceirizado', unidade: 'candidato', quantidade: its.length, preco: r2(total / its.length), obs, pedido: numero, pedidoId,
    descricaoServico: 'Seleção terceirizada feita pela NEXUM: ' + linhas.map((l) => `${l.quantidade} x ${l.nome} (${brl(l.preco)})`).join('; '), itens: its.map((x) => ({ tipo: x.tipo, nome: x.candidato?.nome || '', vaga: x.candidato?.vaga || '' })) };
  await C.faturas().doc(f.id).set({ servico, rst: its.map((x) => x.id) }, { merge: true });
  const valorDe = (t) => linhas.find((l) => l.tipo === t)?.preco || 0;
  for (const x of its) await R().doc(x.id).set({ situacao: 'COBRADO', trava: null, fatura: f.id, valor: valorDe(x.tipo), matricula: m, decididoPor: eu.nome, decididoEm: agora(), atualizadoEm: agora(),
    historico: [...(x.historico || []), { em: agora(), por: eu.nome, acao: `Aprovada e cobrada na fatura ${f.id} (${brl(valorDe(x.tipo))})` }] }, { merge: true });
  await atualizarPedido(pedidoId).catch(() => null);
  await registrar('Seleção terceirizada cobrada', `${m} · ${descricao} · ${brl(total)}`, eu.nome, f.id);
  await acaoSolution({ tipos: ['servico'], eu, matricula: m, nome: c.nome || '', fatura: f.id, valor: total, rota: 'rstAprovar', resumo: `${descricao}: ${brl(total)}, vence em ${dataBr(venc)}` }).catch(() => null);
  // envio ao cliente: e-mail pelo servidor; WhatsApp com o texto pronto para quem aprovou enviar
  const link = f.asaas?.invoiceUrl || `${APP_URL()}/?f=${encodeURIComponent(f.id)}`, nomeC = primeiro(c.responsavel) || c.nome || '';
  const corpo = `Olá, ${nomeC}! Segue a cobrança da seleção terceirizada feita pela NEXUM${numero ? ` (pedido ${numero})` : ''}:\n${linhas.map((l) => `${l.quantidade} x ${l.nome}: ${brl(l.valor)}${l.pessoas.filter(Boolean).length ? ` (${l.pessoas.filter(Boolean).join(', ')})` : ''}`).join('\n')}\nTotal ${brl(total)}, vence em ${dataBr(venc)}. Você paga pelo Nexum Pay com PIX, boleto ou cartão.`;
  const envio = { email: { ok: false, motivo: '' } };
  if (d.enviarEmail !== false) {
    if (!emailOk(c.email)) envio.email.motivo = 'O cliente não tem e-mail cadastrado.';
    else if (!emailLigado()) envio.email.motivo = 'O envio de e-mail (Brevo) não está ligado no servidor.';
    else {
      const r = await enviarEmail(c.email, `Cobrança da seleção terceirizada · NEXUM${numero ? ' · ' + numero : ''}`, htmlEmail({ titulo: 'Cobrança da seleção terceirizada', destaque: [['Valor', brl(total)], ['Vencimento', dataBr(venc)], ['Matrícula', m]], corpo, link, botao: 'Pagar agora' })).catch((e) => ({ ok: false, motivo: e.message }));
      envio.email = { ok: !!r.ok, motivo: r.motivo || '' };
      await registrarDisparo({ matricula: m, fatura: f.id, tipo: 'servico_rst', canal: 'email', ok: !!r.ok, motivo: r.motivo || '', por: eu.nome });
    }
  }
  await C.faturas().doc(f.id).set({ rstEnvio: { email: envio.email.ok, em: agora(), por: eu.nome } }, { merge: true });
  return { ok: true, fatura: f.id, valor: total, vencimento: venc, descricao, matricula: m, cliente: c.nome || '', link, boleto: !!f.asaas?.id, erroBoleto: f.asaas ? '' : (await C.faturas().doc(f.id).get()).data()?.erroBoleto || '',
    envio, whatsapp: { numero: telWa(c.telefone), texto: `${corpo}\n${link}` } };
}

async function rstRecusar(d, req, eu) {
  exige(eu);
  const its = await itensDe(d.ids), motivo = texto(d.motivo, 200);
  if (motivo.length < 5) throw erro('Escreva o motivo de não cobrar (ex.: cortesia combinada, candidato desistiu no primeiro dia).');
  if (its.some((x) => x.situacao !== 'PENDENTE')) throw erro('Alguma dessas cobranças já foi decidida por outra pessoa. Atualize a lista.', 409);
  for (const x of its) await R().doc(x.id).set({ situacao: 'RECUSADO', motivo, decididoPor: eu.nome, decididoEm: agora(), atualizadoEm: agora(), historico: [...(x.historico || []), { em: agora(), por: eu.nome, acao: 'Sem cobrança: ' + motivo }] }, { merge: true });
  for (const pid of new Set(its.map((x) => x.pedidoId))) await atualizarPedido(pid).catch(() => null);
  await registrar('Seleção terceirizada sem cobrança', `${its.length} item(ns) · ${its[0].empresa || ''} · ${motivo}`, eu.nome, its[0].pedidoId);
  await acaoSolution({ tipos: ['servico'], eu, matricula: its[0].matriculaSugerida || '', nome: its[0].empresa || '', rota: 'rstRecusar', resumo: `Seleção terceirizada ${its[0].numero || ''}: ${its.length} item(ns) sem cobrança (${motivo})` }).catch(() => null);
  return { ok: true, quantidade: its.length };
}

async function rstVoltar(d, req, eu) {
  exigeDona(eu);
  const its = await itensDe(d.ids);
  if (its.some((x) => x.situacao !== 'RECUSADO')) throw erro('Só volta para pendente o que foi marcado como sem cobrança.');
  for (const x of its) await R().doc(x.id).set({ situacao: 'PENDENTE', motivo: '', atualizadoEm: agora(), historico: [...(x.historico || []), { em: agora(), por: eu.nome, acao: 'Voltou para esperar aprovação' }] }, { merge: true });
  for (const pid of new Set(its.map((x) => x.pedidoId))) await atualizarPedido(pid).catch(() => null);
  return { ok: true };
}

async function rstConfig(d, req, eu) {
  exigeDona(eu);
  const atual = (await C.config().get()).data() || {}, novo = { ...(await rstCfg()) };
  if (typeof d.ligado === 'boolean') novo.ligado = d.ligado;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d.desde || '')) novo.desde = d.desde;
  if (d.venceDias !== undefined) novo.venceDias = Math.min(30, Math.max(1, Math.round(Number(d.venceDias) || RST_PADRAO.venceDias)));
  await C.config().set({ ...atual, rst: novo }); limparCacheConfig();
  await registrar('Cobrança da seleção terceirizada alterada', `${novo.ligado ? 'ligada' : 'desligada'} · desde ${dataBr(novo.desde)} · vence em ${novo.venceDias} dia(s)`, eu.nome);
  return { ok: true, config: novo };
}

export const ROTAS_DONO_RST = { rstFila, rstAprovar, rstRecusar, rstVoltar, rstConfig };
/** Liga as rotas no Portal do Dono e libera para a equipe do CRM NEXUM (só Financeiro e Coordenador passam no exige). */
export function ligarRst(ROTAS_DONO, ROTAS_EQUIPE_CRM) {
  Object.assign(ROTAS_DONO, ROTAS_DONO_RST);
  for (const r of ['rstFila', 'rstAprovar', 'rstRecusar']) if (Array.isArray(ROTAS_EQUIPE_CRM) && !ROTAS_EQUIPE_CRM.includes(r)) ROTAS_EQUIPE_CRM.push(r);
}
