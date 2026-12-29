// Vendas para efetivar no SOLUTION (29/12/2026, pedido da Wevellen): "todas as vendas, do site, dentro do NEXUM PAY tem que ser
// vinculadas ao SOLUTION para efetuar a venda e gerar a meta para os funcionários, no NEXUM RH, NexumCell e DATACON" e
// "as fidelidade e up só se faz pelo SOLUTION para eles ganhar a meta".
//   - Cada venda que nasce fora do SOLUTION vira uma venda na fila (coleção pay_vendas, só do servidor):
//       site      contratação pelo site de vendas (coleção contratacoes do NEXUM RH)
//       fidelidade Plano Fidelidade assinado pelo cliente no app do PAY: o desconto só entra quando o SOLUTION efetiva
//       upgrade   mudança para um plano mais caro aprovada no pedido do cliente (pay_pedidos): já nasce efetivada por quem aprovou
//       sistema   cliente novo da NexumCell ou do DATACON que chegou ao PAY pela sincronização
//   - Responsável: quem atendeu o cliente no CRM NEXUM (conversa do WhatsApp com o tid ou o telefone, lead do site pelo e-mail ou
//     telefone). Sem ninguém: pay_config/geral.vendasSolution.semAtendente = 'fila' (quem efetivar leva), 'rodizio' (a próxima
//     pessoa da vez) ou 'ninguem' (efetiva sem meta).
//   - Efetivar grava um lançamento em nexLancamentos no nome do responsável (produto do NEX dono > Produtos do sistema e do tipo
//     venda/upgrade/fidelidade), pendente da validação da proprietária no fechamento, como os outros lançamentos.
//   Rotas (Portal do Dono e equipe do CRM NEXUM: suporte, comercial, financeiro e coordenador): vendasFila, vendaVer, vendaAcao
//   {acao: assumir|efetivar|recusar|passar|nota|relancar}, vendasConfig (só a proprietária).
//   Ligado no index.js por ligarVendas(ROTAS_CLIENTE, ROTAS_DONO, ROTAS_EQUIPE_CRM) e na rotina por coletarVendas().
import { db, C, erro, config, limparCacheConfig, agora, texto, soD, env, brl, dataBr, registrar, notificarDono, proximoNumero, ORIGENS, APP_URL } from './base.js';
import { aplicarAdesao, fidAtiva } from './fidelidade.js';
import { enviarEmail, htmlEmail } from './mensagens.js';

export const VENDAS_VERSAO = 'VS-29-dez';
const V = () => db.collection('pay_vendas');
const EST = () => db.collection('pay_vendas_estado');
export const TIPOS_VENDA = { venda: 'Venda do sistema', upgrade: 'Upgrade de plano', fidelidade: 'Plano Fidelidade' };
export const CANAIS = { site: 'Site de vendas', app: 'App do NEXUM PAY', pedido: 'Pedido no NEXUM PAY', sistema: 'Cadastro no sistema', proposta: 'Proposta aceita' };
export const STATUS_VENDA = { AGUARDANDO: 'Para efetivar', EFETIVADA: 'Efetivada', RECUSADA: 'Não efetivada' };
const SIS_NEX = { NEXUM_RH: 'nexumrh', NEXUMCELL: 'nexumcell', DATACON: 'datacon' };
// padrão: o que ela decidir na pergunta de 29/12 fica aqui; a proprietária troca no Portal do Dono (vendasConfig)
export const VENDAS_PADRAO = { ligado: true, fidelidadePeloSolution: true, semAtendente: 'fila', desde: '2026-12-29', papeisRodizio: ['comercial', 'suporte'] };
const PAPEIS = ['DONO', 'EQUIPE', 'FINANCEIRO', 'CRM_SUPORTE', 'CRM_COMERCIAL', 'CRM_FINANCEIRO', 'CRM_COORDENADOR'];
const CHEFE = ['DONO', 'CRM_COORDENADOR'];
const lo = (s) => String(s || '').trim().toLowerCase();
const mesBR = (ms = Date.now()) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 7);
const idDe = (ref) => String(ref).replace(/[^\w-]/g, '_').slice(0, 140);

export async function cfgVendas() {
  const c = (await config()).vendasSolution || {};
  return { ...VENDAS_PADRAO, ...c, ligado: c.ligado !== false, fidelidadePeloSolution: c.fidelidadePeloSolution !== false,
    semAtendente: ['fila', 'rodizio', 'ninguem'].includes(c.semAtendente) ? c.semAtendente : VENDAS_PADRAO.semAtendente,
    desde: /^\d{4}-\d{2}-\d{2}$/.test(String(c.desde || '')) ? c.desde : VENDAS_PADRAO.desde,
    papeisRodizio: Array.isArray(c.papeisRodizio) && c.papeisRodizio.length ? c.papeisRodizio : VENDAS_PADRAO.papeisRodizio };
}

// ---------------------------------------------------------------- equipe e quem atendeu
let EQ = null;
async function equipe() {
  if (EQ && Date.now() - EQ.em < 60e3) return EQ.m;
  const d = (await db.collection('plataforma').doc('equipe').get()).data() || {}, m = {};
  for (const [e, x] of Object.entries(d.membros || {})) if (x && x.ativo !== false) m[lo(e)] = { email: lo(e), nome: texto(x.nome || e.split('@')[0], 80), papel: String(x.papel || '') };
  EQ = { em: Date.now(), m }; return m;
}
const donos = () => env('DONO_EMAIL').split(',').map(lo).filter(Boolean);
const ehDonoEmail = (e) => donos().includes(lo(e));
const telVariantes = (t) => { const d = soD(t); if (d.length < 10) return []; const s = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d; return [...new Set([s, '55' + s])]; };

/** Quem da equipe atendeu este cliente no CRM NEXUM (a conversa ou o lead mais recente com atendente). */
export async function quemAtendeu({ tid = '', telefone = '', email = '' } = {}) {
  const eq = await equipe(), achados = [];
  const olha = (o, de) => { const e = lo(o?.atendenteEmail); if (e && eq[e] && !ehDonoEmail(e)) achados.push({ ...eq[e], em: String(o.atribuidoEm || o.atualizadoEm || o.em || o.criadoEm || ''), de }); };
  const consulta = async (col, campo, valor, de) => { if (!valor) return; try { (await db.collection(col).where(campo, '==', valor).limit(20).get()).docs.forEach((d) => olha(d.data(), de)); } catch { /* sem índice ou coleção: segue */ } };
  await consulta('wa_conversas', 'tid', tid, 'conversa');
  for (const v of telVariantes(telefone)) { await consulta('wa_conversas', 'numero', v, 'conversa'); await consulta('leads', 'whatsapp', v, 'lead'); }
  await consulta('leads', 'email', lo(email), 'lead');
  if (!achados.length) return null;
  achados.sort((a, b) => b.em.localeCompare(a.em));
  const x = achados[0]; return { email: x.email, nome: x.nome, como: 'atendeu', de: x.de };
}

/** Quem mandou a oferta pelo CRM (tenants/{tid}/ofertasNexum, gravada pelo crm-ofertas-23dez.js): decisão dela de 29/12, a meta fica com quem mandou. */
export async function quemOfertou(tid, tipo, plano = '') {
  if (!tid) return null;
  try {
    const eq = await equipe(), l = (await db.collection('tenants').doc(String(tid)).collection('ofertasNexum').where('tipo', '==', tipo).get()).docs.map((d) => d.data())
      .filter((o) => o.status === 'enviada' && (!plano || !o.plano || o.plano === plano) && eq[lo(o.porEmail)] && !ehDonoEmail(o.porEmail)).sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')));
    const o = l[0]; return o ? { email: lo(o.porEmail), nome: eq[lo(o.porEmail)].nome, como: 'oferta' } : null;
  } catch { return null; }
}

async function proximoDoRodizio(cfg) {
  const eq = await equipe(), lista = Object.values(eq).filter((m) => cfg.papeisRodizio.includes(m.papel) && !ehDonoEmail(m.email)).sort((a, b) => a.email.localeCompare(b.email));
  if (!lista.length) return null;
  const ref = EST().doc('rodizio'), ult = lo((await ref.get()).data()?.ultimo), i = lista.findIndex((m) => m.email === ult), m = lista[(i + 1) % lista.length];
  await ref.set({ ultimo: m.email, em: agora() }, { merge: true });
  return { email: m.email, nome: m.nome, como: 'rodizio' };
}

// ---------------------------------------------------------------- criar a venda
/** Cria a venda na fila (uma por ref; repetir não duplica). Outros módulos chamam: novaVenda({...}). */
export async function novaVenda(v, { efetivadaPor = null } = {}) {
  const cfg = await cfgVendas(); if (!cfg.ligado) return null;
  if (!v.ref || !TIPOS_VENDA[v.tipo] || !ORIGENS[v.origem]) throw erro('Venda inválida.');
  const ref = V().doc(idDe(v.ref)), ja = (await ref.get()).data(); if (ja) return { id: ref.id, ...ja, repetida: true };
  let resp = v.responsavel || null;
  if (!resp) resp = await quemAtendeu({ tid: v.cliente?.tid, telefone: v.cliente?.telefone, email: v.cliente?.email }).catch(() => null);
  if (!resp && !efetivadaPor && cfg.semAtendente === 'rodizio') resp = await proximoDoRodizio(cfg).catch(() => null);
  const numero = await proximoNumero('venda', 'VD'), em = agora();
  const d = { numero, ref: texto(v.ref, 140), origem: v.origem, sistema: ORIGENS[v.origem].nome, tipo: v.tipo, canal: CANAIS[v.canal] ? v.canal : 'app',
    titulo: texto(v.titulo || TIPOS_VENDA[v.tipo], 120), resumo: texto(v.resumo, 300), valor: Math.round((Number(v.valor) || 0) * 100) / 100, plano: texto(v.plano, 60),
    cliente: { nome: texto(v.cliente?.nome, 120), doc: soD(v.cliente?.doc).slice(0, 14), email: lo(v.cliente?.email).slice(0, 120), telefone: soD(v.cliente?.telefone).slice(0, 13), matricula: texto(v.cliente?.matricula, 20), tid: texto(v.cliente?.tid, 60) },
    extra: v.extra && typeof v.extra === 'object' ? v.extra : {}, status: 'AGUARDANDO', responsavel: resp ? { email: resp.email, nome: resp.nome, como: resp.como || 'atendeu' } : null,
    semAtendente: resp ? '' : cfg.semAtendente, criadoEm: em, hist: [{ em, por: 'Sistema', t: `Venda registrada (${CANAIS[v.canal] || 'NEXUM PAY'})${resp ? `; responsável ${resp.nome} (${resp.como === 'rodizio' ? 'rodízio' : resp.como === 'oferta' ? 'mandou a oferta' : 'atendeu o cliente'})` : ''}` }] };
  await ref.set(d);
  if (efetivadaPor) return efetivar(ref.id, efetivadaPor, { semAplicar: true, resp: resp || null });
  await notificarDono('VENDA', 'Venda para efetivar no SOLUTION', `${d.cliente.nome || 'Cliente'} · ${d.titulo} (${d.sistema})${resp ? ' · com ' + resp.nome : ''}`, { venda: ref.id }).catch(() => null);
  return { id: ref.id, ...d };
}

// ---------------------------------------------------------------- NEX: lançamento no nome do responsável
async function uidDe(email) { try { const s = await db.collection('users').where('email', '==', lo(email)).limit(1).get(); return s.docs[0]?.id || ''; } catch { return ''; } }
export async function lancarNex(venda, pessoa) {
  if (!pessoa?.email || ehDonoEmail(pessoa.email)) return { pulou: 'Venda da proprietária: não entra na meta da equipe.' };
  const sis = SIS_NEX[venda.origem];
  const prods = (await db.collection('nexProdutos').get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.ativo !== false && p.sistema === sis);
  const p = prods.find((x) => x.tipo === venda.tipo) || (venda.tipo === 'venda' ? null : null);
  if (!p) return { erro: `Falta a proprietária cadastrar no NEX dono > Produtos um produto do ${ORIGENS[venda.origem].nome} do tipo "${TIPOS_VENDA[venda.tipo] === 'Venda do sistema' ? 'Venda do produto' : TIPOS_VENDA[venda.tipo]}".` };
  const c = venda.cliente || {}, cli = c.nome && c.nome.length >= 3 ? c.nome : ('Cliente ' + (c.nome || c.matricula || '')).trim();
  const o = { email: lo(pessoa.email), uid: await uidDe(pessoa.email), nome: texto(pessoa.nome, 120), mes: mesBR(), produtoId: p.id, produtoNome: texto(p.nome, 60), sistema: sis, tipo: p.tipo, valor: Number(p.valor) || 0,
    cliente: texto(cli, 120), doc: texto(c.doc, 20), contato: texto(c.telefone || c.email, 80), prova: `Venda ${venda.numero} efetivada no SOLUTION`, obs: texto(`${venda.titulo}${venda.resumo ? ' · ' + venda.resumo : ''}`, 500),
    status: 'pendente', criadoEm: new Date().toISOString(), origem: 'solution', vendaId: venda.id || '' };
  const r = await db.collection('nexLancamentos').add(o);
  return { id: r.id, produto: p.nome, valor: Number(p.valor) || 0, mes: o.mes, para: o.nome };
}

// ---------------------------------------------------------------- efetivar (aplica o que a venda pede e lança a meta)
const APLICAR = {}; // tipo/canal -> async (venda, eu) => texto do resultado (registrado por outros módulos: fidelidade)
export function aoEfetivar(chave, fn) { APLICAR[chave] = fn; }
const RECUSAR = {};
export function aoRecusar(chave, fn) { RECUSAR[chave] = fn; }

async function efetivar(id, eu, { semAplicar = false, resp = null } = {}) {
  const ref = V().doc(id), v0 = (await ref.get()).data(); if (!v0) throw erro('Venda não encontrada.', 404);
  const v = { id, ...v0 };
  if (v.status !== 'AGUARDANDO') throw erro('Esta venda já foi ' + (v.status === 'EFETIVADA' ? 'efetivada.' : 'recusada.'));
  // trava contra duas pessoas efetivando ao mesmo tempo
  await ref.set({ status: 'EFETIVANDO', efetivandoEm: agora() }, { merge: true });
  let resultado = '';
  try {
    const fn = !semAplicar && (APLICAR[v.tipo + ':' + v.canal] || APLICAR[v.tipo]);
    if (fn) resultado = (await fn(v, eu)) || '';
  } catch (e) { await ref.set({ status: 'AGUARDANDO' }, { merge: true }); throw e; }
  // quem leva a meta: o responsável; sem responsável, quem efetivou (fila); "ninguém" não lança
  const cfg = await cfgVendas();
  let pessoa = resp || v.responsavel;
  if (!pessoa && cfg.semAtendente !== 'ninguem') pessoa = { email: lo(eu.email), nome: eu.nome, como: 'efetivou' };
  let nex = null;
  if (pessoa) { try { nex = await lancarNex(v, pessoa); } catch (e) { nex = { erro: texto(e.message, 200) }; } } else nex = { pulou: 'Venda sem atendente: pela regra, não entra na meta de ninguém.' };
  const em = agora(), t = `Venda efetivada por ${eu.nome}${resultado ? ': ' + resultado : ''}${nex?.id ? `. Lançada no NEX de ${nex.para} (${nex.produto})` : nex?.erro ? `. NEX: ${nex.erro}` : nex?.pulou ? `. ${nex.pulou}` : ''}`;
  await ref.set({ status: 'EFETIVADA', efetivadaEm: em, efetivadaPor: { email: lo(eu.email), nome: texto(eu.nome, 80), papel: String(eu.papel || '') }, resultado: texto(resultado, 300),
    ...(pessoa && !v.responsavel ? { responsavel: { email: pessoa.email, nome: pessoa.nome, como: pessoa.como || 'efetivou' } } : {}), nex, hist: [...(v.hist || []), { em, por: texto(eu.nome, 80), t: texto(t, 400) }] }, { merge: true });
  await registrar('Venda efetivada no SOLUTION', `${v.numero} · ${v.cliente?.nome || ''} · ${v.titulo}${nex?.id ? ' · NEX ' + nex.para : ''}`, eu.nome, v.cliente?.matricula || id).catch(() => null);
  return { id, ...(await ref.get()).data() };
}

// ---------------------------------------------------------------- coletar vendas que nasceram fora do SOLUTION
let ultimaColeta = 0;
export async function coletarVendas({ forcar = false } = {}) {
  const cfg = await cfgVendas(); if (!cfg.ligado) return { desligado: true };
  if (!forcar && Date.now() - ultimaColeta < 120e3) return { pulou: true };
  ultimaColeta = Date.now();
  const desdeMs = Date.parse(cfg.desde + 'T03:00:00Z'), r = { site: 0, sistema: 0 };
  // 1) site de vendas: contratacoes (o "Comprar agora")
  try {
    const l = (await db.collection('contratacoes').where('aceiteEm', '>=', new Date(desdeMs).toISOString()).get()).docs;
    for (const d of l) {
      const x = d.data(); if (x.vendaSolution || x.status === 'cancelado') continue;
      const so = x.plano === 'recrutamento', nomePl = { essencial: 'Ponto Essencial', profissional: 'Profissional', empresa: 'Empresarial', recrutamento: 'Recrutamento e Seleção' }[x.plano] || x.plano || '';
      const ve = await novaVenda({ ref: 'site:' + d.id, origem: 'NEXUM_RH', tipo: 'venda', canal: 'site', titulo: `Contratação pelo site: ${nomePl}${x.recrutamento && !so ? ' + Recrutamento' : ''}`,
        resumo: `Pedido ${x.numero || d.id} · ${x.meses === 1 ? 'mensal' : (x.meses || 1) + ' meses'} · ${x.forma === 'cartao' ? 'cartão' : 'link/PIX/boleto'}${x.cupom ? ' · cupom ' + x.cupom : ''}`,
        valor: Number(x.total) || 0, plano: x.plano || '', cliente: { nome: x.nome, doc: x.doc, email: x.email, telefone: x.whatsapp, tid: x.tenantId || '' }, extra: { contratacao: d.id, pedido: x.numero || '' } });
      if (ve && !ve.repetida) r.site++;
      if (ve) await db.collection('contratacoes').doc(d.id).set({ vendaSolution: ve.id }, { merge: true }).catch(() => null);
    }
  } catch (e) { r.siteErro = texto(e.message, 160); }
  // 2) cliente novo da NexumCell ou do DATACON que chegou ao PAY (cadastrado no próprio sistema)
  try {
    const l = (await C.clientes().where('criadoEm', '>=', desdeMs).get()).docs;
    for (const d of l) {
      const c = d.data(); if (!['NEXUMCELL', 'DATACON'].includes(c.origem) || c.vendaSolution) continue;
      const ve = await novaVenda({ ref: 'cli:' + d.id, origem: c.origem, tipo: 'venda', canal: 'sistema', titulo: `Cliente novo do ${ORIGENS[c.origem].nome}${c.plano ? ': ' + texto(c.plano, 40) : ''}`,
        resumo: `Matrícula ${d.id} no NEXUM PAY`, valor: Number(c.valorMensal) || 0, plano: c.plano || '', cliente: { nome: c.nome, doc: c.doc, email: c.email, telefone: c.telefone, matricula: d.id } });
      if (ve && !ve.repetida) r.sistema++;
      if (ve) await C.clientes().doc(d.id).set({ vendaSolution: ve.id }, { merge: true }).catch(() => null);
    }
  } catch (e) { r.sistemaErro = texto(e.message, 160); }
  return r;
}

// ---------------------------------------------------------------- rotas
const exigePapel = (eu) => { if (!PAPEIS.includes(String(eu?.papel || ''))) throw erro('As vendas para efetivar são do Comercial, do Suporte, do Financeiro, do Coordenador e da proprietária.', 403, 'semAcesso'); };
const ehChefe = (eu) => CHEFE.includes(String(eu?.papel || ''));
const publico = (v) => ({ id: v.id, numero: v.numero, origem: v.origem, sistema: v.sistema, tipo: v.tipo, tipoNome: TIPOS_VENDA[v.tipo], canal: v.canal, canalNome: CANAIS[v.canal] || '', titulo: v.titulo, resumo: v.resumo,
  valor: v.valor, plano: v.plano, cliente: v.cliente, status: v.status === 'EFETIVANDO' ? 'AGUARDANDO' : v.status, statusNome: STATUS_VENDA[v.status] || 'Para efetivar', responsavel: v.responsavel || null, semAtendente: v.semAtendente || '',
  criadoEm: v.criadoEm, efetivadaEm: v.efetivadaEm || null, efetivadaPor: v.efetivadaPor || null, nex: v.nex || null, resultado: v.resultado || '', motivo: v.motivo || '' });

export const ROTAS_DONO_VENDAS = {
  async vendasFila(d, req, eu) {
    exigePapel(eu);
    if (!d.semColeta) await coletarVendas({ forcar: d.atualizar === true }).catch(() => null);
    const cfg = await cfgVendas(), meu = lo(eu.email);
    const todas = (await V().get()).docs.map((x) => ({ id: x.id, ...x.data() }));
    const abertas = todas.filter((v) => ['AGUARDANDO', 'EFETIVANDO'].includes(v.status));
    const minhas = (v) => lo(v.responsavel?.email) === meu;
    const resumo = { abertas: abertas.length, minhas: abertas.filter(minhas).length, semResponsavel: abertas.filter((v) => !v.responsavel).length };
    if (d.resumo) return { resumo };
    let itens = d.filtro === 'feitas' ? todas.filter((v) => ['EFETIVADA', 'RECUSADA'].includes(v.status)) : d.filtro === 'minhas' ? abertas.filter(minhas) : abertas;
    if (!ehChefe(eu) && d.filtro === 'feitas') itens = itens.filter((v) => minhas(v) || lo(v.efetivadaPor?.email) === meu);
    if (d.tipo && TIPOS_VENDA[d.tipo]) itens = itens.filter((v) => v.tipo === d.tipo);
    if (d.origem && ORIGENS[d.origem]) itens = itens.filter((v) => v.origem === d.origem);
    itens.sort((a, b) => (b.efetivadaEm || b.criadoEm || 0) - (a.efetivadaEm || a.criadoEm || 0));
    return { resumo, itens: itens.slice(0, 200).map(publico), regra: cfg.semAtendente, eu: { email: meu, chefe: ehChefe(eu) } };
  },
  async vendaVer(d, req, eu) {
    exigePapel(eu);
    const s = await V().doc(String(d.id || '')).get(), v = s.data(); if (!v) throw erro('Venda não encontrada.', 404);
    const eq = ehChefe(eu) ? Object.values(await equipe()).filter((m) => !ehDonoEmail(m.email)).map((m) => ({ email: m.email, nome: m.nome, papel: m.papel })) : [];
    return { venda: publico({ id: s.id, ...v }), hist: v.hist || [], equipe: eq };
  },
  async vendaAcao(d, req, eu) {
    exigePapel(eu);
    const id = String(d.id || ''), ref = V().doc(id), v = (await ref.get()).data(); if (!v) throw erro('Venda não encontrada.', 404);
    const acao = String(d.acao || ''), meu = lo(eu.email), em = agora(), dono = lo(v.responsavel?.email);
    const hist = (t) => [...(v.hist || []), { em, por: texto(eu.nome, 80), t: texto(t, 400) }];
    if (acao === 'nota') { const t = texto(d.texto, 400); if (t.length < 2) throw erro('Escreva a nota.'); await ref.set({ hist: hist('Nota: ' + t) }, { merge: true }); return { ok: true }; }
    if (acao === 'relancar') {
      if (v.status !== 'EFETIVADA' || v.nex?.id) throw erro('Só dá para lançar de novo uma venda efetivada que ficou sem lançamento.');
      if (!ehChefe(eu) && dono !== meu) throw erro('Só o responsável, o Coordenador ou a proprietária lança de novo.', 403);
      const pessoa = v.responsavel; if (!pessoa) throw erro('Esta venda não tem responsável para a meta.');
      const nex = await lancarNex({ id, ...v }, pessoa).catch((e) => ({ erro: e.message }));
      await ref.set({ nex, hist: hist(nex.id ? `Lançada no NEX de ${nex.para} (${nex.produto})` : 'NEX: ' + (nex.erro || nex.pulou)) }, { merge: true });
      if (nex.erro) throw erro(nex.erro);
      return { ok: true, nex };
    }
    if (!['AGUARDANDO'].includes(v.status)) throw erro('Esta venda não está mais para efetivar.');
    if (acao === 'assumir') {
      if (v.responsavel) throw erro(`Esta venda já é de ${v.responsavel.nome}.`);
      await ref.set({ responsavel: { email: meu, nome: texto(eu.nome, 80), como: 'assumiu' }, hist: hist(`${eu.nome} assumiu a venda`) }, { merge: true }); return { ok: true };
    }
    if (acao === 'passar') {
      if (!ehChefe(eu)) throw erro('Só o Coordenador ou a proprietária passa a venda para outra pessoa.', 403);
      const para = lo(d.para), m = (await equipe())[para]; if (!m) throw erro('Escolha alguém da equipe.');
      await ref.set({ responsavel: { email: m.email, nome: m.nome, como: 'passou' }, hist: hist(`Venda passada para ${m.nome}${v.responsavel ? ` (era de ${v.responsavel.nome})` : ''}`) }, { merge: true }); return { ok: true };
    }
    if (acao === 'recusar') {
      if (v.responsavel && dono !== meu && !ehChefe(eu)) throw erro(`Esta venda é de ${v.responsavel.nome}.`, 403);
      const mot = texto(d.motivo, 300); if (mot.length < 5) throw erro('Escreva o motivo.');
      const fn = RECUSAR[v.tipo + ':' + v.canal] || RECUSAR[v.tipo]; let res = '';
      if (fn) res = (await fn({ id, ...v }, eu, mot)) || '';
      await ref.set({ status: 'RECUSADA', motivo: mot, recusadaEm: em, recusadaPor: { email: meu, nome: texto(eu.nome, 80) }, hist: hist(`Não efetivada: ${mot}${res ? '. ' + res : ''}`) }, { merge: true });
      await registrar('Venda não efetivada no SOLUTION', `${v.numero} · ${v.cliente?.nome || ''} · ${mot}`, eu.nome, v.cliente?.matricula || id).catch(() => null);
      return { ok: true };
    }
    if (acao === 'efetivar') {
      if (v.responsavel && dono !== meu && !ehChefe(eu)) throw erro(`Esta venda é de ${v.responsavel.nome}: só ela, o Coordenador ou a proprietária efetiva.`, 403);
      const cfg = await cfgVendas();
      if (!v.responsavel && cfg.semAtendente === 'rodizio' && !ehChefe(eu)) throw erro('Esta venda está esperando o rodízio. Peça ao Coordenador para passar para você.', 403);
      const r = await efetivar(id, eu);
      return { ok: true, venda: publico(r) };
    }
    throw erro('Ação inválida.');
  },
  async vendasConfig(d, req, eu) {
    if (String(eu?.papel || '') !== 'DONO') throw erro('Só a proprietária muda as regras das vendas.', 403, 'semAcesso');
    if (d.salvar && typeof d.salvar === 'object') {
      const atual = (await C.config().get()).data() || {}, x = d.salvar, novo = { ...(atual.vendasSolution || {}) };
      if ('ligado' in x) novo.ligado = x.ligado !== false;
      if ('fidelidadePeloSolution' in x) novo.fidelidadePeloSolution = x.fidelidadePeloSolution !== false;
      if (['fila', 'rodizio', 'ninguem'].includes(x.semAtendente)) novo.semAtendente = x.semAtendente;
      if (Array.isArray(x.papeisRodizio)) novo.papeisRodizio = x.papeisRodizio.filter((p) => ['comercial', 'suporte', 'financeiro', 'coordenador'].includes(p));
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(x.desde || ''))) novo.desde = x.desde;
      await C.config().set({ vendasSolution: novo }, { merge: true }); limparCacheConfig();
      await registrar('Regras das vendas do SOLUTION', JSON.stringify(novo), eu.nome).catch(() => null);
    }
    return await cfgVendas();
  },
};

// ---------------------------------------------------------------- upgrade aprovado no pedido do cliente (pay_pedidos)
async function depoisDoPedido(d, eu) {
  if (d?.acao !== 'aprovar' || !d.id) return;
  const p = (await db.collection('pay_pedidos').doc(String(d.id)).get()).data();
  if (!p || p.tipo !== 'plano' || p.status !== 'CONCLUIDO') return;
  const det = p.detalhes || {}, antes = Number(det.precoAtual ?? det.cheioAtual ?? 0), depois = Number(det.preco || d.valor || 0);
  const ordem = { essencial: 1, profissional: 2, empresa: 3 };
  const sobe = p.origem === 'NEXUM_RH' ? (ordem[det.plano] || 0) > (ordem[det.planoAtual] || 0) : depois > antes;
  if (!sobe) return; // mudar para um plano mais barato não é venda
  const c = (await C.clientes().doc(p.matricula).get()).data() || {};
  await novaVenda({ ref: 'ped:' + d.id, origem: p.origem, tipo: 'upgrade', canal: 'pedido', titulo: `Upgrade: ${det.planoAtualNome || det.planoAtual || ''} para ${det.planoNome || det.planoTexto || d.planoNome || ''}`.trim(),
    resumo: `Pedido ${p.numero || d.id} aprovado`, valor: depois || Number(c.valorMensal) || 0, plano: det.plano || d.planoNome || '',
    cliente: { nome: c.nome || p.clienteNome, doc: c.doc, email: c.email, telefone: c.telefone, matricula: p.matricula, tid: c.origem === 'NEXUM_RH' ? c.origemId : '' },
    responsavel: (p.origem === 'NEXUM_RH' && c.origemId ? await quemOfertou(c.origemId, 'upgrade', det.plano) : null) || { email: lo(eu.email), nome: eu.nome, como: 'aprovou' } }, { efetivadaPor: eu });
}

// ---------------------------------------------------------------- Plano Fidelidade assinado no app: espera o SOLUTION
async function fidPendente({ c, of, p, fid, k, html, txt, ass }) {
  const cfg = await cfgVendas(); if (!cfg.ligado || !cfg.fidelidadePeloSolution) return null;
  const pend = { tok: fid.tok, plano: fid.plano, planoNome: fid.planoNome, mensal: fid.mensal, cheio: fid.cheio, descontoMensal: fid.descontoMensal, meses: fid.meses, assinadaEm: fid.assinadaEm, tipo: fid.tipo, ...(fid.licencas ? { licencas: fid.licencas } : {}) };
  await db.collection('pay_fidelidade').doc(fid.tok).set({ ...fid, status: 'AGUARDANDO_SOLUTION', matricula: c.matricula, empresa: c.nome || '', doc: c.doc || '', email: c.email || '', html, texto: txt, assinatura: ass,
    fidJson: JSON.stringify(fid), kJson: JSON.stringify(k), ofJson: JSON.stringify(of), pJson: JSON.stringify(p) });
  await C.clientes().doc(c.matricula).set({ fidelidadePendente: pend }, { merge: true });
  const ofertou = c.origem === 'NEXUM_RH' ? await quemOfertou(c.origemId, 'fidelidade', fid.plano) : null;
  const ve = await novaVenda({ ref: 'fid:' + fid.tok, origem: c.origem, tipo: 'fidelidade', canal: 'app', ...(ofertou ? { responsavel: ofertou } : {}), titulo: `Plano Fidelidade: ${fid.planoNome || 'mensalidade com desconto'}`,
    resumo: `${brl(fid.cheio)} para ${brl(fid.mensal)} por ${fid.meses} meses · assinado por ${fid.nome}`, valor: fid.mensal, plano: fid.plano,
    cliente: { nome: c.nome, doc: c.doc, email: c.email, telefone: c.telefone, matricula: c.matricula, tid: c.origem === 'NEXUM_RH' ? c.origemId : '' }, extra: { tok: fid.tok } });
  await registrar('Plano Fidelidade assinado (esperando o SOLUTION)', `${c.nome} · ${fid.planoNome} · ${brl(fid.cheio)} → ${brl(fid.mensal)} · ${fid.meses} meses`, `Cliente (${fid.nome})`, c.matricula).catch(() => null);
  return { ok: true, pendente: pend, venda: ve?.numero || '' };
}
aoEfetivar('fidelidade', async (v, eu) => {
  const tok = String(v.extra?.tok || ''), ref = db.collection('pay_fidelidade').doc(tok), x = (await ref.get()).data();
  if (!x) throw erro('O contrato desta fidelidade não foi encontrado.', 404);
  if (x.status !== 'AGUARDANDO_SOLUTION') throw erro('Esta fidelidade já foi tratada.');
  const c = { matricula: x.matricula, ...((await C.clientes().doc(x.matricula).get()).data() || {}) };
  if (fidAtiva(c)) throw erro('Este cliente já está no Plano Fidelidade.');
  const fid = JSON.parse(x.fidJson), por = { nome: texto(eu.nome, 80), email: String(eu.email || '').toLowerCase() };
  const r = await aplicarAdesao({ c, of: JSON.parse(x.ofJson), p: JSON.parse(x.pJson), fid, k: JSON.parse(x.kJson), html: x.html, txt: x.texto, ass: x.assinatura, por });
  await ref.set({ status: 'ATIVA' }, { merge: true });
  await C.clientes().doc(x.matricula).set({ fidelidadePendente: null }, { merge: true });
  return `desconto ativado (${brl(fid.mensal)} por mês até ${dataBr(fid.fim)})${r?.faturasAjustadas ? `, ${r.faturasAjustadas} fatura(s) em aberto ajustada(s)` : ''}${r?.email ? ', contrato enviado por e-mail' : ''}`;
});
aoRecusar('fidelidade', async (v, eu, motivo) => {
  const tok = String(v.extra?.tok || ''), ref = db.collection('pay_fidelidade').doc(tok), x = (await ref.get()).data(); if (!x) return '';
  await ref.set({ status: 'RECUSADA', recusadaEm: new Date().toISOString(), recusadaPor: texto(eu.nome, 80), motivo: texto(motivo, 300) }, { merge: true });
  await C.clientes().doc(x.matricula).set({ fidelidadePendente: null }, { merge: true });
  if (x.email) { try { await enviarEmail(x.email, 'Plano Fidelidade: fale com a NEXUM', htmlEmail({ titulo: 'Plano Fidelidade',
    corpo: `Olá, ${String(x.nome || '').split(' ')[0]}!\n\nRecebemos a assinatura do Plano Fidelidade da ${x.empresa || 'sua empresa'}, mas a equipe da NEXUM não conseguiu ativar o desconto agora. A mensalidade continua como estava. Fale com o suporte pelo Nexum Pay para ver o que falta.`,
    link: APP_URL() + '/', botao: 'Abrir o Nexum Pay' })); } catch { /* e-mail é extra */ } }
  return 'O cliente foi avisado por e-mail e a mensalidade continua como estava';
});

export function ligarVendas(ROTAS_CLIENTE, ROTAS_DONO, ROTAS_EQUIPE_CRM) {
  globalThis.__npayFidSolution = fidPendente;
  Object.assign(ROTAS_DONO, ROTAS_DONO_VENDAS);
  for (const r of ['vendasFila', 'vendaVer', 'vendaAcao']) if (Array.isArray(ROTAS_EQUIPE_CRM) && !ROTAS_EQUIPE_CRM.includes(r)) ROTAS_EQUIPE_CRM.push(r);
  const ped = ROTAS_DONO.pedidoAcao;
  if (typeof ped === 'function' && !ped.__vendas) {
    const novo = async function (d, req, eu) { const r = await ped.apply(this, arguments); try { await depoisDoPedido(d, eu); } catch (e) { await notificarDono('VENDA', 'Upgrade sem venda no SOLUTION', `Pedido ${d?.id}: ${e.message}`).catch(() => null); } return r; };
    novo.__vendas = true; ROTAS_DONO.pedidoAcao = novo;
  }
}
