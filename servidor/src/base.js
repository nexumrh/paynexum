// NEXUM PAY — peças comuns do servidor (Cloudflare Worker).
// Banco: Firestore do projeto do NEXUM RH (nexum-30044), sempre pelo servidor (conta de serviço).
// Nenhum dado do Nexum Pay é lido direto pelo navegador: por isso as regras do Firestore não mudam.
import admin, { _interno } from './firebase-rest.js';

export const db = admin.firestore();
export const auth = admin.auth();
export const env = (k, padrao = '') => String(globalThis.process?.env?.[k] ?? padrao);

// ---------- coleções ----------
export const C = {
  clientes: () => db.collection('pay_clientes'),      // id = matrícula (M1234567)
  indice: () => db.collection('pay_indice'),          // id = ORIGEM_idNaOrigem → { matricula }
  faturas: () => db.collection('pay_faturas'),
  chamados: () => db.collection('pay_chamados'),
  notif: () => db.collection('pay_notificacoes'),
  disparos: () => db.collection('pay_disparos'),
  log: () => db.collection('pay_log'),
  notas: () => db.collection('pay_notas'),           // id = fatura → PDF da nota anexada pelo Dono
  config: () => db.collection('pay_config').doc('geral'),
  contador: (k) => db.collection('pay_config').doc('contador_' + k),
  estado: () => db.collection('pay_config').doc('estado'),
};

export const ORIGENS = {
  NEXUMCELL: { nome: 'NexumCell', cor: '#7C3AED' },
  NEXUM_RH: { nome: 'NEXUM RH', cor: '#1F7BFF' },
  DATACON: { nome: 'DATACON', cor: '#0EA5E9' },
  AVULSO: { nome: 'Avulso', cor: '#64748B' },
};

// ---------- erros e respostas ----------
export const erro = (msg, status = 400, codigo) => Object.assign(new Error(msg), { status, codigo });
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-NexumPay-Ts, X-NexumPay-Assinatura' };
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });

// ---------- datas (horário de Brasília) ----------
const BRT = 3 * 3600e3;
export const agora = () => Date.now();
export const hoje = () => new Date(Date.now() - BRT).toISOString().slice(0, 10);
export const horaBrt = () => new Date(Date.now() - BRT).getUTCHours();
export const addDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const difDias = (a, b) => Math.round((new Date(a + 'T12:00:00Z') - new Date(b + 'T12:00:00Z')) / 864e5); // a - b
export const competencia = (iso) => String(iso || hoje()).slice(0, 7);
export const addMeses = (comp, n) => { const [a, m] = comp.split('-').map(Number), d = new Date(Date.UTC(a, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
export function vencimentoDe(comp, dia) {
  const [a, m] = comp.split('-').map(Number), ult = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${comp}-${String(Math.min(Math.max(1, dia || 10), ult)).padStart(2, '0')}`;
}
export const dataBr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeComp = (comp) => { const [a, m] = String(comp).split('-').map(Number); return `${MESES[m - 1] || ''}/${a}`; };

// ---------- textos e números ----------
export const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
export const brl = (v) => 'R$ ' + r2(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const soD = (s) => String(s || '').replace(/\D/g, '');
export const texto = (s, n = 200) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
export const primeiro = (n) => String(n || '').trim().split(/\s+/)[0] || '';
export const docFmt = (d) => { d = soD(d); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : d; };
export const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || ''));
export const telWa = (t) => { const d = soD(t); return d.length >= 10 && d.length <= 11 ? '55' + d : d.length >= 12 ? d : ''; };

// ---------- matrícula (M + 7 números, igual à do DATACON) ----------
export const ehMatricula = (s) => /^M\d{7}$/.test(String(s || '').trim().toUpperCase());
export const normMatricula = (s) => { const t = String(s || '').trim().toUpperCase().replace(/\s/g, ''); return /^\d{7}$/.test(t) ? 'M' + t : t; };
export async function novaMatricula() {
  for (let i = 0; i < 20; i++) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] % 9000000 + 1000000, m = 'M' + n;
    if (!(await C.clientes().doc(m).get()).exists) return m;
  }
  throw erro('Não foi possível gerar a matrícula. Tente de novo.', 500);
}

// ---------- senha (PBKDF2) ----------
export const SENHA_INICIAL = '123456';
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function hashSenha(senha, sal) {
  sal = sal || hex(crypto.getRandomValues(new Uint8Array(16)));
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(senha)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 100000 }, k, 256);
  return { sal, hash: hex(bits) };
}
// ---------- senha de primeiro acesso (provisória) ----------
// Aleatória para cada empresa e para cada liberação. Não fica gravada em lugar nenhum: o banco guarda só o hash
// (PBKDF2) e o número da emissão; o servidor recalcula a senha a partir de um segredo dele (HMAC da matrícula + emissão)
// quando precisa reenviar o mesmo e-mail ou mostrar ao administrador da empresa no NEXUM RH. Vale por 7 dias e só até
// a pessoa criar a própria senha. Liberar de novo (ou "Gerar nova senha") faz uma emissão nova e a anterior deixa de valer.
export const PROVISORIA_DIAS = 7;
const ALFA_SENHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
let _kProv = null;
async function chaveProvisoria() {
  if (_kProv) return _kProv;
  const s = await sha256('nexum-pay|senha-provisoria|' + (env('SESSAO_SEGREDO') || _interno.conta().private_key));
  _kProv = await crypto.subtle.importKey('raw', new TextEncoder().encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return _kProv;
}
export async function calcularProvisoria(m, n) {
  const b = new Uint8Array(await crypto.subtle.sign('HMAC', await chaveProvisoria(), new TextEncoder().encode(`${m}|${n}`)));
  const c = [...b.slice(0, 8)].map((x) => ALFA_SENHA[x % ALFA_SENHA.length]).join('');
  return c.slice(0, 4) + '-' + c.slice(4);
}
/** Faz uma emissão nova da senha de primeiro acesso: grava só o hash. Devolve a senha (para o e-mail) e os campos gravados. */
export async function emitirProvisoria(m, c = {}) {
  const n = (Number(c.provisoriaN) || 0) + 1, senha = await calcularProvisoria(m, n), s = await hashSenha(senha);
  const campos = { senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: false, provisoriaN: n, provisoriaEm: agora(), provisoriaExpira: agora() + PROVISORIA_DIAS * 864e5, versaoSessao: (c.versaoSessao || 0) + 1, falhas: 0, bloqueadoAte: 0 };
  await C.clientes().doc(m).set(campos, { merge: true });
  return { senha, ...campos };
}
/** Senha de primeiro acesso que ainda vale (ou '' se a pessoa já criou a dela, se venceu ou se não foi emitida). */
export async function provisoriaAtual(m, c) {
  if (!c || c.senhaTrocada || !c.provisoriaN || !(c.provisoriaExpira > agora())) return '';
  const senha = await calcularProvisoria(m, c.provisoriaN), { hash } = await hashSenha(senha, c.senhaSal);
  return igual(hash, c.senhaHash) ? senha : '';
}
/** Senha impossível de adivinhar para contas novas que ainda não foram liberadas (ninguém sabe, nem o servidor). */
export async function hashSenhaTrancada() { return hashSenha(hex(crypto.getRandomValues(new Uint8Array(24)))); }

export function igual(a, b) { a = String(a); b = String(b); let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }
export async function sha256(t) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t)))); }

// ---------- sessão do cliente (token assinado pelo servidor) ----------
let _seg = null;
async function segredo() {
  if (_seg) return _seg;
  const s = env('SESSAO_SEGREDO') || (await sha256('nexum-pay|' + _interno.conta().private_key));
  _seg = await crypto.subtle.importKey('raw', new TextEncoder().encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return _seg;
}
const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))));
export async function assinarSessao(dados, horas = 12) {
  const corpo = b64u(JSON.stringify({ ...dados, exp: Date.now() + horas * 3600e3 }));
  return corpo + '.' + hex(await crypto.subtle.sign('HMAC', await segredo(), new TextEncoder().encode(corpo)));
}
export async function lerSessao(tok) {
  const [corpo, ass] = String(tok || '').split('.');
  if (!corpo || !ass) return null;
  const esperado = hex(await crypto.subtle.sign('HMAC', await segredo(), new TextEncoder().encode(corpo)));
  if (!igual(esperado, ass)) return null;
  try { const d = JSON.parse(deB64u(corpo)); return d.exp > Date.now() ? d : null; } catch { return null; }
}

/** Ganchos preenchidos por outros módulos (financeiro.js: sessão do login do financeiro). */
export const ganchos = {};
/** Cliente logado (Authorization: Bearer <token da sessão>). liberado=false → só o suporte. */
export async function exigirCliente(req, { soLiberado = true } = {}) {
  const s = await lerSessao((req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!s || s.tipo !== 'cliente') throw erro('Sua sessão terminou. Entre de novo com o CNPJ da empresa.', 401, 'sessao');
  if (s.fin) { if (!ganchos.financeiro) throw erro('Sua sessão terminou. Entre de novo.', 401, 'sessao'); return ganchos.financeiro(s, { soLiberado }); } // login do financeiro (financeiro.js)
  const snap = await C.clientes().doc(s.m).get(), c = snap.data();
  if (!c || (c.versaoSessao || 0) !== (s.v || 0)) throw erro('Sua sessão terminou. Entre de novo com o CNPJ da empresa.', 401, 'sessao');
  if (soLiberado && c.situacaoAcesso !== 'LIBERADO') throw erro(c.situacaoAcesso === 'CANCELADO' ? 'O contrato desta empresa foi encerrado. O termo e a cobrança final foram enviados por e-mail.' : c.situacaoAcesso === 'BLOQUEADO' ? 'Seu acesso está bloqueado. Fale com o suporte.' : 'Seu acesso ainda não foi liberado. Fale com o suporte.', 403, 'acesso');
  if (soLiberado && !c.senhaTrocada) throw erro('Crie a sua senha para continuar.', 403, 'trocarSenha');
  return { matricula: snap.id, ...c };
}

/** Dono do Nexum Pay: login do Firebase (NEXUM) com e-mail autorizado. */
/** Rotas que a equipe do CRM NEXUM pode usar (Atendimento Nexum Pay). */
export const ROTAS_EQUIPE_CRM = ['eu', 'chamados', 'chamado', 'responder', 'cliente', 'acesso', 'documentos', 'recibo', 'notaPdf'];
export async function exigirDono(req, rota = '') {
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  let t; try { t = await auth.verifyIdToken(tok); } catch { throw erro('Entre de novo no Portal do Dono.', 401, 'sessao'); }
  const email = String(t.email || '').toLowerCase(), cfg = await config();
  const donos = [...env('DONO_EMAIL').split(','), ...(cfg.equipe || []).filter((e) => e.ativo !== false).map((e) => e.email)].map((e) => String(e).trim().toLowerCase()).filter(Boolean);
  if (!email) throw erro('Entre de novo.', 401, 'sessao');
  if (!donos.includes(email)) {
    // equipe do CRM NEXUM (plataforma/equipe): só o Atendimento Nexum Pay (conversas e ficha do cliente)
    const m = ((await db.collection('plataforma').doc('equipe').get()).data()?.membros || {})[email];
    if (m && m.ativo !== false && ROTAS_EQUIPE_CRM.includes(rota)) return { uid: t.uid, email, nome: m.nome || email.split('@')[0], papel: 'CRM_' + String(m.papel || 'equipe').toUpperCase() };
    throw erro('Este e-mail não tem acesso ao Portal do Dono do Nexum Pay.', 403, 'semAcesso');
  }
  const membro = (cfg.equipe || []).find((e) => String(e.email).toLowerCase() === email);
  return { uid: t.uid, email, nome: membro?.nome || t.name || email.split('@')[0], papel: membro ? membro.papel || 'EQUIPE' : 'DONO' };
}

// ---------- configuração ----------
export const CONFIG_PADRAO = {
  empresa: { nome: 'NEXUM', razao: '', cnpj: '', endereco: '', cidade: 'Foz do Iguaçu', uf: 'PR', email: '', telefone: '', site: 'https://pay.nexumdp.com.br' },
  cobranca: { tipo: 'UNDEFINED', multa: 2, juros: 1, desconto: 0, diaPadrao: 10, gerarDiasAntes: 10, boletoAuto: true, mesesCarne: 12 },
  regua: { ligada: true, hora: 9, antes: [5, 1, 0], depois: [1, 3, 5, 10, 15, 30], email: true, whatsapp: true, avisarOrigemDias: 1 },
  textos: {
    lembrete: 'Olá, {nome}! Sua mensalidade do {sistema} de {competencia} ({valor}) vence em {vencimento}. Pague pelo Nexum Pay com PIX, boleto ou cartão: {link}',
    vence_hoje: 'Olá, {nome}! Sua mensalidade do {sistema} ({valor}) vence HOJE. Pague agora pelo Nexum Pay: {link}',
    atraso: 'Olá, {nome}. Não identificamos o pagamento da mensalidade do {sistema} que venceu em {vencimento} ({valor}). Regularize pelo Nexum Pay para evitar o bloqueio: {link}',
    pago: 'Pagamento confirmado! Recebemos {valor} da mensalidade do {sistema} de {competencia}. O recibo foi enviado para o seu e-mail. Obrigado!',
    acesso: 'Olá, {nome}! Seu acesso ao Nexum Pay foi liberado. Matrícula: {matricula} · senha de primeiro acesso: {senha} (vale até {validade}; no primeiro acesso você cria a sua). Entre em {link}',
  },
  nfse: { avisarCliente: true, ligada: false, descricao: 'Licença de uso de software (SaaS) — mensalidade', codigoServico: '', nomeServico: '', iss: 0 },
  suporte: { robo: true, ia: true, prazoHoras: 24, saudacao: 'Olá, {nome}! Sou a BIA, assistente do NEXUM PAY. Escolha uma opção abaixo ou escreva a sua dúvida.', encerrar: 'Atendimento encerrado. Obrigado por falar com o Nexum Pay!' },
  origens: { NEXUMCELL: { cobrar: false }, NEXUM_RH: { cobrar: true, ligada: true }, DATACON: { cobrar: false } },
  ia: { modelo: 'openai/gpt-oss-120b' },
  manutencao: { NEXUM_PAY: { ativo: false, mensagem: '', previsao: '' }, NEXUM_RH: { ativo: false, mensagem: '', previsao: '' }, DATACON: { ativo: false, mensagem: '', previsao: '' } },
  equipe: [],
  // liberação automática: quem tem vínculo confirmado no cadastro do próprio sistema (empresa ativa, CNPJ/CPF válido e
  // o e-mail do cadastro dela) é liberado na hora e recebe o acesso por e-mail; quem não tem fica aguardando a sua liberação
  liberacaoAuto: { ligada: true },
  // cancelamento de contrato (multa, boleto, termo): ver src/cancelamento.js
  cancelamento: { pctMulta: 100, vencimentoDias: 5, testeDias: 7, permanenciaMeses: 12, vigencia: '', versaoRh: '2.0', suporteEmail: '' },
  // aviso da mensalidade na tela inicial do NEXUM RH (ver src/cobranca-rh.js)
  avisoRh: { ligado: true, diasAntes: 5 },
  // campanha de pontualidade: desligada até a NEXUM escolher o prêmio no Portal do Dono
  // Cliente Ouro: desconto por pagar em dia (ver src/cliente-ouro.js). Vem desligado; tudo muda no Portal do Dono.
  clienteOuro: { ligado: false },
  campanhaPontual: { ligada: false, titulo: 'Cliente pontual NEXUM', texto: 'Pague a mensalidade até o vencimento e ganhe um presente da NEXUM.', premio: 'Selo Cliente Pontual no NEXUM RH', regra: 'Vale para mensalidades pagas até a data de vencimento.', minimoMeses: 3 },
};
let _cfg = null;
export async function config(forcar = false) {
  if (!forcar && _cfg && Date.now() - _cfg.em < 60e3) return _cfg.d;
  const d = (await C.config().get()).data() || {};
  const m = (a, b) => ({ ...a, ...(b || {}) });
  const cfg = { ...CONFIG_PADRAO, ...d, empresa: m(CONFIG_PADRAO.empresa, d.empresa), cobranca: m(CONFIG_PADRAO.cobranca, d.cobranca), cancelamento: m(CONFIG_PADRAO.cancelamento, d.cancelamento), regua: m(CONFIG_PADRAO.regua, d.regua), textos: m(CONFIG_PADRAO.textos, d.textos), nfse: m(CONFIG_PADRAO.nfse, d.nfse), suporte: m(CONFIG_PADRAO.suporte, d.suporte), ia: m(CONFIG_PADRAO.ia, d.ia), liberacaoAuto: m(CONFIG_PADRAO.liberacaoAuto, d.liberacaoAuto), avisoRh: m(CONFIG_PADRAO.avisoRh, d.avisoRh), campanhaPontual: m(CONFIG_PADRAO.campanhaPontual, d.campanhaPontual), clienteOuro: m(CONFIG_PADRAO.clienteOuro, d.clienteOuro),
    origens: Object.fromEntries(Object.keys(CONFIG_PADRAO.origens).map((k) => [k, m(CONFIG_PADRAO.origens[k], d.origens?.[k])])),
    manutencao: Object.fromEntries(Object.keys(CONFIG_PADRAO.manutencao).map((k) => [k, m(CONFIG_PADRAO.manutencao[k], d.manutencao?.[k])])) };
  _cfg = { em: Date.now(), d: cfg };
  return cfg;
}
export const limparCacheConfig = () => { _cfg = null; };

// ---------- registros ----------
export async function registrar(acao, det, por = 'Sistema', alvo = '') {
  await C.log().add({ em: agora(), acao, det: texto(det, 400), por, alvo }).catch(() => null);
}
/** Notificação no painel do dono (sino). */
export async function notificarDono(tipo, titulo, textoN, ref = {}) {
  await C.notif().add({ em: agora(), tipo, titulo: texto(titulo, 120), texto: texto(textoN, 400), lida: false, ...ref }).catch(() => null);
}
export async function proximoNumero(chave, prefixo) {
  const ref = C.contador(chave);
  const n = await db.runTransaction(async (tx) => { const s = await tx.get(ref), v = (Number(s.data()?.n) || 0) + 1; tx.set(ref, { n: v }); return v; });
  return `${prefixo}${new Date().getFullYear()}.${String(n).padStart(6, '0')}`;
}
export const APP_URL = () => env('APP_URL', 'https://pay.nexumdp.com.br');
