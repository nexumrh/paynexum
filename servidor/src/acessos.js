// Liberação do acesso ao Nexum Pay: senha de primeiro acesso aleatória, envio por e-mail (e WhatsApp),
// aviso para o administrador da empresa dentro do NEXUM RH e liberação automática de quem tem vínculo confirmado.
import { db, C, erro, config, agora, hoje, soD, emailOk, texto, dataBr, docFmt, registrar, notificarDono, ORIGENS, APP_URL, emitirProvisoria, provisoriaAtual, PROVISORIA_DIAS } from './base.js';
import { enviarEmail, htmlEmail, enviarWhatsapp, preencher, registrarDisparo } from './mensagens.js';

// ---------------------------------------------------------------- CPF / CNPJ
export function docValido(d) {
  d = soD(d);
  if (d.length === 11) {
    if (/^(\d)\1+$/.test(d)) return false;
    const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return dv(9) === +d[9] && dv(10) === +d[10];
  }
  if (d.length === 14) {
    if (/^(\d)\1+$/.test(d)) return false;
    const dv = (n) => { const p = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = p.reduce((a, x, i) => a + x * +d[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
    return dv(12) === +d[12] && dv(13) === +d[13];
  }
  return false;
}

// ---------------------------------------------------------------- NEXUM RH: empresa e administradores
const minus = (e) => String(e || '').trim().toLowerCase();
export async function adminsRh(tid) {
  const s = await db.collection('users').where('tenantId', '==', String(tid)).get();
  return s.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((u) => u.tipo === 'rh' && u.role === 'admin' && u.ativo === true && emailOk(u.email));
}
function dataIso(v) { if (!v) return ''; if (typeof v === 'string') return v.slice(0, 10); if (v.toDate) return v.toDate().toISOString().slice(0, 10); if (v instanceof Date) return v.toISOString().slice(0, 10); return ''; }

/** Para onde vai o e-mail do acesso: e-mail do cadastro da empresa + e-mails dos administradores (NEXUM RH). */
export async function destinatarios(c) {
  const l = [c.email];
  if (c.origem === 'NEXUM_RH' && c.origemId) for (const a of await adminsRh(c.origemId).catch(() => [])) l.push(a.email);
  return [...new Set(l.map(minus).filter(emailOk))].slice(0, 6);
}

// ---------------------------------------------------------------- vínculo (liberação automática)
const SITUACAO_RUIM = /TESTE|TRIAL|BLOQ|SUSP|CANCEL|INATIV|EXCLU/i;
/** Confere no cadastro do próprio sistema se o cliente tem vínculo: devolve { ok, vinculo } ou { ok:false, motivo }. */
export async function conferirVinculo(c) {
  const sis = ORIGENS[c.origem]?.nome || c.origem, nao = (motivo) => ({ ok: false, motivo });
  if (!['NEXUMCELL', 'NEXUM_RH', 'DATACON'].includes(c.origem) || !c.origemId) return nao('cliente avulso (sem sistema de origem)');
  if (!docValido(c.doc)) return nao('CPF/CNPJ ausente ou inválido');
  if (c.origem === 'NEXUM_RH') {
    const t = (await db.collection('tenants').doc(c.origemId).get()).data();
    if (!t) return nao('empresa não encontrada no NEXUM RH');
    if (t.trial) return nao('empresa em teste grátis');
    if (t.bloqueado || t.suspenso || t.cancelado || t.excluido) return nao('empresa bloqueada, suspensa ou cancelada no NEXUM RH');
    const exp = dataIso(t.expiraTs); if (!exp || exp < hoje()) return nao('assinatura do NEXUM RH vencida');
    if (soD(t.cnpj) !== soD(c.doc)) return nao('CNPJ diferente do cadastro da empresa no NEXUM RH');
    const adms = await adminsRh(c.origemId);
    if (!adms.length) return nao('empresa sem administrador ativo com e-mail no NEXUM RH');
    if (!emailOk(c.email) && !adms.length) return nao('sem e-mail para enviar o acesso');
    const conf = adms.find((a) => minus(a.email) === minus(c.email || t.email)) || adms[0];
    return { ok: true, vinculo: `${sis}: empresa com assinatura ativa até ${dataBr(exp)}, CNPJ ${docFmt(c.doc)} confere, administrador ${minus(conf.email)}` };
  }
  if (c.ativoOrigem === false || SITUACAO_RUIM.test(String(c.situacaoOrigem || ''))) return nao(`cliente ${String(c.situacaoOrigem || 'inativo').toLowerCase()} no ${sis}`);
  if (!emailOk(c.email)) return nao(`sem e-mail no cadastro do ${sis}`);
  if (!(agora() - (c.sincronizadoEm || 0) < 3 * 3600e3)) return nao(`cadastro não confirmado pelo ${sis} nas últimas horas`);
  return { ok: true, vinculo: `${sis}: cliente ativo (${String(c.situacaoOrigem || 'ativo').toLowerCase()}), ${c.doc.length === 14 ? 'CNPJ' : 'CPF'} ${docFmt(c.doc)} e e-mail ${minus(c.email)} vindos do cadastro do ${sis}` };
}

// ---------------------------------------------------------------- envio
const docOkE = (x) => [11, 14].includes(String(x || '').length);
/** Manda a matrícula e a senha de primeiro acesso. canais: 'email' e/ou 'whatsapp'. */
export async function enviarAcesso(c, m, senha, validade, canais = ['email']) {
  const cfg = await config(), v = { nome: (c.responsavel || c.nome || '').split(' ')[0], matricula: m, senha, validade: dataBr(new Date(validade - 3 * 3600e3).toISOString()), link: APP_URL() }, out = {};
  if (canais.includes('email')) {
    const para = await destinatarios(c), html = htmlEmail({ titulo: 'Acesso liberado', destaque: [...(docOkE(c.doc) ? [[String(c.doc).length === 14 ? 'CNPJ' : 'CPF', docFmt(c.doc)]] : []), ['Matrícula', m], ['Senha de primeiro acesso', senha], ['Vale até', v.validade]],
      corpo: `Olá${v.nome ? ', ' + v.nome : ''}!\n\nO acesso da ${c.nome} ao Nexum Pay foi liberado. No Nexum Pay você acompanha e paga as mensalidades do ${ORIGENS[c.origem]?.nome || 'seu sistema NEXUM'} com PIX, boleto ou cartão, imprime o carnê e baixa os recibos.\n\nEntre com o CNPJ da empresa (ou a matrícula) e a senha de primeiro acesso acima. Se a empresa já usa o Nexum Pay com outro sistema NEXUM, pode entrar com o CNPJ e a senha de sempre: esta contratação aparece junto.

A senha de primeiro acesso vale por ${PROVISORIA_DIAS} dias e só para o primeiro acesso: logo em seguida o app pede para você criar a sua senha.\n\nSe a senha vencer, use "Esqueci a senha" na tela de entrada.`, link: APP_URL(), botao: 'Entrar no Nexum Pay' });
    if (!para.length) out.email = { ok: false, motivo: 'sem e-mail cadastrado' };
    else { const rs = []; for (const e of para) rs.push(await enviarEmail(e, 'Seu acesso ao Nexum Pay foi liberado', html).catch((x) => ({ ok: false, motivo: x.message }))); out.email = { ok: rs.some((r) => r?.ok), para, motivo: rs.find((r) => !r?.ok)?.motivo || '' }; }
  }
  // texto salvo antes desta versão ainda citava a senha 123456: troca pela senha de primeiro acesso
  const modelo = String(cfg.textos.acesso || '').replace(/123456/g, '{senha}');
  if (canais.includes('whatsapp') && c.telefone) out.whatsapp = await enviarWhatsapp(c.telefone, preencher(modelo.includes('{senha}') ? modelo : modelo + ' Senha de primeiro acesso: {senha}', v), { nome: c.responsavel || c.nome, empresa: c.nome }).catch((e) => ({ ok: false, motivo: e.message }));
  for (const [canal, r] of Object.entries(out)) await registrarDisparo({ matricula: m, tipo: 'acesso', canal, ok: !!r?.ok, motivo: r?.motivo || r?.canal || '' });
  return out;
}

/** Aviso dentro do NEXUM RH (Avisos da NEXUM), só para o administrador. Não leva a senha: ela aparece no botão do aviso,
 *  que pede ao servidor (rota /api/rh/acessoPay) e só responde ao administrador logado daquela empresa. */
export async function avisarRh(c, m, validade, por) {
  if (c.origem !== 'NEXUM_RH' || !c.origemId) return null;
  const col = db.collection('avisosPlataforma'), ant = await col.where('nexumPayTid', '==', c.origemId).get().catch(() => ({ docs: [] }));
  for (const d of ant.docs) if (d.data().ativo) await d.ref.set({ ativo: false }, { merge: true });
  const ref = col.doc(), criado = new Date().toISOString(), fim = new Date(validade - 3 * 3600e3).toISOString().slice(0, 10);
  await ref.set({ tipo: 'geral', titulo: 'NEXUM PAY liberado para a sua empresa',
    texto: `O acesso da ${c.nome} ao NEXUM PAY foi liberado. No NEXUM PAY você acompanha e paga as mensalidades do NEXUM RH com PIX, boleto ou cartão, imprime o carnê e baixa os recibos.\n\nA matrícula e a senha de primeiro acesso também foram enviadas por e-mail. A senha vale até ${dataBr(fim)} e só para o primeiro acesso: em seguida o NEXUM PAY pede para criar uma senha nova.`,
    inicio: hoje(), fim, hora: '', alvo: 'algumas', empresas: [c.origemId], exigeAceite: true, imagens: 0, ativo: true, criadoEm: criado,
    soAdmin: true, nexumPay: true, nexumPayTid: c.origemId, por: texto(por, 80) });
  return ref.id;
}

/** Libera o acesso: senha de primeiro acesso nova, situação LIBERADO, e-mail (e WhatsApp), aviso no NEXUM RH e registro. */
export async function liberarAcesso(m, c, { por = 'Sistema', auto = false, vinculo = '', canais = ['email', 'whatsapp'], enviar = true } = {}) {
  const ref = C.clientes().doc(m), em = agora();
  const p = await emitirProvisoria(m, c);
  const marca = { situacaoAcesso: 'LIBERADO', liberadoEm: em, liberadoPor: auto ? 'Liberação automática' : por, liberadoAuto: auto ? { em, vinculo: texto(vinculo, 300) } : null };
  await ref.set(marca, { merge: true });
  const cli = { ...c, ...marca };
  const envio = enviar ? await enviarAcesso(cli, m, p.senha, p.provisoriaExpira, canais) : null;
  const aviso = await avisarRh(cli, m, p.provisoriaExpira, marca.liberadoPor).catch(() => null);
  if (c.origem === 'NEXUM_RH' && c.origemId) await db.collection('tenants').doc(c.origemId).set({ nexumPayMatricula: m, nexumPayAcesso: { situacao: 'LIBERADO', liberadoEm: em, liberadoPor: marca.liberadoPor, auto, emailOk: !!envio?.email?.ok, avisoRh: !!aviso } }, { merge: true }).catch(() => null);
  await registrar(auto ? 'Acesso liberado automaticamente' : 'Acesso liberado', `${m} · ${c.nome}${auto ? ' · vínculo: ' + vinculo : ''} · e-mail ${envio?.email?.ok ? 'enviado' : 'não enviado' + (envio?.email?.motivo ? ' (' + envio.email.motivo + ')' : '')}${aviso ? ' · aviso no NEXUM RH' : ''}`, auto ? 'Liberação automática' : por, m);
  return { m, envio, avisoRh: !!aviso, validade: p.provisoriaExpira };
}

/** Reenvia o acesso: a mesma senha de primeiro acesso, se ainda vale; senão, uma nova. */
export async function reenviarAcesso(m, c, canais, por) {
  const senha = await provisoriaAtual(m, c);
  if (!senha) return liberarAcesso(m, c, { por, canais });
  const envio = await enviarAcesso(c, m, senha, c.provisoriaExpira, canais);
  await registrar('Acesso reenviado', `${m} · ${c.nome}`, por, m);
  return { m, envio };
}

/** Liberação automática: passa por quem está aguardando e libera quem tem vínculo confirmado no sistema de origem. */
export async function liberarAutomaticos(por = 'Rotina automática') {
  const cfg = await config();
  if (cfg.liberacaoAuto?.ligada === false) return { desligada: true };
  const pend = (await C.clientes().where('situacaoAcesso', '==', 'PENDENTE').get()).docs, out = { liberados: [], aguardando: [] };
  for (const d of pend) {
    const c = d.data(); if (!c.origem || c.origem === 'AVULSO') continue;
    const v = await conferirVinculo(c).catch((e) => ({ ok: false, motivo: e.message }));
    if (!v.ok) { out.aguardando.push({ m: d.id, nome: c.nome, motivo: v.motivo }); if (c.autoMotivo !== v.motivo) await d.ref.set({ autoMotivo: texto(v.motivo, 200), autoConferidoEm: agora() }, { merge: true }); continue; }
    const r = await liberarAcesso(d.id, c, { auto: true, vinculo: v.vinculo, canais: ['email'] });
    await d.ref.set({ autoMotivo: '', autoConferidoEm: agora() }, { merge: true });
    out.liberados.push({ m: d.id, nome: c.nome, vinculo: v.vinculo, email: !!r.envio?.email?.ok });
    await notificarDono('ACESSO_AUTO', 'Acesso liberado automaticamente', `${c.nome} (${ORIGENS[c.origem]?.nome || ''}) · matrícula ${d.id}. Vínculo: ${v.vinculo}.`, { matricula: d.id });
  }
  if (out.liberados.length && por !== 'Rotina automática') await registrar('Liberação automática conferida à mão', `${out.liberados.length} liberado(s), ${out.aguardando.length} aguardando`, por);
  return out;
}

/** NEXUM RH: o administrador logado da empresa vê a matrícula e a senha de primeiro acesso (rota /api/rh/acessoPay). */
export async function acessoParaRh(token, auth) {
  let t; try { t = await auth.verifyIdToken(token); } catch { throw erro('Entre de novo no NEXUM RH.', 401, 'sessao'); }
  const u = (await db.collection('users').doc(t.uid).get()).data();
  if (!u || u.tipo !== 'rh' || u.ativo !== true || !u.tenantId) throw erro('Só o administrador da empresa no NEXUM RH vê este acesso.', 403);
  if (u.role !== 'admin') throw erro('Só o administrador da empresa vê a matrícula e a senha do NEXUM PAY.', 403);
  if (u.exige2 === true && Number(u.ok2 || 0) !== Number(t.auth_time || -1)) throw erro('Confirme o código da verificação em duas etapas no NEXUM RH e tente de novo.', 403);
  const ix = (await C.indice().doc(`NEXUM_RH_${String(u.tenantId).replace(/\//g, '_')}`).get()).data();
  const m = ix?.matricula, c = m ? (await C.clientes().doc(m).get()).data() : null;
  if (!c || c.situacaoAcesso !== 'LIBERADO') return { liberado: false, mensagem: 'O NEXUM PAY ainda não foi liberado para a sua empresa.' };
  const senha = await provisoriaAtual(m, c);
  await registrar('Acesso do Nexum Pay visto no NEXUM RH', `${m} · ${c.nome} · por ${minus(t.email) || t.uid}${senha ? ' (com a senha de primeiro acesso)' : ''}`, minus(t.email) || u.nome || 'Administrador do RH', m);
  return { liberado: true, matricula: m, senha, validade: senha ? c.provisoriaExpira : null, senhaCriada: !!c.senhaTrocada, link: APP_URL(),
    mensagem: senha ? '' : c.senhaTrocada ? 'A senha do NEXUM PAY já foi criada. Se esqueceu, use "Esqueci a senha" na tela de entrada.' : 'A senha de primeiro acesso venceu. Use "Esqueci a senha" na tela de entrada do NEXUM PAY ou peça à NEXUM para liberar de novo.' };
}
