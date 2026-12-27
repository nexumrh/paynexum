// Segurança de acesso (27/12/2026, pedido da Wevellen, itens 12 e 13):
//  12. Desconectar todas as sessões de um usuário: um clique derruba o login dele em todos os aparelhos
//      (celular roubado, senha vazada, funcionário que saiu). O Firebase para de renovar os logins feitos
//      antes de agora, e o RH e o Portal, que ouvem users/{uid}.sairAntes, saem na hora.
//  13. Acesso temporário com aprovação: quando a pessoa do RH perdeu o acesso ao e-mail da verificação em
//      duas etapas, a equipe pede, só a proprietária (DONO_EMAIL) aprova, e o servidor gera um link de uso
//      único que vale 1 hora. O link só serve para o login pedido, ainda exige a senha da pessoa e libera
//      só aquela entrada (grava users/{uid}.ok2 = hora daquele login, como o código de e-mail faz).
// Tudo exige motivo e fica registrado (segLog, logEquipe, registro do Nexum Pay e auditoria da empresa).
// O link nunca é gravado: no banco fica só o resumo (SHA-256). Senha nenhuma passa por aqui.
//
//  POST /api/dono/segEu            quem sou eu nestas telas (dona, pode agir)
//  POST /api/dono/segBuscar        {q: e-mail} ou {tenantId}   -> {itens}
//  POST /api/dono/segDesconectar   {uid, motivo}               -> {ok, em}
//  POST /api/dono/segTempPedir     {uid, motivo}               -> {ok, id}
//  POST /api/dono/segTempLista     {}                          -> {itens}
//  POST /api/dono/segTempAprovar   {id}            (só a dona) -> {ok, link, expira}
//  POST /api/dono/segTempRecusar   {id, motivo}    (só a dona) -> {ok}
//  POST /api/dono/segTempCancelar  {id}                        -> {ok}
//  POST /api/dono/segHistorico     {}              (só a dona) -> {itens}
//  POST /api/rh/acessoTemp         {codigo} com o login do NEXUM RH (Firebase) -> {ok}
import { db, auth, env, erro, agora, texto, emailOk, registrar, notificarDono, sha256, igual, ROTAS_EQUIPE_CRM } from './base.js';

const ROTAS = ['segEu', 'segBuscar', 'segDesconectar', 'segTempPedir', 'segTempLista', 'segTempAprovar', 'segTempRecusar', 'segTempCancelar', 'segHistorico'];
// a equipe do Portal da Equipe (plataforma/equipe) chega nestas rotas; quem pode o quê é conferido aqui dentro
for (const r of ROTAS) if (!ROTAS_EQUIPE_CRM.includes(r)) ROTAS_EQUIPE_CRM.push(r);

const PAPEIS_EQUIPE = ['suporte', 'coordenador'];
const HORA = 3600e3;
const minus = (e) => String(e || '').trim().toLowerCase();
const donas = () => env('DONO_EMAIL').split(',').map(minus).filter(Boolean);
const RH_URL = () => env('RH_URL', 'https://rh.nexumdp.com.br').replace(/\/+$/, '');
const col = (c) => db.collection(c);
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenUrl = (req) => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');

async function membrosEquipe() { return (await col('plataforma').doc('equipe').get()).data()?.membros || {}; }

/** Quem chama: a proprietária (DONO_EMAIL) ou alguém do Suporte/Coordenação da equipe da NEXUM, com a verificação em duas etapas dela conferida. */
async function quem(req) {
  let t; try { t = await auth.verifyIdToken(tokenUrl(req)); } catch { throw erro('Entre de novo no Painel.', 401, 'sessao'); }
  const email = minus(t.email), at = Number(t.auth_time) || 0;
  if (!email) throw erro('Entre de novo.', 401, 'sessao');
  if (donas().includes(email)) return { uid: t.uid, email, nome: t.name || 'Proprietária', papel: 'dono', dona: true, at };
  const m = (await membrosEquipe())[email];
  const papel = String(m?.papel || '').toLowerCase();
  if (!m || m.ativo === false || !PAPEIS_EQUIPE.includes(papel)) throw erro('Só a proprietária, o Suporte e a Coordenação da NEXUM usam estas ferramentas.', 403, 'semAcesso');
  if (m.exige2 === true && Number(m.ok2 || 0) !== at) throw erro('Confirme a verificação em duas etapas do Painel antes de usar estas ferramentas.', 403, 'dupla');
  return { uid: t.uid, email, nome: m.nome || email.split('@')[0], papel, dona: false, at };
}

/** Limite de uso por pessoa (contado no banco, vale para todas as cópias do servidor). */
async function limite(chave, max, janelaMs, msg) {
  const ref = col('segLimites').doc(String(chave).replace(/[^\w.@-]/g, '_').slice(0, 140));
  await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() || {}, nova = !d.ate || d.ate < agora();
    const n = nova ? 0 : d.n || 0;
    if (n >= max) throw erro(msg || 'Muitas ações seguidas. Espere alguns minutos.', 429, 'limite');
    tx.set(ref, { n: n + 1, ate: nova ? agora() + janelaMs : d.ate });
  });
}

async function nomeEmpresa(tid) { if (!tid) return ''; return (await col('tenants').doc(String(tid)).get()).data()?.nome || ''; }

/** Monta o alvo: conta do Firebase + perfil do NEXUM RH (users/{uid}) + empresa. */
async function alvoDe(uid) {
  uid = texto(uid, 128);
  if (!uid || /[/]/.test(uid)) throw erro('Escolha o login.');
  const [conta] = await auth.lookupUsers({ uid });
  if (!conta) throw erro('Login não encontrado.', 404);
  const p = (await col('users').doc(uid).get()).data() || null;
  let nome = p?.nome || conta.nome || '';
  if (!nome && p?.tipo === 'colab' && p.tenantId && p.colabId) nome = (await col('tenants').doc(p.tenantId).collection('colab').doc(String(p.colabId)).get()).data()?.nome || '';
  return { uid, email: minus(conta.email), nome: texto(nome, 80), tipo: p?.tipo || '', role: p?.role || '', ativo: p ? p.ativo !== false : true,
    exige2: p?.exige2 === true, tenantId: p?.tenantId || '', empresa: texto(await nomeEmpresa(p?.tenantId), 120), temPerfil: !!p, ultimoLogin: conta.ultimoLogin || 0 };
}

/** Contas que só a proprietária mexe: a dela, a equipe da NEXUM e a equipe do Portal do Dono do Nexum Pay. */
async function protegida(a) {
  if (!a.email) return '';
  if (donas().includes(a.email)) return 'a conta da proprietária';
  if ((await membrosEquipe())[a.email]) return 'uma conta da equipe da NEXUM';
  const cfg = (await col('pay_config').doc('geral').get()).data() || {};
  if ((cfg.equipe || []).some((e) => minus(e.email) === a.email)) return 'uma conta da equipe do Nexum Pay';
  return '';
}

const resumoAlvo = (a) => ({ uid: a.uid, email: a.email, nome: a.nome, tipo: a.tipo, tenantId: a.tenantId, empresa: a.empresa });
const quemTxt = (q) => `${q.nome} (${q.email})`;
const alvoTxt = (a) => `${a.nome || a.email || a.uid}${a.email && a.nome ? ' (' + a.email + ')' : ''}${a.empresa ? ' · ' + a.empresa : ''}`;

/** Registra em todos os lugares: segLog (histórico desta tela), logEquipe (registro da equipe), Nexum Pay e auditoria da empresa. */
async function registrarSeg(q, acao, a, motivo, det = '', auditEmpresa = '') {
  const em = agora(), iso = new Date(em).toISOString(), txt = `${alvoTxt(a)}${motivo ? ' · motivo: ' + motivo : ''}${det ? ' · ' + det : ''}`;
  await col('segLog').add({ em, acao, por: { uid: q.uid || '', email: q.email || '', nome: q.nome || '', papel: q.papel || '' }, alvo: resumoAlvo(a), motivo: motivo || '', det: texto(det, 300) }).catch(() => null);
  await col('logEquipe').add({ uid: q.uid || '', email: q.email || '', nome: q.nome || '', papel: q.papel || '', acao: 'seg-' + acao, txt: texto(txt, 300), em: iso }).catch(() => null);
  await registrar('Segurança: ' + acao, txt, q.nome || q.email || 'Sistema', a.uid);
  if (auditEmpresa && a.tenantId) {
    const id = 'nxseg' + em.toString(36) + Math.random().toString(36).slice(2, 6);
    await col('tenants').doc(a.tenantId).collection('audit').doc(id).set({ id, em: iso, por: 'Equipe NEXUM', acao: texto(auditEmpresa, 300) }).catch(() => null);
  }
}

function motivoOk(m) {
  const t = texto(m, 300);
  if (t.length < 10) throw erro('Escreva o motivo com pelo menos 10 letras. Ele fica registrado.');
  return t;
}

// ------------------------------------------------------------------ 12. desconectar todas as sessões
async function buscar(d, req) {
  const q = await quem(req);
  await limite('busca:' + q.email, 120, HORA);
  const email = minus(d.q), tid = texto(d.tenantId, 80);
  if (email) {
    if (!emailOk(email)) throw erro('Digite o e-mail completo do login.');
    const contas = await auth.lookupUsers({ email });
    const itens = [];
    for (const c of contas.slice(0, 3)) itens.push(await alvoDe(c.uid));
    return { itens };
  }
  if (!tid || /[/]/.test(tid)) throw erro('Escolha a empresa ou digite o e-mail do login.');
  const perfis = (await col('users').where('tenantId', '==', tid).get()).docs.slice(0, 300);
  const empresa = texto(await nomeEmpresa(tid), 120), cache = {};
  const itens = [];
  for (const x of perfis) {
    const p = x.data();
    let nome = p.nome || '';
    if (!nome && p.tipo === 'colab' && p.colabId && Object.keys(cache).length < 150) {
      cache[p.colabId] = cache[p.colabId] ?? ((await col('tenants').doc(tid).collection('colab').doc(String(p.colabId)).get()).data()?.nome || '');
      nome = cache[p.colabId];
    }
    itens.push({ uid: x.id, email: minus(p.email), nome: texto(nome, 80), tipo: p.tipo || '', role: p.role || '', ativo: p.ativo !== false, exige2: p.exige2 === true, tenantId: tid, empresa, temPerfil: true, sairAntes: Number(p.sairAntes || 0) * 1000 });
  }
  const ordem = { rh: 0, ponto: 1, colab: 2 };
  itens.sort((a, b) => (ordem[a.tipo] ?? 3) - (ordem[b.tipo] ?? 3) || String(a.nome || a.email).localeCompare(String(b.nome || b.email)));
  return { itens, empresa };
}

async function desconectar(d, req) {
  const q = await quem(req), motivo = motivoOk(d.motivo);
  await limite('desc:' + q.email, 20, HORA, 'Muitas desconexões seguidas. Espere uma hora ou fale com a proprietária.');
  const a = await alvoDe(d.uid), prot = await protegida(a);
  if (prot && !q.dona) throw erro(`Este login é ${prot}. Só a proprietária pode desconectar.`, 403);
  await auth.revokeRefreshTokens(a.uid);
  const seg = Math.floor(agora() / 1000);
  if (a.temPerfil) await col('users').doc(a.uid).set({ sairAntes: seg }, { merge: true });
  await registrarSeg(q, 'desconectar', a, motivo, 'login derrubado em todos os aparelhos',
    `A equipe NEXUM desconectou o login de ${a.nome || a.email} de todos os aparelhos. Motivo: ${motivo}`);
  if (!q.dona) await notificarDono('SEGURANCA', 'Login desconectado de todos os aparelhos', `${quemTxt(q)} desconectou ${alvoTxt(a)}. Motivo: ${motivo}`).catch(() => null);
  return { ok: true, em: seg * 1000 };
}

// ------------------------------------------------------------------ 13. acesso temporário com aprovação
const PUB = (id, x) => ({ id, status: x.status, alvo: x.alvo, motivo: x.motivo, pedidoPor: x.pedidoPor, pedidoEm: x.pedidoEm,
  aprovadoPor: x.aprovadoPor || null, aprovadoEm: x.aprovadoEm || 0, expira: x.expira || 0, usadoEm: x.usadoEm || 0,
  recusadoPor: x.recusadoPor || null, recusaMotivo: x.recusaMotivo || '', canceladoEm: x.canceladoEm || 0, canceladoPor: x.canceladoPor || null });

/** pedido aprovado que passou da hora ou pedido parado há mais de 24 horas vira "vencido" */
async function vencer(ref, x) {
  const parado = x.status === 'pendente' && agora() - (x.pedidoEm || 0) > 24 * HORA;
  const passou = x.status === 'aprovado' && (x.expira || 0) < agora();
  if (!parado && !passou) return x;
  const n = { ...x, status: 'vencido', tokenHash: '' };
  await ref.set({ status: 'vencido', tokenHash: '', vencidoEm: agora() }, { merge: true });
  return n;
}

async function tempPedir(d, req) {
  const q = await quem(req), motivo = motivoOk(d.motivo);
  await limite('temp:' + q.email, 10, HORA, 'Muitos pedidos seguidos. Espere uma hora.');
  const a = await alvoDe(d.uid);
  if (a.tipo !== 'rh' || !a.ativo) throw erro('O acesso temporário é para usuários do NEXUM RH ativos (a verificação em duas etapas só existe no RH).');
  if (!a.exige2) throw erro('A verificação em duas etapas não está ligada para este login: a pessoa entra só com a senha. Se esqueceu a senha, use o link de troca de senha.');
  if (await protegida(a)) throw erro('Este login é da equipe. Fale com a proprietária.', 403);
  const abertos = (await col('segAcessosTemp').where('alvo.uid', '==', a.uid).get()).docs;
  for (const x of abertos) {
    const v = await vencer(x.ref, x.data());
    if (['pendente', 'aprovado'].includes(v.status)) throw erro(v.status === 'pendente' ? 'Já existe um pedido aguardando a proprietária para este login.' : 'Já existe um link aprovado e válido para este login.');
  }
  const ref = col('segAcessosTemp').doc();
  await ref.set({ status: 'pendente', alvo: resumoAlvo(a), motivo, pedidoPor: { uid: q.uid, email: q.email, nome: q.nome, papel: q.papel }, pedidoEm: agora(), tentativas: 0, tokenHash: '' });
  await registrarSeg(q, 'temp-pedido', a, motivo, 'aguardando a proprietária');
  await notificarDono('SEGURANCA', 'Pedido de acesso temporário', `${quemTxt(q)} pediu um acesso de uso único para ${alvoTxt(a)}. Motivo: ${motivo}. Aprove ou recuse no Painel do Dono > Sessões e acessos.`, { acessoTemp: ref.id }).catch(() => null);
  return { ok: true, id: ref.id };
}

async function tempLista(d, req) {
  const q = await quem(req);
  const s = q.dona ? await col('segAcessosTemp').get() : await col('segAcessosTemp').where('pedidoPor.email', '==', q.email).get();
  const itens = [];
  for (const x of s.docs) itens.push(PUB(x.id, await vencer(x.ref, x.data())));
  itens.sort((a, b) => (b.pedidoEm || 0) - (a.pedidoEm || 0));
  return { itens: itens.slice(0, 80), dona: q.dona };
}

async function tempAprovar(d, req) {
  const q = await quem(req);
  if (!q.dona) throw erro('Só a proprietária aprova o acesso temporário.', 403);
  const ref = col('segAcessosTemp').doc(texto(d.id, 64)); let x = (await ref.get()).data();
  if (!x) throw erro('Pedido não encontrado.', 404);
  x = await vencer(ref, x);
  if (x.status !== 'pendente') throw erro(x.status === 'vencido' ? 'O pedido ficou mais de 24 horas parado e venceu. Peça para a equipe fazer outro.' : 'Este pedido já foi respondido.');
  const a = await alvoDe(x.alvo.uid);
  if (a.tipo !== 'rh' || !a.ativo || !a.exige2) throw erro('Este login não pede mais a verificação em duas etapas (ou foi desativado). Não é preciso link.');
  const token = b64u(crypto.getRandomValues(new Uint8Array(32))), expira = agora() + HORA;
  await ref.set({ status: 'aprovado', tokenHash: await sha256(ref.id + '|' + token), expira, aprovadoPor: { uid: q.uid, email: q.email, nome: q.nome }, aprovadoEm: agora(), tentativas: 0 }, { merge: true });
  await registrarSeg(q, 'temp-aprovado', a, x.motivo, 'link de uso único, vale 1 hora', `A proprietária da NEXUM aprovou um acesso de uso único (1 hora) para o login de ${a.nome || a.email}, que perdeu o acesso ao e-mail da verificação em duas etapas.`);
  return { ok: true, link: `${RH_URL()}/?acessoTemp=${ref.id}.${token}`, expira, alvo: resumoAlvo(a) };
}

async function tempRecusar(d, req) {
  const q = await quem(req);
  if (!q.dona) throw erro('Só a proprietária recusa o acesso temporário.', 403);
  const motivo = motivoOk(d.motivo);
  const ref = col('segAcessosTemp').doc(texto(d.id, 64)); const x = (await ref.get()).data();
  if (!x) throw erro('Pedido não encontrado.', 404);
  if (!['pendente', 'aprovado'].includes(x.status)) throw erro('Este pedido já foi encerrado.');
  await ref.set({ status: 'recusado', tokenHash: '', recusadoPor: { email: q.email, nome: q.nome }, recusaMotivo: motivo, recusadoEm: agora() }, { merge: true });
  await registrarSeg(q, x.status === 'aprovado' ? 'temp-link-desfeito' : 'temp-recusado', x.alvo, motivo);
  return { ok: true };
}

async function tempCancelar(d, req) {
  const q = await quem(req);
  const ref = col('segAcessosTemp').doc(texto(d.id, 64)); const x = (await ref.get()).data();
  if (!x) throw erro('Pedido não encontrado.', 404);
  if (!q.dona && minus(x.pedidoPor?.email) !== q.email) throw erro('Só quem pediu ou a proprietária cancela.', 403);
  if (!['pendente', 'aprovado'].includes(x.status)) throw erro('Este pedido já foi encerrado.');
  await ref.set({ status: 'cancelado', tokenHash: '', canceladoPor: { email: q.email, nome: q.nome }, canceladoEm: agora() }, { merge: true });
  await registrarSeg(q, 'temp-cancelado', x.alvo, '', x.status === 'aprovado' ? 'link desfeito antes de ser usado' : '');
  return { ok: true };
}

async function historico(d, req) {
  const q = await quem(req);
  if (!q.dona) throw erro('Só a proprietária vê o histórico completo.', 403);
  const itens = (await col('segLog').get()).docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => (b.em || 0) - (a.em || 0)).slice(0, 100);
  return { itens };
}

async function eu(d, req) {
  const q = await quem(req);
  let pendentes = 0;
  if (q.dona) for (const x of (await col('segAcessosTemp').where('status', '==', 'pendente').get()).docs) { const v = await vencer(x.ref, x.data()); if (v.status === 'pendente') pendentes++; }
  return { dona: q.dona, papel: q.papel, nome: q.nome, pendentes };
}

export const ROTAS_DONO_SEG = { segEu: eu, segBuscar: buscar, segDesconectar: desconectar, segTempPedir: tempPedir, segTempLista: tempLista, segTempAprovar: tempAprovar, segTempRecusar: tempRecusar, segTempCancelar: tempCancelar, segHistorico: historico };

// ------------------------------------------------------------------ uso do link (tela de entrada do NEXUM RH)
const RX_COD = /^([A-Za-z0-9]{6,40})\.([A-Za-z0-9_-]{40,50})$/;
export async function usarAcessoTemp(req, d) {
  let t; try { t = await auth.verifyIdToken(tokenUrl(req)); } catch { throw erro('Entre com o seu e-mail e senha antes de usar o link.', 401, 'sessao'); }
  const uid = t.uid, at = Number(t.auth_time) || 0;
  if (!at) throw erro('Entre no sistema de novo.', 401, 'sessao');
  await limite('usar:' + uid, 8, HORA, 'Muitas tentativas. Espere uma hora ou fale com o suporte NEXUM.');
  const m = RX_COD.exec(String(d.codigo || '').trim());
  if (!m) throw erro('Link de acesso inválido. Confira se abriu o link inteiro.', 400, 'linkInvalido');
  const ref = col('segAcessosTemp').doc(m[1]), hash = await sha256(m[1] + '|' + m[2]);
  const ip = req.headers.get('CF-Connecting-IP') || '';
  const res = await db.runTransaction(async (tx) => {
    const x = (await tx.get(ref)).data();
    if (!x) return { falha: 'Link de acesso inválido ou já usado.' };
    if (x.status === 'usado') return { falha: 'Este link já foi usado. Ele vale para uma entrada só. Peça outro ao suporte NEXUM.' };
    if (x.status !== 'aprovado' || !x.tokenHash) return { falha: 'Este link não vale mais. Peça outro ao suporte NEXUM.' };
    if ((x.expira || 0) < agora()) { tx.set(ref, { status: 'vencido', tokenHash: '', vencidoEm: agora() }, { merge: true }); return { falha: 'Este link passou de 1 hora e venceu. Peça outro ao suporte NEXUM.' }; }
    const n = (x.tentativas || 0) + 1;
    if (!igual(hash, x.tokenHash)) { tx.set(ref, n >= 5 ? { tentativas: n, status: 'bloqueado', tokenHash: '' } : { tentativas: n }, { merge: true }); return { falha: 'Link de acesso inválido ou já usado.', registrar: n >= 5 ? 'temp-bloqueado' : '' , x }; }
    if (x.alvo?.uid !== uid) { tx.set(ref, n >= 5 ? { tentativas: n, status: 'bloqueado', tokenHash: '' } : { tentativas: n }, { merge: true }); return { falha: 'Este link é para outro login. Entre com o e-mail para o qual o acesso foi pedido.', registrar: 'temp-outro-login', x }; }
    tx.set(ref, { status: 'usado', tokenHash: '', usadoEm: agora(), usadoAuthTime: at, usadoIp: texto(ip, 60) }, { merge: true });
    return { ok: true, x };
  });
  const sistema = { uid, email: minus(t.email), nome: 'Tela de entrada do NEXUM RH', papel: 'sistema' };
  if (res.registrar && res.x) await registrarSeg(sistema, res.registrar, res.x.alvo, '', `tentativa com o login ${minus(t.email) || uid}`);
  if (!res.ok) throw erro(res.falha, 400, 'linkInvalido');
  const p = (await col('users').doc(uid).get()).data();
  if (!p || p.tipo !== 'rh' || p.ativo === false) throw erro('Este login não está ativo no NEXUM RH.', 403);
  await col('users').doc(uid).set({ ok2: at }, { merge: true }); // libera só este login, como o código do e-mail
  await registrarSeg(sistema, 'temp-usado', res.x.alvo, '', 'entrada liberada uma vez, sem o código do e-mail',
    `O login de ${res.x.alvo.nome || res.x.alvo.email} entrou uma vez com o acesso temporário aprovado pela NEXUM (sem o código do e-mail).`);
  await notificarDono('SEGURANCA', 'Acesso temporário usado', `${alvoTxt(res.x.alvo)} entrou com o link de uso único.`).catch(() => null);
  return { ok: true };
}
