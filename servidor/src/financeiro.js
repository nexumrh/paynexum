// NEXUM PAY — acesso do financeiro da empresa (27/12/2026).
// O responsável (login com o CNPJ) cria em Perfil > Usuários um login próprio para quem paga as contas.
// O financeiro entra com o e-mail dele e a senha dele, vê e paga as faturas de todos os sistemas do CNPJ,
// baixa recibos, notas e carnê, usa o cartão e fala com o suporte. Não mexe no contrato: cancelamento,
// fidelidade, ofertas, pedidos de mudança e os próprios logins do financeiro ficam fora (lista ROTAS_FINANCEIRO).
// Coleção pay_financeiro (só o servidor lê): { matricula, doc, email, nome, senhaHash, senhaSal, senhaTrocada,
//   provisoriaExpira, versaoSessao, ativo, criadoEm, criadoPor, ultimoAcesso, falhas, bloqueadoAte, codigoHash, codigoEm, codigoTentativas }
// A sessão do financeiro leva { tipo:'cliente', m, fin, fv }; exigirCliente (base.js) chama ganchos.financeiro.
import { C, db, erro, agora, texto, soD, emailOk, hashSenha, igual, sha256, assinarSessao, lerSessao, exigirCliente, registrar, ganchos, APP_URL, ORIGENS, PROVISORIA_DIAS, SENHA_INICIAL } from './base.js';
import { enviarEmail, htmlEmail } from './mensagens.js';

export const colFin = () => db.collection('pay_financeiro');
export const MAX_FINANCEIRO = 3;
const MAX_FALHAS = 5;

/** Rotas do app que o financeiro pode usar. Rota nova que só serve para pagar ou ver pagamento: acrescente aqui. */
export const ROTAS_FINANCEIRO = new Set([
  'entrar', 'esqueci', 'redefinir', 'trocarSenha', 'eu', 'pagar', 'carne', 'recibo', 'nota', 'notaServico', 'notasPainel', 'notaPainel', 'clienteOuro',
  'pagamentos', 'cartaoSalvar', 'cartaoRemover', 'pagarCartao', 'debitoAutomatico', 'pixAutoAtivar', 'suporte', 'avisosPagamento',
  'waDesafio', 'waEntrar', 'waRegistrarOpcoes', 'waRegistrar', 'waLista', 'waRemover',
  'falhaApp', 'contadorPacote', 'contador', 'suporteAnexo', 'linhaTempo', // falhas sem internet, pacote do contador, anexo no chat e linha do tempo (só ver)
]);
const tokenDe = (req) => (req?.headers?.get?.('Authorization') || '').replace(/^Bearer\s+/i, '');
/** Sessão do financeiro (ou null) a partir do pedido. */
export async function sessaoFin(req) { const s = await lerSessao(tokenDe(req)); return s && s.tipo === 'cliente' && s.fin ? s : null; }
/** true se a rota pode ser usada por quem fez o pedido (financeiro só usa as da lista). */
export async function rotaPermitida(rota, req) { const s = await sessaoFin(req); return !s || ROTAS_FINANCEIRO.has(rota); }

const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function senhaAleatoria() { const b = crypto.getRandomValues(new Uint8Array(8)), c = [...b].map((x) => ALFA[x % ALFA.length]).join(''); return c.slice(0, 4) + '-' + c.slice(4); }
const pubFin = (id, f) => ({ id, nome: f.nome, email: f.email, ativo: f.ativo !== false, senhaCriada: !!f.senhaTrocada, criadoEm: f.criadoEm || null, ultimoAcesso: f.ultimoAcesso || null, provisoriaExpira: f.senhaTrocada ? null : f.provisoriaExpira || null });

// ---------- sessão (chamado por exigirCliente) ----------
ganchos.financeiro = async (s, { soLiberado }) => {
  const fs = await colFin().doc(String(s.fin)).get(), f = fs.data();
  if (!f || f.ativo === false || f.matricula !== s.m || (f.versaoSessao || 0) !== (s.fv || 0)) throw erro('Sua sessão terminou. Entre de novo com o seu e-mail.', 401, 'sessao');
  const snap = await C.clientes().doc(s.m).get(), c = snap.data();
  if (!c) throw erro('Sua sessão terminou. Entre de novo com o seu e-mail.', 401, 'sessao');
  if (soLiberado && c.situacaoAcesso !== 'LIBERADO') throw erro(c.situacaoAcesso === 'CANCELADO' ? 'O contrato desta empresa foi encerrado.' : 'O acesso desta empresa ao Nexum Pay está suspenso. Fale com o responsável da empresa.', 403, 'acesso');
  if (soLiberado && !f.senhaTrocada) throw erro('Crie a sua senha para continuar.', 403, 'trocarSenha');
  return { matricula: snap.id, ...c, senhaTrocada: !!f.senhaTrocada, papel: 'FINANCEIRO', financeiro: { id: fs.id, nome: f.nome, email: f.email } };
};

async function enviarAcesso(f, senha, empresa) {
  const link = APP_URL() + '/';
  return enviarEmail(f.email, 'Seu acesso ao Nexum Pay · financeiro', htmlEmail({ titulo: 'Acesso do financeiro ao Nexum Pay', destaque: [['E-mail de acesso', f.email], ['Senha de primeiro acesso', senha]],
    corpo: `Olá, ${f.nome}!\n\n${empresa} deu a você um acesso ao Nexum Pay para ver e pagar as faturas da empresa.\n\nEntre em ${link.replace(/^https?:\/\//, '')} com o seu e-mail e a senha de primeiro acesso acima. Ela vale por ${PROVISORIA_DIAS} dias e, no primeiro acesso, você cria a sua senha.\n\nCom este acesso você paga com PIX, boleto ou cartão e baixa recibos e notas. Mudanças no contrato continuam com o responsável da empresa.`, botao: 'Abrir o Nexum Pay', link })).catch((e) => ({ ok: false, motivo: e.message }));
}

// ---------- login do financeiro (o app manda o e-mail no lugar do CNPJ) ----------
export async function entrarFinanceiro(d) {
  const email = String(d.matricula || '').trim().toLowerCase(), senha = String(d.senha || '');
  if (!emailOk(email)) throw erro('Digite o e-mail completo.');
  const cands = (await colFin().where('email', '==', email).get()).docs.filter((x) => x.data().ativo !== false).map((x) => ({ id: x.id, ...x.data() }));
  if (!cands.length) throw erro('E-mail ou senha incorretos.', 401);
  const preso = cands.find((f) => f.bloqueadoAte > agora());
  if (preso) throw erro(`Muitas tentativas. Tente de novo em ${Math.ceil((preso.bloqueadoAte - agora()) / 60e3)} minuto(s) ou use "Esqueci a senha".`, 429);
  const certos = [];
  for (const f of cands) { const { hash } = await hashSenha(senha, f.senhaSal); if (igual(hash, f.senhaHash)) certos.push(f); }
  if (!certos.length) {
    const falhas = Math.max(...cands.map((f) => f.falhas || 0)) + 1;
    for (const f of cands) await colFin().doc(f.id).set({ falhas: falhas >= MAX_FALHAS ? 0 : falhas, ...(falhas >= MAX_FALHAS ? { bloqueadoAte: agora() + 15 * 60e3 } : {}) }, { merge: true });
    throw erro(falhas >= MAX_FALHAS ? 'Muitas tentativas. Aguarde 15 minutos ou use "Esqueci a senha".' : `E-mail ou senha incorretos. ${MAX_FALHAS - falhas} tentativa(s) restante(s).`, 401);
  }
  let f = null, c = null;
  for (const x of certos.sort((a, b) => (b.ultimoAcesso || 0) - (a.ultimoAcesso || 0))) { const y = (await C.clientes().doc(x.matricula).get()).data(); if (y && (!c || y.situacaoAcesso === 'LIBERADO')) { f = x; c = y; if (y.situacaoAcesso === 'LIBERADO') break; } }
  if (!c) throw erro('E-mail ou senha incorretos.', 401);
  if (c.situacaoAcesso !== 'LIBERADO') throw erro(c.situacaoAcesso === 'CANCELADO' ? 'O contrato desta empresa foi encerrado.' : 'O acesso desta empresa ao Nexum Pay está suspenso. Fale com o responsável da empresa.', 403, 'acesso');
  if (!f.senhaTrocada && !(f.provisoriaExpira > agora())) throw erro('A sua senha de primeiro acesso venceu. Peça ao responsável da empresa uma senha nova ou use "Esqueci a senha".', 401, 'provisoriaVencida');
  for (const x of cands) if (x.falhas || x.bloqueadoAte) await colFin().doc(x.id).set({ falhas: 0, bloqueadoAte: 0 }, { merge: true });
  await colFin().doc(f.id).set({ ultimoAcesso: agora() }, { merge: true });
  const token = await assinarSessao({ tipo: 'cliente', m: f.matricula, v: 0, fin: f.id, fv: f.versaoSessao || 0 }, d.lembrar ? 24 * 30 : 12);
  return { token, precisaTrocar: !f.senhaTrocada, liberado: true, papel: 'FINANCEIRO' };
}
/** Token de sessão para um financeiro já conferido (usado também pela entrada com a digital). */
export async function tokenFinanceiro(f, lembrar) { return assinarSessao({ tipo: 'cliente', m: f.matricula, v: 0, fin: f.id, fv: f.versaoSessao || 0 }, lembrar ? 24 * 30 : 12); }

async function trocarSenhaFin(s, d) {
  const ref = colFin().doc(String(s.fin)), f = (await ref.get()).data(), nova = String(d.nova || '');
  if (!f || f.ativo === false || (f.versaoSessao || 0) !== (s.fv || 0)) throw erro('Sua sessão terminou. Entre de novo com o seu e-mail.', 401, 'sessao');
  if (!/^\S{6,32}$/.test(nova)) throw erro('A nova senha precisa ter de 6 a 32 caracteres, sem espaços.');
  if (nova === SENHA_INICIAL || nova === String(d.atual || '') || /^(\d)\1+$/.test(nova) || nova === '123456789') throw erro('Escolha uma senha diferente da de primeiro acesso e difícil de adivinhar.');
  if (!igual((await hashSenha(String(d.atual || ''), f.senhaSal)).hash, f.senhaHash)) throw erro('A senha atual não confere.');
  const h = await hashSenha(nova), fv = (f.versaoSessao || 0) + 1;
  await ref.set({ senhaHash: h.hash, senhaSal: h.sal, senhaTrocada: true, senhaTrocadaEm: agora(), versaoSessao: fv, provisoriaExpira: 0 }, { merge: true });
  await registrar('Senha do financeiro criada/trocada', `${f.matricula} · ${f.email}`, f.nome, f.matricula);
  return { token: await tokenFinanceiro({ id: ref.id, matricula: f.matricula, versaoSessao: fv }, true), ok: true };
}

async function esqueciFin(d) {
  const email = String(d.matricula || '').trim().toLowerCase();
  const l = emailOk(email) ? (await colFin().where('email', '==', email).get()).docs.filter((x) => x.data().ativo !== false) : [];
  const x = l.sort((a, b) => (b.data().ultimoAcesso || 0) - (a.data().ultimoAcesso || 0))[0];
  if (!x) return { ok: true, oculto: true };
  const f = x.data();
  if (f.codigoEm > agora() - 60e3) throw erro('Aguarde 1 minuto para pedir outro código.');
  const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
  await x.ref.set({ codigoHash: await sha256(x.id + '|' + codigo), codigoEm: agora(), codigoTentativas: 0 }, { merge: true });
  await enviarEmail(email, 'Código para criar uma nova senha · Nexum Pay', htmlEmail({ titulo: 'Criar uma nova senha', destaque: [['Código', codigo]], corpo: 'Olá!\n\nUse o código acima para criar uma nova senha do seu acesso de financeiro no Nexum Pay. Ele vale por 15 minutos.\n\nSe não foi você que pediu, ignore este e-mail.' }));
  const [u, dom] = email.split('@');
  return { ok: true, email: `${u.slice(0, 2)}***@${dom}` };
}
async function redefinirFin(d) {
  const email = String(d.matricula || '').trim().toLowerCase(), nova = String(d.nova || '');
  const x = (await colFin().where('email', '==', email).get()).docs.find((q) => { const f = q.data(); return f.ativo !== false && f.codigoHash && f.codigoEm >= agora() - 15 * 60e3; });
  if (!x) throw erro('Código vencido. Peça um novo.');
  const f = x.data();
  if ((f.codigoTentativas || 0) >= 5) throw erro('Muitas tentativas. Peça um novo código.');
  if (!igual(await sha256(x.id + '|' + String(d.codigo || '').trim()), f.codigoHash)) { await x.ref.set({ codigoTentativas: (f.codigoTentativas || 0) + 1 }, { merge: true }); throw erro('Código incorreto.'); }
  if (!/^\S{6,32}$/.test(nova) || nova === SENHA_INICIAL) throw erro('A nova senha precisa ter de 6 a 32 caracteres e ser diferente da inicial.');
  const h = await hashSenha(nova);
  await x.ref.set({ senhaHash: h.hash, senhaSal: h.sal, senhaTrocada: true, codigoHash: '', versaoSessao: (f.versaoSessao || 0) + 1, falhas: 0, bloqueadoAte: 0, provisoriaExpira: 0 }, { merge: true });
  return { ok: true };
}

/** Embrulha as rotas de entrada do app para aceitar o e-mail do financeiro e marcar o papel em "eu". */
export function instalarFinanceiro(ROTAS) {
  const o = { entrar: ROTAS.entrar, esqueci: ROTAS.esqueci, redefinir: ROTAS.redefinir, trocarSenha: ROTAS.trocarSenha, eu: ROTAS.eu };
  const ehEmail = (d) => String(d?.matricula || '').includes('@');
  ROTAS.entrar = (d, req) => (ehEmail(d) ? entrarFinanceiro(d) : o.entrar(d, req));
  ROTAS.esqueci = (d, req) => (ehEmail(d) ? esqueciFin(d) : o.esqueci(d, req));
  ROTAS.redefinir = (d, req) => (ehEmail(d) ? redefinirFin(d) : o.redefinir(d, req));
  ROTAS.trocarSenha = async (d, req) => { const s = await sessaoFin(req); return s ? trocarSenhaFin(s, d) : o.trocarSenha(d, req); };
  ROTAS.eu = async (d, req) => {
    const r = await o.eu(d, req), s = await sessaoFin(req);
    if (!s) return { ...r, papel: 'RESPONSAVEL' };
    const f = (await colFin().doc(String(s.fin)).get()).data() || {};
    return { ...r, papel: 'FINANCEIRO', financeiro: { nome: f.nome || '', email: f.email || '' } };
  };
  ROTAS.financeiros = rotaFinanceiros;
}

/** Responsável da empresa: listar, criar, remover e gerar senha nova do financeiro. */
async function rotaFinanceiros(d, req) {
  const c = await exigirCliente(req);
  if (c.papel === 'FINANCEIRO') throw erro('Só o responsável da empresa cria e remove os acessos do financeiro.', 403, 'papel');
  const meus = async () => (await colFin().where('matricula', '==', c.matricula).get()).docs.map((x) => ({ id: x.id, ...x.data() }));
  const acao = String(d.acao || 'listar'), empresa = c.razao || c.nome || 'A empresa';
  if (acao === 'listar') return { itens: (await meus()).filter((f) => f.ativo !== false).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0)).map((f) => pubFin(f.id, f)), max: MAX_FINANCEIRO };
  if (acao === 'criar') {
    const nome = texto(d.nome, 80), email = String(d.email || '').trim().toLowerCase();
    if (nome.length < 2) throw erro('Digite o nome de quem vai acessar.');
    if (!emailOk(email)) throw erro('Digite um e-mail válido.');
    if (email === String(c.email || '').toLowerCase()) throw erro('Este é o e-mail do responsável da empresa. Use o e-mail da pessoa do financeiro.');
    const ativos = (await meus()).filter((f) => f.ativo !== false);
    if (ativos.some((f) => f.email === email)) throw erro('Este e-mail já tem acesso de financeiro nesta empresa.');
    if (ativos.length >= MAX_FINANCEIRO) throw erro(`A empresa pode ter até ${MAX_FINANCEIRO} acessos de financeiro. Remova um para criar outro.`);
    const senha = senhaAleatoria(), h = await hashSenha(senha), ref = colFin().doc(c.matricula + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const f = { matricula: c.matricula, doc: soD(c.doc), email, nome, senhaHash: h.hash, senhaSal: h.sal, senhaTrocada: false, provisoriaExpira: agora() + PROVISORIA_DIAS * 864e5, versaoSessao: 0, ativo: true, criadoEm: agora(), criadoPor: c.responsavel || c.nome || 'Responsável' };
    await ref.set(f);
    const envio = await enviarAcesso(f, senha, empresa);
    await registrar('Acesso do financeiro criado', `${c.matricula} · ${nome} · ${email}${envio.ok ? ' · e-mail enviado' : ''}`, 'Cliente (app)', c.matricula);
    return { item: pubFin(ref.id, f), senha, emailEnviado: !!envio.ok };
  }
  const ref = colFin().doc(String(d.id || '')), f = (await ref.get()).data();
  if (!f || f.matricula !== c.matricula || f.ativo === false) throw erro('Acesso não encontrado.', 404);
  if (acao === 'remover') {
    await ref.set({ ativo: false, removidoEm: agora(), versaoSessao: (f.versaoSessao || 0) + 1 }, { merge: true });
    for (const p of (await db.collection('pay_passkeys').where('fin', '==', ref.id).get()).docs) await p.ref.set({ ativo: false, removidoEm: agora() }, { merge: true });
    await registrar('Acesso do financeiro removido', `${c.matricula} · ${f.email}`, 'Cliente (app)', c.matricula);
    return { ok: true };
  }
  if (acao === 'novaSenha') {
    const senha = senhaAleatoria(), h = await hashSenha(senha), upd = { senhaHash: h.hash, senhaSal: h.sal, senhaTrocada: false, provisoriaExpira: agora() + PROVISORIA_DIAS * 864e5, versaoSessao: (f.versaoSessao || 0) + 1, falhas: 0, bloqueadoAte: 0 };
    await ref.set(upd, { merge: true });
    const envio = await enviarAcesso({ ...f, ...upd }, senha, empresa);
    await registrar('Senha nova do financeiro', `${c.matricula} · ${f.email}`, 'Cliente (app)', c.matricula);
    return { item: pubFin(ref.id, { ...f, ...upd }), senha, emailEnviado: !!envio.ok };
  }
  throw erro('Ação inválida.');
}
export { ORIGENS };
