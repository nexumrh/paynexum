// NEXUM PAY — entrar com a digital ou o rosto do celular (WebAuthn / passkey), 27/12/2026.
// Depois de entrar uma vez com a senha, a pessoa ativa neste aparelho. O celular cria um par de chaves:
// a chave privada fica no aparelho, protegida pela digital, pelo rosto ou pelo PIN dele; o servidor guarda só a
// chave pública (pay_passkeys). Nenhuma digital, foto do rosto ou dado biométrico sai do celular nem fica no servidor.
// Na entrada o servidor manda um desafio, o celular assina depois de conferir a digital/rosto e o servidor confere a assinatura.
// Vale para o login do CNPJ e para o login do financeiro. Trocar a senha desliga as chaves (entra com a senha e ativa de novo).
// Endereços aceitos: APP_URL (padrão https://pay.nexumdp.com.br) e, para teste, a variável WEBAUTHN_ORIGENS (separados por vírgula).
import { C, db, erro, agora, texto, sha256, assinarSessao, lerSessao, exigirCliente, registrar, APP_URL, env, docFmt } from './base.js';
import { colFin, tokenFinanceiro } from './financeiro.js';

export const colPk = () => db.collection('pay_passkeys');
const MAX_POR_LOGIN = 10;

// ---------- base64url ----------
const b64u = (buf) => { const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const deB64u = (s) => { s = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); s += '==='.slice((s.length + 3) % 4); const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const sha = async (u8) => new Uint8Array(await crypto.subtle.digest('SHA-256', u8));
const igualB = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// ---------- CBOR (só o que a WebAuthn usa) ----------
export function cbor(u8) {
  let i = 0;
  const len = (ai) => { if (ai < 24) return ai; if (ai === 24) return u8[i++]; if (ai === 25) { const v = (u8[i] << 8) | u8[i + 1]; i += 2; return v; } if (ai === 26) { const v = ((u8[i] << 24) >>> 0) + (u8[i + 1] << 16) + (u8[i + 2] << 8) + u8[i + 3]; i += 4; return v; } throw new Error('cbor: tamanho'); };
  const item = () => {
    const b = u8[i++], mt = b >> 5, ai = b & 31;
    if (mt === 0) return len(ai);
    if (mt === 1) return -1 - len(ai);
    if (mt === 2) { const n = len(ai), v = u8.slice(i, i + n); i += n; return v; }
    if (mt === 3) { const n = len(ai), v = new TextDecoder().decode(u8.slice(i, i + n)); i += n; return v; }
    if (mt === 4) { const n = len(ai), a = []; for (let k = 0; k < n; k++) a.push(item()); return a; }
    if (mt === 5) { const n = len(ai), m = new Map(); for (let k = 0; k < n; k++) { const key = item(); m.set(key, item()); } return m; }
    if (mt === 7) { if (ai === 20) return false; if (ai === 21) return true; if (ai === 22) return null; }
    throw new Error('cbor: tipo não aceito');
  };
  const v = item(); return { v, fim: i };
}

/** Lê o authenticatorData: hash do site, flags, contador e (no cadastro) a credencial com a chave pública COSE. */
function lerAuthData(ad) {
  if (ad.length < 37) throw erro('Resposta do aparelho inválida.');
  const r = { rpIdHash: ad.slice(0, 32), flags: ad[32], contador: ((ad[33] << 24) >>> 0) + (ad[34] << 16) + (ad[35] << 8) + ad[36] };
  r.up = !!(r.flags & 1); r.uv = !!(r.flags & 4);
  if (r.flags & 64) { const n = (ad[53] << 8) | ad[54]; r.credId = ad.slice(55, 55 + n); const { v } = cbor(ad.slice(55 + n)); r.cose = v; }
  return r;
}
/** Chave COSE → JWK + algoritmo (ES256 ou RS256). */
function coseParaJwk(m) {
  const kty = m.get(1), alg = m.get(3);
  if (kty === 2 && alg === -7 && m.get(-1) === 1) return { alg: -7, jwk: { kty: 'EC', crv: 'P-256', x: b64u(m.get(-2)), y: b64u(m.get(-3)), ext: true } };
  if (kty === 3 && alg === -257) return { alg: -257, jwk: { kty: 'RSA', n: b64u(m.get(-1)), e: b64u(m.get(-2)), alg: 'RS256', ext: true } };
  throw erro('Este aparelho usa um tipo de chave que o Nexum Pay ainda não aceita.');
}
/** Assinatura ECDSA em DER → r||s de 64 bytes (formato da WebCrypto). */
function derParaRaw(der) {
  let i = 2; if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
  const parte = () => { if (der[i++] !== 2) throw new Error('der'); const n = der[i++]; let v = der.slice(i, i + n); i += n; while (v.length > 32 && v[0] === 0) v = v.slice(1); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
  const r = parte(), s = parte(), out = new Uint8Array(64); out.set(r); out.set(s, 32); return out;
}
async function verificarAssinatura(pk, dados, sig) {
  if (pk.alg === -7) { const k = await crypto.subtle.importKey('jwk', pk.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, derParaRaw(sig), dados); }
  const k = await crypto.subtle.importKey('jwk', pk.jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']); return crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, sig, dados);
}

/** Endereços (origens) aceitos e o rpId de cada um. */
function origens() { const l = [APP_URL(), 'https://pay.nexumdp.com.br', ...env('WEBAUTHN_ORIGENS').split(',')].map((x) => { try { return new URL(String(x).trim()).origin; } catch { return ''; } }).filter(Boolean); return [...new Set(l)]; }
function conferirClientData(cd, tipo, desafio) {
  if (cd.type !== tipo) throw erro('Resposta do aparelho inválida.');
  if (cd.challenge !== desafio) throw erro('O pedido venceu. Tente de novo.', 400, 'desafio');
  if (!origens().includes(cd.origin)) throw erro('Endereço não autorizado para a digital ou o rosto.', 400, 'origem');
  return new URL(cd.origin).hostname;
}
async function novoDesafio(dados) { const ch = b64u(crypto.getRandomValues(new Uint8Array(32))); return { desafio: ch, ticket: await assinarSessao({ tipo: 'wa', ch, ...dados }, 5 / 60) }; }
async function lerTicket(t, uso) { const s = await lerSessao(t); if (!s || s.tipo !== 'wa' || s.uso !== uso) throw erro('O pedido venceu. Tente de novo.', 400, 'desafio'); return s; }
const idDoc = async (credIdB64u) => 'pk_' + (await sha256('pk|' + credIdB64u)).slice(0, 40);
const aparelhoDe = (ua = '') => (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Celular Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Computador Windows' : 'Aparelho');
const pubPk = (id, p) => ({ id, aparelho: p.aparelho, criadoEm: p.criadoEm, ultimoUso: p.ultimoUso || null });

/** Quem está logado (CNPJ ou financeiro) e a versão da senha que a chave vai acompanhar. */
async function dono(req) {
  const c = await exigirCliente(req);
  if (c.financeiro) { const f = (await colFin().doc(c.financeiro.id).get()).data() || {}; return { c, m: c.matricula, fin: c.financeiro.id, v: f.versaoSessao || 0, nome: f.email || c.financeiro.email, exibir: `${c.financeiro.nome} · ${c.nome}` }; }
  return { c, m: c.matricula, fin: '', v: c.versaoSessao || 0, nome: docFmt(c.doc) || c.matricula, exibir: c.nome || c.matricula };
}
const doLogin = (o) => (p) => p.ativo !== false && p.matricula === o.m && (p.fin || '') === o.fin;

export const ROTAS_PASSKEY = {
  /** Logado: opções para ativar a digital/rosto neste aparelho. */
  async waRegistrarOpcoes(d, req) {
    const o = await dono(req), ja = (await colPk().where('matricula', '==', o.m).get()).docs.map((x) => x.data()).filter(doLogin(o));
    if (ja.length >= MAX_POR_LOGIN) throw erro(`Já são ${MAX_POR_LOGIN} aparelhos com a digital ou o rosto. Remova um no Perfil para ativar neste.`);
    const userId = b64u((await sha(new TextEncoder().encode(`npay|${o.m}|${o.fin}`))).slice(0, 16));
    const { desafio, ticket } = await novoDesafio({ uso: 'registro', m: o.m, fin: o.fin, v: o.v });
    return { ticket, publicKey: { challenge: desafio, rp: { name: 'NEXUM PAY' }, user: { id: userId, name: o.nome, displayName: texto(o.exibir, 64) },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none',
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
      excludeCredentials: ja.map((p) => ({ type: 'public-key', id: p.credId })) } };
  },

  /** Logado: grava a chave pública do aparelho. {ticket, id, clientDataJSON, attestationObject} */
  async waRegistrar(d, req) {
    const o = await dono(req), t = await lerTicket(d.ticket, 'registro');
    if (t.m !== o.m || (t.fin || '') !== o.fin) throw erro('O pedido venceu. Tente de novo.', 400, 'desafio');
    const cdBytes = deB64u(d.clientDataJSON), cd = JSON.parse(new TextDecoder().decode(cdBytes)), host = conferirClientData(cd, 'webauthn.create', t.ch);
    const att = cbor(deB64u(d.attestationObject)).v, ad = lerAuthData(att.get('authData'));
    if (!igualB(ad.rpIdHash, await sha(new TextEncoder().encode(host)))) throw erro('Endereço não autorizado para a digital ou o rosto.', 400, 'origem');
    if (!ad.up || !ad.uv) throw erro('O aparelho não confirmou a digital, o rosto ou o PIN. Tente de novo.');
    if (!ad.credId || !ad.cose) throw erro('Resposta do aparelho inválida.');
    const credId = b64u(ad.credId), pk = coseParaJwk(ad.cose), id = await idDoc(credId), ref = colPk().doc(id);
    const ex = (await ref.get()).data(); if (ex && ex.ativo !== false && (ex.matricula !== o.m || (ex.fin || '') !== o.fin)) throw erro('Esta chave já está em uso.');
    const p = { credId, alg: pk.alg, jwk: pk.jwk, rpId: host, matricula: o.m, fin: o.fin, v: o.v, contador: ad.contador, aparelho: texto(d.aparelho || aparelhoDe(req.headers.get('User-Agent') || ''), 40), criadoEm: agora(), ultimoUso: null, ativo: true };
    await ref.set(p);
    await registrar('Digital ou rosto ativado', `${o.m}${o.fin ? ' · financeiro' : ''} · ${p.aparelho}`, 'Cliente (app)', o.m);
    return { ok: true, credId, item: pubPk(id, p) };
  },

  /** Sem login: desafio para entrar. {ids:[credId...]} opcional (os que este aparelho conhece). */
  async waDesafio(d) {
    const { desafio, ticket } = await novoDesafio({ uso: 'login' });
    const ids = (Array.isArray(d.ids) ? d.ids : []).map(String).filter((x) => /^[\w-]{16,400}$/.test(x)).slice(0, 10);
    return { ticket, publicKey: { challenge: desafio, timeout: 60000, userVerification: 'required', allowCredentials: ids.map((id) => ({ type: 'public-key', id })) } };
  },

  /** Sem login: confere a assinatura e abre a sessão. {ticket, id, clientDataJSON, authenticatorData, signature, lembrar} */
  async waEntrar(d) {
    const t = await lerTicket(d.ticket, 'login'), credId = String(d.id || '');
    const ref = colPk().doc(await idDoc(credId)), p = (await ref.get()).data();
    if (!p || p.ativo === false || p.credId !== credId) throw erro('Esta digital ou rosto não está mais ativo para o Nexum Pay. Entre com a senha e ative de novo no Perfil.', 401, 'passkeyInativa');
    const cdBytes = deB64u(d.clientDataJSON), cd = JSON.parse(new TextDecoder().decode(cdBytes)), host = conferirClientData(cd, 'webauthn.get', t.ch);
    if (p.usado === t.ch) throw erro('O pedido venceu. Tente de novo.', 400, 'desafio');
    const adBytes = deB64u(d.authenticatorData), ad = lerAuthData(adBytes);
    if (host !== p.rpId || !igualB(ad.rpIdHash, await sha(new TextEncoder().encode(host)))) throw erro('Endereço não autorizado para a digital ou o rosto.', 400, 'origem');
    if (!ad.up || !ad.uv) throw erro('O aparelho não confirmou a digital, o rosto ou o PIN. Tente de novo.');
    const dados = new Uint8Array(adBytes.length + 32); dados.set(adBytes); dados.set(await sha(cdBytes), adBytes.length);
    let ok = false; try { ok = await verificarAssinatura(p, dados, deB64u(d.signature)); } catch { ok = false; }
    if (!ok) throw erro('Não foi possível conferir a digital ou o rosto. Entre com a senha.', 401, 'assinatura');
    if ((p.contador || ad.contador) && ad.contador <= (p.contador || 0)) {
      await ref.set({ ativo: false, removidoEm: agora(), motivo: 'contador repetido (possível cópia da chave)' }, { merge: true });
      throw erro('Por segurança, a digital ou o rosto foi desligado neste aparelho. Entre com a senha e ative de novo.', 401, 'passkeyInativa');
    }
    // conta e versão da senha
    let token, precisaTrocar = false;
    const c = (await C.clientes().doc(p.matricula).get()).data();
    if (!c) throw erro('Entre com a senha.', 401, 'passkeyInativa');
    if (c.situacaoAcesso !== 'LIBERADO') throw erro(c.situacaoAcesso === 'CANCELADO' ? 'O contrato desta empresa foi encerrado.' : 'Seu acesso está bloqueado. Fale com o suporte.', 403, 'acesso');
    if (p.fin) {
      const f = (await colFin().doc(p.fin).get()).data();
      if (!f || f.ativo === false || (f.versaoSessao || 0) !== (p.v || 0)) { await ref.set({ ativo: false, removidoEm: agora(), motivo: 'senha trocada ou acesso removido' }, { merge: true }); throw erro('A senha mudou depois que você ativou a digital ou o rosto. Entre com a senha e ative de novo.', 401, 'passkeyInativa'); }
      token = await tokenFinanceiro({ id: p.fin, matricula: p.matricula, versaoSessao: f.versaoSessao || 0 }, d.lembrar !== false);
      await colFin().doc(p.fin).set({ ultimoAcesso: agora() }, { merge: true });
    } else {
      if ((c.versaoSessao || 0) !== (p.v || 0) || !c.senhaTrocada) { await ref.set({ ativo: false, removidoEm: agora(), motivo: 'senha trocada' }, { merge: true }); throw erro('A senha mudou depois que você ativou a digital ou o rosto. Entre com a senha e ative de novo.', 401, 'passkeyInativa'); }
      token = await assinarSessao({ tipo: 'cliente', m: p.matricula, v: c.versaoSessao || 0 }, d.lembrar !== false ? 24 * 30 : 12);
      await C.clientes().doc(p.matricula).set({ ultimoAcesso: agora(), ultimoLogin: 'digital' }, { merge: true });
    }
    await ref.set({ contador: ad.contador, ultimoUso: agora(), usado: t.ch }, { merge: true });
    return { token, precisaTrocar, liberado: true, papel: p.fin ? 'FINANCEIRO' : 'RESPONSAVEL' };
  },

  /** Logado: aparelhos com a digital/rosto deste login. */
  async waLista(d, req) {
    const o = await dono(req), l = (await colPk().where('matricula', '==', o.m).get()).docs.filter((x) => doLogin(o)(x.data()));
    return { itens: l.map((x) => ({ ...pubPk(x.id, x.data()), credId: x.data().credId })).sort((a, b) => b.criadoEm - a.criadoEm) };
  },
  /** Logado: desliga um aparelho. {id} ou {credId} */
  async waRemover(d, req) {
    const o = await dono(req), id = d.id ? String(d.id) : d.credId ? await idDoc(String(d.credId)) : '';
    const ref = colPk().doc(id), p = (await ref.get()).data();
    if (!p || !doLogin(o)(p)) return { ok: true };
    await ref.set({ ativo: false, removidoEm: agora(), motivo: 'removido pelo cliente' }, { merge: true });
    await registrar('Digital ou rosto desligado', `${o.m}${o.fin ? ' · financeiro' : ''} · ${p.aparelho}`, 'Cliente (app)', o.m);
    return { ok: true };
  },
};
