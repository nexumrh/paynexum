// Teste das novidades do app de 27/12/2026: cartão sem susto, acesso do financeiro, digital/rosto (WebAuthn) e falha de pagamento.
// node teste/build-teste.mjs && node teste/servir.mjs   (em outro terminal) e depois: node teste/cenario-app-27dez.mjs
import { webcrypto as wc } from 'crypto';
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test', ORIGEM = 'http://localhost:8788';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status, codigo: j.codigo, ajuda: j.ajuda, avisado: j.avisado }); return j; }
const falha = async (p) => { try { await p; return null; } catch (e) { return e; } };
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
const log = async () => (await (await fetch(B + '/__log')).json());
const banco = async (col) => (await (await fetch(B + '/__banco?p=' + encodeURIComponent(col))).json());
async function senhaDoEmail(para) { const l = (await log()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }

await dono('liberacaoAuto', { ligada: false });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica'));
await dono('acesso', { acao: 'liberar', matriculas: [rh.matricula] });
await dono('gerarCarne', { matricula: rh.matricula, meses: 2 }).catch(() => null);
const SP = await senhaDoEmail('rh@bemviver.test');
let T = 'Bearer ' + (await api('/api/entrar', { matricula: rh.matricula, senha: SP })).token;
T = 'Bearer ' + (await api('/api/trocarSenha', { atual: SP, nova: 'NexumForte9' }, T)).token;
let eu = await api('/api/eu', {}, T);
ok(eu.papel === 'RESPONSAVEL', 'eu mostra o papel do responsável');
let fat = (eu.faturas || []).find((f) => f.situacao === 'ABERTA');
if (!fat) { await dono('gerarMes', {}); eu = await api('/api/eu', {}, T); fat = (eu.faturas || []).find((f) => f.situacao === 'ABERTA'); }
ok(!!fat, 'há fatura em aberto para os testes');

// ---------- 3. cartão sem susto ----------
const hj = new Date(Date.now() - 3 * 3600e3), mes = String(hj.getUTCMonth() + 1).padStart(2, '0'), ano = String(hj.getUTCFullYear());
const titular = { nome: 'Ana Souza', cpfCnpj: '12345678909', email: 'ana@bemviver.test', telefone: '45999990000', cep: '85851000', numeroEndereco: '100' };
await api('/api/cartaoSalvar', { cartao: { numero: '4111 1111 1111 1111', nome: 'ANA SOUZA', mes, ano, cvv: '123' }, titular, debitoAuto: true }, T);
let pg = await api('/api/pagamentos', {}, T);
ok(pg.cartaoValidade && pg.cartaoValidade.situacao === 'vence' && pg.cartaoValidade.dias <= 15, 'Pagamento mostra que o cartão vence em até 15 dias');
let av = await api('/api/avisosPagamento', {}, T);
ok(av.cartoes.length === 1 && av.cartoes[0].ultimos4 === '1111' && av.cartoes[0].debitoAuto === true, 'avisosPagamento traz o cartão vencendo, com o final e o débito automático');
ok(!JSON.stringify(av).includes('tok_'), 'o aviso não leva o token do cartão');
await dono('rotinas');
let em = (await log()).filter((x) => x[0] === 'brevo' && /cartão (vai vencer|venceu)/i.test(x[1]));
ok(em.length === 1 && em[0][3].includes('rh@bemviver.test') && /cartao=1/.test(em[0][4]), 'rotina manda 1 e-mail com o link para trocar o cartão');
await dono('rotinas');
em = (await log()).filter((x) => x[0] === 'brevo' && /cartão (vai vencer|venceu)/i.test(x[1]));
ok(em.length === 1, 'não repete o e-mail para o mesmo cartão');
await api('/api/cartaoSalvar', { cartao: { numero: '5555 5555 5555 4444', nome: 'ANA SOUZA', mes: '08', ano: String(+ano + 3), cvv: '123' }, titular }, T);
av = await api('/api/avisosPagamento', {}, T);
ok(av.cartoes.length === 0, 'depois de trocar o cartão o aviso some');

// ---------- 21. falha no pagamento vira ajuda ----------
const e1 = await falha(api('/api/pagarCartao', { id: fat.id, cartao: { numero: '4111111111111111', nome: 'RECUSADO', mes: '12', ano: String(+ano + 2), cvv: '123' }, titular }, T));
ok(e1 && e1.status === 402 && e1.ajuda === 'recusado' && e1.avisado === true, 'cartão recusado volta com o código de ajuda e o aviso à equipe');
let fs = await banco('pay_falhas');
ok(fs.some((x) => x.tipo === 'CARTAO' && x.categoria === 'RECUSADO' && x.matricula === rh.matricula), 'a falha fica gravada em pay_falhas (registro do Portal do Dono)');
ok(!JSON.stringify(fs).includes('4111111111111111'), 'a falha não guarda o número do cartão');
const avisos = async () => (await banco('pay_notificacoes')).filter((n) => n.tipo === 'FALHA_PAGAMENTO');
let nts = await avisos();
ok(nts.length === 1 && nts[0].matricula === rh.matricula && nts[0].fatura === fat.id, 'a equipe recebe o aviso no sino, com a empresa e a fatura');
await falha(api('/api/pagarCartao', { id: fat.id, cartao: { numero: '4111111111111111', nome: 'RECUSADO', mes: '12', ano: String(+ano + 2), cvv: '123' }, titular }, T));
ok((await avisos()).length === 1, 'a mesma falha de novo não repete o aviso (6 horas)');
const e2 = await falha(api('/api/pagarCartao', { id: fat.id, cartao: { numero: '4111111111111112', nome: 'ANA', mes: '12', ano: String(+ano + 2), cvv: '123' }, titular }, T));
ok(e2 && e2.status === 400 && !e2.ajuda && (await avisos()).length === 1, 'número digitado errado não avisa a equipe');
const lf = await dono('falhas', { dias: 7 });
ok(lf.itens.some((x) => x.categoria === 'RECUSADO'), 'Portal do Dono lista a falha');

// ---------- 15. acesso do financeiro ----------
const cr = await api('/api/financeiros', { acao: 'criar', nome: 'Bruno Financeiro', email: 'Financeiro@BemViver.test' }, T);
ok(cr.senha && cr.item.email === 'financeiro@bemviver.test' && cr.item.senhaCriada === false, 'responsável cria o acesso do financeiro e vê a senha de primeiro acesso');
ok((await log()).some((x) => x[0] === 'brevo' && /financeiro/.test(x[1]) && x[3] === 'financeiro@bemviver.test'), 'a senha vai por e-mail para o financeiro');
ok((await falha(api('/api/financeiros', { acao: 'criar', nome: 'De novo', email: 'financeiro@bemviver.test' }, T)))?.status === 400, 'não deixa repetir o mesmo e-mail');
ok((await falha(api('/api/entrar', { matricula: 'financeiro@bemviver.test', senha: 'errada' })))?.status === 401, 'senha errada não entra');
let F = 'Bearer ' + (await api('/api/entrar', { matricula: 'financeiro@bemviver.test', senha: cr.senha })).token;
let euF = await api('/api/eu', {}, F);
ok(euF.precisaTrocar === true && euF.papel === 'FINANCEIRO', 'financeiro entra e o app pede para criar a senha');
ok((await falha(api('/api/pagar', { id: fat.id }, F)))?.codigo === 'trocarSenha', 'antes de criar a senha não paga');
F = 'Bearer ' + (await api('/api/trocarSenha', { atual: cr.senha, nova: 'Financeiro42' }, F)).token;
euF = await api('/api/eu', {}, F);
ok(euF.papel === 'FINANCEIRO' && euF.financeiro?.email === 'financeiro@bemviver.test' && euF.faturas?.length > 0, 'financeiro vê as faturas da empresa');
ok(!!(await api('/api/pagar', { id: fat.id }, F)).fatura, 'financeiro gera o PIX/boleto da fatura');
ok(!!(await api('/api/carne', {}, F)).parcelas, 'financeiro abre o carnê');
for (const r of ['fidelidade', 'cancelamento', 'financeiros', 'ofertas']) ok((await falha(api('/api/' + r, { acao: 'ver' }, F)))?.codigo === 'papel', `financeiro não usa "${r}" (contrato)`);
ok((await falha(api('/api/rotaQueAindaNaoExiste', {}, F)))?.status === 404, 'rota inexistente continua 404');
await api('/api/trocarSenha', { atual: 'NexumForte9', nova: 'NexumForte10' }, T).then((r) => { T = 'Bearer ' + r.token; });
ok(!!(await api('/api/eu', {}, F)).faturas, 'responsável trocar a senha não derruba o financeiro');
ok((await api('/api/entrar', { matricula: rh.matricula, senha: 'NexumForte10' })).token, 'o login do CNPJ continua igual');
// esqueci a senha do financeiro
await api('/api/esqueci', { matricula: 'financeiro@bemviver.test' });
const cod = ((await log()).filter((x) => x[0] === 'brevo' && /Código/.test(x[1]) && x[3] === 'financeiro@bemviver.test').at(-1)?.[4] || '').match(/>(\d{6})</)?.[1];
ok(!!cod, 'Esqueci a senha manda o código para o e-mail do financeiro');
await api('/api/redefinir', { matricula: 'financeiro@bemviver.test', codigo: cod, nova: 'Financeiro77' });
ok((await falha(api('/api/eu', {}, F)))?.status === 401, 'senha nova derruba a sessão antiga do financeiro');
F = 'Bearer ' + (await api('/api/entrar', { matricula: 'financeiro@bemviver.test', senha: 'Financeiro77', lembrar: true })).token;
ok(!!(await api('/api/eu', {}, F)).faturas, 'entra com a senha nova');

// ---------- 19. digital ou rosto (WebAuthn) ----------
const b64u = (u) => Buffer.from(u).toString('base64url'), sha = async (u) => new Uint8Array(await wc.subtle.digest('SHA-256', u));
const enc = (v) => { // CBOR mínimo
  const cab = (mt, n) => n < 24 ? [mt << 5 | n] : n < 256 ? [mt << 5 | 24, n] : [mt << 5 | 25, n >> 8, n & 255];
  if (typeof v === 'number') return Uint8Array.from(v >= 0 ? cab(0, v) : cab(1, -1 - v));
  if (typeof v === 'string') { const b = new TextEncoder().encode(v); return Uint8Array.from([...cab(3, b.length), ...b]); }
  if (v instanceof Uint8Array) return Uint8Array.from([...cab(2, v.length), ...v]);
  if (v instanceof Map) { const p = [...cab(5, v.size)]; for (const [k, x] of v) p.push(...enc(k), ...enc(x)); return Uint8Array.from(p); }
};
const rawParaDer = (raw) => { const i = (b) => { let x = [...b]; while (x.length > 1 && x[0] === 0 && !(x[1] & 0x80)) x.shift(); if (x[0] & 0x80) x.unshift(0); return [2, x.length, ...x]; }; const r = i(raw.slice(0, 32)), s = i(raw.slice(32)); return Uint8Array.from([0x30, r.length + s.length, ...r, ...s]); };
async function aparelho() {
  const k = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), jwk = await wc.subtle.exportKey('jwk', k.publicKey);
  return { k, jwk, credId: wc.getRandomValues(new Uint8Array(32)), cont: 0 };
}
async function registrar(ap, tok, origem = ORIGEM) {
  const op = await api('/api/waRegistrarOpcoes', {}, tok);
  const cd = new TextEncoder().encode(JSON.stringify({ type: 'webauthn.create', challenge: op.publicKey.challenge, origin: origem }));
  const cose = new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(ap.jwk.x, 'base64url')], [-3, Buffer.from(ap.jwk.y, 'base64url')]]);
  const rp = await sha(new TextEncoder().encode(new URL(origem).hostname)), coseB = enc(new Map([...cose].map(([a, b]) => [a, b instanceof Buffer ? new Uint8Array(b) : b])));
  const ad = Uint8Array.from([...rp, 0x45, 0, 0, 0, 0, ...new Uint8Array(16), 0, 32, ...ap.credId, ...coseB]);
  const att = enc(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', ad]]));
  return api('/api/waRegistrar', { ticket: op.ticket, id: b64u(ap.credId), clientDataJSON: b64u(cd), attestationObject: b64u(att), aparelho: 'Celular de teste' }, tok);
}
async function entrar(ap, { origem = ORIGEM, mesmoTicket = null, contador } = {}) {
  const op = mesmoTicket || await api('/api/waDesafio', { ids: [b64u(ap.credId)] });
  const cd = new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge: op.publicKey.challenge, origin: origem }));
  ap.cont = contador ?? ap.cont + 1;
  const rp = await sha(new TextEncoder().encode(new URL(origem).hostname)), c = ap.cont;
  const ad = Uint8Array.from([...rp, 0x05, (c >>> 24) & 255, (c >> 16) & 255, (c >> 8) & 255, c & 255]);
  const dados = Uint8Array.from([...ad, ...(await sha(cd))]), sig = rawParaDer(new Uint8Array(await wc.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ap.k.privateKey, dados)));
  return { op, r: await api('/api/waEntrar', { ticket: op.ticket, id: b64u(ap.credId), clientDataJSON: b64u(cd), authenticatorData: b64u(ad), signature: b64u(sig) }) };
}
const ap1 = await aparelho();
const reg = await registrar(ap1, T);
ok(reg.ok && reg.credId === b64u(ap1.credId), 'responsável ativa a digital ou o rosto neste aparelho');
const pk = (await banco('pay_passkeys'))[0];
ok(pk && pk.jwk?.kty === 'EC' && !pk.jwk.d && !('biometria' in pk), 'o servidor guarda só a chave pública (nada de biometria)');
const { op: op1, r: e3 } = await entrar(ap1);
ok(!!e3.token && e3.papel === 'RESPONSAVEL', 'entra com a digital ou o rosto, sem senha');
ok((await api('/api/eu', {}, 'Bearer ' + e3.token)).cliente.matricula === rh.matricula, 'a sessão aberta pela digital é da empresa certa');
ok((await falha(entrar(ap1, { mesmoTicket: op1 })))?.codigo === 'desafio', 'o mesmo desafio não vale duas vezes');
ok((await falha(entrar(ap1, { origem: 'https://golpe.test' })))?.codigo === 'origem', 'endereço de outro site é recusado');
const ap2 = await aparelho(); ap2.credId = ap1.credId; // chave falsa com o mesmo id
ok((await falha(entrar(ap2)))?.codigo === 'assinatura', 'assinatura de outra chave é recusada');
ok((await api('/api/waLista', {}, T)).itens.length === 1, 'Perfil lista o aparelho ativo');
ok((await falha(entrar(ap1, { contador: 1 })))?.codigo === 'passkeyInativa', 'contador repetido desliga a chave (possível cópia)');
await registrar(ap1, T).catch(() => null);
const ap3 = await aparelho(); await registrar(ap3, T);
ok(!!(await entrar(ap3)).r.token, 'ativa de novo em outro aparelho');
await api('/api/trocarSenha', { atual: 'NexumForte10', nova: 'NexumForte11' }, T).then((r) => { T = 'Bearer ' + r.token; });
ok((await falha(entrar(ap3)))?.codigo === 'passkeyInativa', 'depois de trocar a senha a digital pede a senha de novo');
const ap4 = await aparelho(); await registrar(ap4, F);
const e4 = (await entrar(ap4)).r;
ok(e4.papel === 'FINANCEIRO' && (await api('/api/eu', {}, 'Bearer ' + e4.token)).papel === 'FINANCEIRO', 'o financeiro também entra com a digital, e continua só financeiro');
await api('/api/waRemover', { credId: b64u(ap4.credId) }, F);
ok((await falha(entrar(ap4)))?.codigo === 'passkeyInativa', 'desligar no Perfil impede a entrada por aquele aparelho');
const ap5 = await aparelho(); await registrar(ap5, F);
const fid = (await api('/api/financeiros', { acao: 'listar' }, T)).itens[0].id;
await api('/api/financeiros', { acao: 'remover', id: fid }, T);
ok((await falha(api('/api/eu', {}, F)))?.status === 401, 'remover o financeiro derruba a sessão dele');
ok((await falha(entrar(ap5)))?.codigo === 'passkeyInativa', 'e desliga a digital dele');
ok((await falha(api('/api/entrar', { matricula: 'financeiro@bemviver.test', senha: 'Financeiro77' })))?.status === 401, 'e o e-mail dele não entra mais');
const s = await (await fetch(B + '/saude')).json(); ok(s.appCliente === 'APP-27-dez', '/saude mostra appCliente APP-27-dez');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
