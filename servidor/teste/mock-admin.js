// Firestore e Auth em memória para testar o servidor sem a nuvem.
const BANCO = globalThis.__BANCO = globalThis.__BANCO || new Map();
let seq = 0; const autoId = () => 'id' + (++seq).toString(36) + Math.random().toString(36).slice(2, 6);
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Date ? v.toISOString() : v))));
const snap = (id, d, ref) => ({ id, exists: d !== undefined, ref, data: () => clone(d) });
const pega = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
class DocRef {
  constructor(col, id) { this.col = col; this.id = id; this.path = col + '/' + id; }
  async get() { return snap(this.id, BANCO.get(this.path), this); }
  async set(d, o = {}) { const at = BANCO.get(this.path), dd = JSON.parse(JSON.stringify(d, (k, v) => (v instanceof Date ? v.toISOString() : v))); BANCO.set(this.path, o.merge && at ? { ...at, ...dd } : dd); }
  async update(d) { if (!BANCO.has(this.path)) throw new Error('not found'); await this.set(d, { merge: true }); }
  async delete() { BANCO.delete(this.path); }
  collection(s) { return new Q(this.path + '/' + s); }
}
class Q {
  constructor(col, f = [], lim = 0, ord = null) { Object.assign(this, { col, f, lim, ord }); }
  doc(id) { return new DocRef(this.col, id || autoId()); }
  async add(d) { const r = this.doc(); await r.set(d); return r; }
  where(c, op, v) { return new Q(this.col, [...this.f, [c, op, v]], this.lim, this.ord); }
  limit(n) { return new Q(this.col, this.f, n, this.ord); }
  orderBy(c, dir = 'asc') { return new Q(this.col, this.f, this.lim, [c, dir]); }
  async get() {
    let ds = [...BANCO.entries()].filter(([k]) => k.startsWith(this.col + '/') && !k.slice(this.col.length + 1).includes('/')).map(([k, v]) => ({ id: k.slice(this.col.length + 1), v }));
    for (const [c, op, val] of this.f) ds = ds.filter(({ v }) => { const x = pega(v, c); return op === '==' ? x === val : op === 'in' ? val.includes(x) : op === '!=' ? x !== val : op === '<' ? x < val : op === '>' ? x > val : op === '<=' ? x <= val : x >= val; });
    if (this.ord) ds.sort((a, b) => (pega(a.v, this.ord[0]) > pega(b.v, this.ord[0]) ? 1 : -1) * (this.ord[1] === 'desc' ? -1 : 1));
    if (this.lim) ds = ds.slice(0, this.lim);
    const docs = ds.map(({ id, v }) => snap(id, clone(v), new DocRef(this.col, id)));
    return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
  }
}
const firestore = {
  collection: (c) => new Q(c),
  async listarSubcolecoes(caminho) { const s = new Set(); for (const k of BANCO.keys()) if (k.startsWith(caminho + '/')) { const r = k.slice(caminho.length + 1).split('/'); if (r.length >= 2) s.add(r[0]); } return [...s]; },
  doc: (p) => { const i = p.lastIndexOf('/'); return new DocRef(p.slice(0, i), p.slice(i + 1)); },
  batch() { const ops = []; return { set: (r, d, o) => ops.push(() => r.set(d, o)), update: (r, d) => ops.push(() => r.update(d)), delete: (r) => ops.push(() => r.delete()), commit: async () => { for (const o of ops) await o(); } }; },
  async runTransaction(fn) { const ops = []; const t = { get: (r) => r.get(), set: (r, d, o) => { ops.push(() => r.set(d, o)); return t; }, update: (r, d) => { ops.push(() => r.update(d)); return t; }, delete: (r) => { ops.push(() => r.delete()); return t; } }; const res = await fn(t); for (const o of ops) await o(); return res; },
};
async function verifyIdToken(tok) { if (!String(tok).startsWith('dono:')) throw new Error('inválido'); const [email, uid = 'u1', at = '1000'] = tok.slice(5).split('|'); return { uid, sub: uid, email, name: 'Dono Teste', auth_time: Number(at) }; }
// contas do Firebase Auth simuladas (27/12): globalThis.__CONTAS = { uid: { email, nome } }; revogações em globalThis.__REVOG
const CONTAS = globalThis.__CONTAS = globalThis.__CONTAS || {};
async function lookupUsers(q) { return Object.entries(CONTAS).filter(([uid, c]) => (q.email ? c.email === q.email : uid === q.uid)).map(([uid, c]) => ({ uid, email: c.email, nome: c.nome || '', ultimoLogin: c.ultimoLogin || 0 })); }
async function revokeRefreshTokens(uid) { (globalThis.__REVOG = globalThis.__REVOG || []).push(uid); return { uid }; }
const admin = { firestore: () => firestore, auth: () => ({ verifyIdToken, lookupUsers, revokeRefreshTokens }) };
export default admin;
export const _interno = { conta: () => ({ private_key: 'chave-de-teste', project_id: 'teste' }) };
