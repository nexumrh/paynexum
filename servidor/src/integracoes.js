// Integração com os sistemas NEXUM: NexumCell e DATACON (pelos servidores deles, com assinatura HMAC)
// e NEXUM RH (mesmo Firebase do Nexum Pay, direto no banco).
import { valorComFidelidade } from './fidelidade.js';
import { liberarAutomaticos } from './acessos.js';
import { db, env, erro, C, config, agora, hoje, addDias, texto, soD, r2, novaMatricula, hashSenhaTrancada, notificarDono, registrar, ORIGENS } from './base.js';

// endereços dos servidores: Portal do Dono → Configurações → Integrações (ou variáveis NEXUMCELL_URL / DATACON_URL)
const URL_PADRAO = {};
const urlOrigem = (cfg, o) => String(cfg.origens?.[o]?.url || env(o + '_URL') || URL_PADRAO[o] || '').trim();
const segredo = () => env('NEXUM_PAY_SEGREDO');

async function hmacHex(seg, t) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(seg), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Chama o servidor de um sistema (NexumCell ou DATACON). */
export async function chamarOrigem(origem, corpo) {
  const cfg = await config(), url = urlOrigem(cfg, origem), seg = segredo();
  if (!seg || seg.length < 32) throw erro('Integração não configurada: crie o segredo NEXUM_PAY_SEGREDO (o mesmo nos três servidores).', 503);
  if (!/^https:\/\//.test(url)) throw erro(`Endereço do servidor ${ORIGENS[origem].nome} não configurado.`, 503);
  const ts = String(Date.now()), txt = JSON.stringify(corpo);
  // Workers da MESMA conta Cloudflare não conseguem se chamar pelo endereço .workers.dev (a Cloudflare devolve 404):
  // nesse caso usa a Service Binding com o nome do sistema (Configurações do Worker → Bindings → Service binding "NEXUMCELL" ou "DATACON").
  const lig = globalThis.__ligacoes?.[origem], buscar = lig && typeof lig.fetch === 'function' ? (u, o) => lig.fetch(u, o) : fetch;
  const r = await buscar(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NexumPay-Ts': ts, 'X-NexumPay-Assinatura': await hmacHex(seg, `${ts}.${txt}`) }, body: txt, signal: AbortSignal.timeout(25000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw erro(`${ORIGENS[origem].nome}: ${j.erro || j.error?.message || 'HTTP ' + r.status + (r.status === 404 && !lig ? ' — se o servidor deste sistema está na mesma conta Cloudflare do Nexum Pay, crie a Service Binding "' + origem + '" no Worker nexumpay' : '')}`, 502);
  return j.result ?? j;
}

// ---------------------------------------------------------------- NEXUM RH (direto no Firestore nexum-30044)
const PRECO_RH = { essencial: 189, profissional: 349, empresa: 589 };
async function clientesRh() {
  const s = await db.collection('tenants').get(), cfg = await config(), precos = { ...PRECO_RH, ...(cfg.origens.NEXUM_RH?.precos || {}) };
  return s.docs.map((d) => {
    const x = d.data() || {}, exp = typeof x.expiraTs === 'string' ? x.expiraTs.slice(0, 10) : '';
    return { id: d.id, nome: x.nome || d.id, razao: x.razao || x.razaoSocial || x.nome || '', doc: soD(x.cnpj), email: x.email || '', telefone: x.telefone || '', responsavel: x.responsavel || x.respNome || '', plano: x.plano || 'essencial',
      valor: r2(x.mensalidade ?? precos[x.plano] ?? precos.essencial), diaVencimento: exp ? Number(exp.slice(8, 10)) : 10, ativo: !x.cancelado && !x.excluido && !x.trial, situacao: x.bloqueado ? 'BLOQUEADA' : x.suspenso ? 'SUSPENSA' : x.trial ? 'TESTE' : 'ATIVA', expira: exp, criadoEm: x.criadoEm || '' };
  });
}
async function pagamentoRh(id, f) {
  const ref = db.collection('tenants').doc(id), x = (await ref.get()).data();
  if (!x) return { ok: false, motivo: 'empresa não encontrada no NEXUM RH' };
  // renova 1 mês a partir do maior entre o vencimento pago e a validade atual (mesma regra da renovação do Painel do Dono)
  const atual = typeof x.expiraTs === 'string' ? x.expiraTs.slice(0, 10) : hoje(), base = [atual, f.vencimento || hoje()].sort().pop();
  const [a, m, d] = base.split('-').map(Number), nova = new Date(Date.UTC(a, m, d, 12)).toISOString();
  await ref.set({ expiraTs: new Date(nova), bloqueado: x.bloqueadoPor === 'nexum-pay' ? false : !!x.bloqueado, suspenso: x.suspensoPor === 'nexum-pay' ? false : !!x.suspenso, nexumPay: { ultimoPagamento: agora(), fatura: f.id || '', valor: f.valorPago ?? f.valor } }, { merge: true });
  return { ok: true, liberou: true, validade: nova.slice(0, 10) };
}

// ---------------------------------------------------------------- comum
export async function listarOrigem(origem) {
  if (origem === 'NEXUM_RH') return clientesRh();
  const r = await chamarOrigem(origem, { acao: 'clientes' });
  return Array.isArray(r.itens) ? r.itens : [];
}

/** Avisa o sistema de origem que a fatura foi paga (libera o que a cobrança bloqueou). */
export async function avisarPagamento(f, faturaId) {
  const cli = (await C.clientes().doc(f.matricula).get()).data();
  if (!cli?.origemId || !['NEXUMCELL', 'DATACON', 'NEXUM_RH'].includes(cli.origem)) return { ok: true, sem: true };
  const aberto = (await C.faturas().where('matricula', '==', f.matricula).get()).docs.map((d) => d.data()).filter((x) => x.situacao === 'ABERTA' && x.vencimento < hoje());
  try {
    const r = cli.origem === 'NEXUM_RH' ? await pagamentoRh(cli.origemId, { ...f, id: faturaId })
      : await chamarOrigem(cli.origem, { acao: 'pagamento', id: cli.origemId, faturaId, valor: f.valorPago ?? f.valor, competencia: f.competencia || '', vencimento: f.vencimento, emDia: !aberto.length, ref: f.origemRef || '' });
    await C.faturas().doc(faturaId).set({ origemAvisada: { em: agora(), ok: true, ...(r?.liberou !== undefined ? { liberou: !!r.liberou } : {}) } }, { merge: true });
    return r;
  } catch (e) {
    await C.faturas().doc(faturaId).set({ origemAvisada: { em: agora(), ok: false, erro: texto(e.message, 200) } }, { merge: true });
    await notificarDono('INTEGRACAO', `Falha ao liberar no ${ORIGENS[cli.origem].nome}`, `${cli.nome} pagou, mas o ${ORIGENS[cli.origem].nome} não respondeu: ${e.message}. Confira a integração.`, { matricula: f.matricula });
    return { ok: false, erro: e.message };
  }
}

/** Avisa o sistema de origem sobre atraso (o próprio sistema aplica as regras de aviso/bloqueio dele). */
export async function avisarAtraso(cli, dias, total, qtd) {
  if (!['NEXUMCELL', 'DATACON'].includes(cli.origem) || !cli.origemId) return null;
  const cfg = await config(); if (!cfg.origens[cli.origem]?.cobrar) return null;
  return chamarOrigem(cli.origem, { acao: 'atraso', id: cli.origemId, dias, total: r2(total), qtd });
}

/** Sincroniza os clientes dos sistemas: cria a conta (matrícula, aguardando liberação) de quem é novo e, com a liberação
 *  automática ligada, libera na hora quem tem vínculo confirmado no cadastro do sistema. */
export async function sincronizar(origens = ['NEXUMCELL', 'NEXUM_RH', 'DATACON'], por = 'Rotina automática', { semAuto = false } = {}) {
  const cfg = await config(), res = {};
  for (const o of origens) {
    if (cfg.origens[o]?.ligada === false) { res[o] = { pulado: true }; continue; }
    try {
      const itens = await listarOrigem(o); let novos = 0, atualizados = 0; const vinculos = [];
      for (const it of itens) {
        if (!it?.id) continue;
        const idx = C.indice().doc(`${o}_${String(it.id).replace(/\//g, '_')}`), ix = (await idx.get()).data();
        const base = { origem: o, origemId: String(it.id), nome: texto(it.nome, 120), razao: texto(it.razao || it.nome, 160), doc: soD(it.doc), email: texto(it.email, 120).toLowerCase(), telefone: soD(it.telefone), responsavel: texto(it.responsavel, 100), plano: texto(it.plano, 60), situacaoOrigem: texto(it.situacao, 30), ativoOrigem: it.ativo !== false, sincronizadoEm: agora() };
        if (ix?.matricula) {
          const ref = C.clientes().doc(ix.matricula), c = (await ref.get()).data() || {};
          const upd = { ...base };
          // dados de cobrança mudados pelo pedido do cliente (aprovado pelo Solution): a sincronização não volta ao cadastro do sistema
          if (c.cobrancaManual) { delete upd.doc; delete upd.razao; delete upd.email; }
          if (Number(it.valor) > 0) upd.valorOrigem = r2(it.valor);
          // Plano Fidelidade: enquanto durar, a mensalidade vem com o desconto (depois volta sozinha ao valor do sistema)
          if (!c.valorManual && Number(it.valor) > 0) upd.valorMensal = valorComFidelidade(c, it.valor);
          if (!c.diaManual && Number(it.diaVencimento) >= 1) upd.diaVencimento = Math.min(28, Number(it.diaVencimento));
          await ref.set(upd, { merge: true }); atualizados++;
          if (!it.matricula) vinculos.push({ id: it.id, matricula: ix.matricula });
          continue;
        }
        const m = await novaMatricula(), s = await hashSenhaTrancada(); // sem senha conhecida até a liberação (aí vai a senha de primeiro acesso)
        await C.clientes().doc(m).set({ ...base, matricula: m, valorMensal: r2(it.valor), valorOrigem: r2(it.valor), diaVencimento: Math.min(28, Math.max(1, Number(it.diaVencimento) || cfg.cobranca.diaPadrao)), senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: false,
          situacaoAcesso: 'PENDENTE', cobrar: true, criadoEm: agora(), criadoPor: por, versaoSessao: 0 });
        await idx.set({ matricula: m, origem: o, origemId: String(it.id) });
        vinculos.push({ id: it.id, matricula: m }); novos++;
        await notificarDono('NOVO_CLIENTE', 'Novo cliente aguardando liberação', `${base.nome} (${ORIGENS[o].nome}) recebeu a matrícula ${m}. Libere o acesso em Acessos.`, { matricula: m });
      }
      if (vinculos.length && o !== 'NEXUM_RH') await chamarOrigem(o, { acao: 'vincular', itens: vinculos }).catch(() => null);
      if (vinculos.length && o === 'NEXUM_RH') for (const v of vinculos) await db.collection('tenants').doc(v.id).set({ nexumPayMatricula: v.matricula }, { merge: true }).catch(() => null);
      res[o] = { total: itens.length, novos, atualizados };
    } catch (e) { res[o] = { erro: e.message }; }
  }
  if (!semAuto) res.liberacaoAuto = await liberarAutomaticos(por).catch((e) => ({ erro: e.message }));
  await C.estado().set({ sincronizadoEm: agora(), sincronizacao: res }, { merge: true });
  if (por !== 'Rotina automática') await registrar('Sincronização de clientes', JSON.stringify(res), por);
  return res;
}

/** Liga/desliga "a cobrança deste sistema é feita pelo Nexum Pay" no próprio sistema. */
export async function mudarModo(origem, ligado) {
  if (origem === 'NEXUM_RH') return { ok: true };
  return chamarOrigem(origem, { acao: 'modo', ligado: !!ligado });
}
export async function testarOrigem(origem) {
  if (origem === 'NEXUM_RH') { const s = await db.collection('tenants').limit(1).get(); return { ok: true, sistema: 'NEXUM RH', mensagem: `Banco do NEXUM RH acessível (${s.size ? 'empresas encontradas' : 'nenhuma empresa ainda'}).` }; }
  const r = await chamarOrigem(origem, { acao: 'teste' }); return { ok: true, ...r };
}
export { addDias };

/** Entrada dos sistemas (NexumCell/DATACON) → Nexum Pay, assinada com o mesmo NEXUM_PAY_SEGREDO.
 *  {acao:'fatura', origem, origemId, valor, descricao, ref, vencimento?} → cobrança avulsa (ex.: licenças) para o cliente já ligado no Nexum Pay. */
export async function integracaoEntrada(request) {
  const seg = segredo(); if (!seg || seg.length < 32) throw erro('Integração não configurada (NEXUM_PAY_SEGREDO).', 503);
  const txt = await request.text(), ts = String(request.headers.get('x-nexumpay-ts') || ''), ass = String(request.headers.get('x-nexumpay-assinatura') || '');
  if (!/^\d{13}$/.test(ts) || Math.abs(Date.now() - Number(ts)) > 5 * 60e3) throw erro('Assinatura vencida.', 401);
  const esp = await hmacHex(seg, `${ts}.${txt}`); let dif = ass.length ^ esp.length; for (let i = 0; i < esp.length; i++) dif |= esp.charCodeAt(i) ^ ass.charCodeAt(i % (ass.length || 1));
  if (dif) throw erro('Assinatura inválida.', 401);
  const b = JSON.parse(txt || '{}'), o = String(b.origem || '');
  if (!['NEXUMCELL', 'DATACON'].includes(o)) throw erro('Origem inválida.');
  if (b.acao !== 'fatura') throw erro('Ação inválida.');
  const ix = (await C.indice().doc(`${o}_${String(b.origemId || '').replace(/\//g, '_')}`).get()).data();
  if (!ix?.matricula) throw erro('Este cliente ainda não está no Nexum Pay. Rode a sincronização no Portal do Dono do Nexum Pay.', 404);
  const { criarFatura } = await import('./faturas.js');
  const f = await criarFatura({ matricula: ix.matricula, valor: Number(b.valor), vencimento: String(b.vencimento || addDias(hoje(), 3)), descricao: texto(b.descricao || 'Cobrança avulsa', 160), tipo: 'AVULSA', por: ORIGENS[o].nome, boleto: true });
  await C.faturas().doc(f.id).set({ origemRef: texto(b.ref, 80) }, { merge: true });
  await registrar('Fatura avulsa criada pelo ' + ORIGENS[o].nome, `${texto(b.descricao, 80)} · R$ ${b.valor}`, ORIGENS[o].nome, f.id).catch(() => null);
  return { ok: true, faturaId: f.id, matricula: ix.matricula, link: f.asaas?.invoiceUrl || '', vencimento: f.vencimento };
}
