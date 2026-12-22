// Resumo semanal do NEXUM RH por e-mail (22/12/2026). Toda segunda-feira, a partir das 8h (Brasília), cada empresa do
// NEXUM RH recebe um e-mail curto com: quem não bateu ponto na semana, documentos sem assinar, pedidos do Portal esperando
// resposta e o que vem na próxima semana (férias, fim de experiência e aniversários).
// Vem ligado para todas as empresas ativas e vai para o e-mail do cadastro. A empresa desliga ou troca os e-mails no NEXUM RH
// (Configurações > Resumo semanal), que chama a rota /api/rh/resumoSemanal com o login do administrador.
// Gravado só pelo servidor em tenants/{id}/meta/resumoSemanal ({ ligado, emails, ultimo }), por isso as regras do Firestore não mudam.
import { db, erro, agora, hoje, texto, emailOk, registrar } from './base.js';
import { enviarEmail, htmlEmail, emailLigado } from './mensagens.js';

const BRT = 3 * 3600e3;
const isoDia = (ms) => new Date(ms - BRT).toISOString().slice(0, 10);
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dataBr = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');
const diaMes = (iso) => String(iso || '').slice(5, 10).split('-').reverse().join('/');
const semanaDe = (iso) => { const d = new Date(iso + 'T12:00:00Z'), w = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() - w + 1); return d.toISOString().slice(0, 10); }; // segunda-feira
const nomeCurto = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).join(' ');
const ativo = (c) => c && c.status !== 'desligado' && c.status !== 'admissao';

async function lerCol(tid, col, filtro) {
  let q = db.collection('tenants').doc(tid).collection(col);
  if (filtro) q = q.where(...filtro);
  return (await q.get()).docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Monta o resumo de uma empresa (sem enviar). */
export async function montarResumo(tid, base = hoje()) {
  const t = (await db.collection('tenants').doc(tid).get()).data();
  if (!t) throw erro('Empresa não encontrada.', 404);
  const fim = somaDias(base, -1), ini = somaDias(base, -7), prox = somaDias(base, 7);
  const [colabs, ponto, docs, solic, ferias] = await Promise.all([
    lerCol(tid, 'colab'), lerCol(tid, 'ponto', ['data', '>=', ini]).catch(() => []), lerCol(tid, 'docs', ['status', '==', 'pendente']).catch(() => []),
    lerCol(tid, 'solic', ['status', '==', 'pendente']).catch(() => []), lerCol(tid, 'ferias', ['inicio', '>=', base]).catch(() => []),
  ]);
  const ativos = colabs.filter(ativo), porId = new Map(colabs.map((c) => [c.id, c]));
  const nomeDe = (id) => nomeCurto(porId.get(id)?.nome) || 'Funcionário';
  // ponto: só entra no resumo se a empresa usa o ponto (houve batida na semana)
  const pontoSemana = ponto.filter((p) => p.data >= ini && p.data <= fim && Array.isArray(p.marc) && p.marc.length);
  const bateram = new Set(pontoSemana.map((p) => p.colabId));
  const semPonto = pontoSemana.length ? ativos.filter((c) => !bateram.has(c.id) && (!c.admissao || c.admissao <= ini) && c.tipo !== 'pj' && c.batePonto !== false) : [];
  const docsVelhos = docs.filter((d) => !d.enviadoEm || String(d.enviadoEm).slice(0, 10) <= somaDias(base, -2));
  const feriasProx = ferias.filter((f) => f.inicio <= prox && f.status !== 'cancelada' && ativo(porId.get(f.colabId)));
  const experiencia = [];
  for (const c of ativos) {
    if (!c.admissao) continue;
    for (const n of [45, 90]) { const d = somaDias(c.admissao, n - 1); if (d >= base && d <= prox) experiencia.push({ c, n, d }); }
  }
  const aniversarios = ativos.filter((c) => { if (!c.nascimento) return false; for (let i = 0; i < 7; i++) if (somaDias(base, i).slice(5) === String(c.nascimento).slice(5, 10)) return true; return false; });
  const secoes = [];
  if (pontoSemana.length) secoes.push({ titulo: 'Ponto da semana', linhas: semPonto.length ? semPonto.slice(0, 12).map((c) => `${nomeCurto(c.nome)} não registrou nenhuma batida de ${dataBr(ini)} a ${dataBr(fim)}.`).concat(semPonto.length > 12 ? [`E mais ${semPonto.length - 12}.`] : []) : [`Todos os ${ativos.length} funcionários ativos registraram o ponto na semana.`] });
  if (docsVelhos.length) secoes.push({ titulo: 'Documentos sem assinar', linhas: docsVelhos.slice(0, 10).map((d) => `${nomeDe(d.colabId)}: ${texto(d.titulo || 'documento', 80)}${d.enviadoEm ? ` (enviado em ${dataBr(d.enviadoEm)})` : ''}.`).concat(docsVelhos.length > 10 ? [`E mais ${docsVelhos.length - 10}.`] : []) });
  if (solic.length) secoes.push({ titulo: 'Pedidos do Portal esperando resposta', linhas: solic.slice(0, 10).map((s) => `${nomeDe(s.colabId)}: ${String(s.tipo || 'pedido').replace(/_/g, ' ')}${s.criadoEm ? ` desde ${dataBr(s.criadoEm)}` : ''}.`).concat(solic.length > 10 ? [`E mais ${solic.length - 10}.`] : []) });
  const vem = [
    ...feriasProx.map((f) => `${nomeDe(f.colabId)} sai de férias em ${dataBr(f.inicio)} (${f.dias || 30} dias).`),
    ...experiencia.map((x) => `${nomeCurto(x.c.nome)}: ${x.n === 45 ? '1º período' : 'fim'} da experiência em ${dataBr(x.d)}.`),
    ...aniversarios.map((c) => `Aniversário de ${nomeCurto(c.nome)} em ${diaMes(c.nascimento)}.`),
  ];
  if (vem.length) secoes.push({ titulo: 'Na próxima semana', linhas: vem.slice(0, 14) });
  return { tid, empresa: t.nome || 'sua empresa', email: t.email || '', ativos: ativos.length, de: ini, ate: fim, secoes, pendencias: semPonto.length + docsVelhos.length + solic.length };
}

function htmlResumo(r) {
  const corpo = [`Resumo do NEXUM RH de ${dataBr(r.de)} a ${dataBr(r.ate)} · ${r.ativos} funcionário(s) ativo(s).`,
    ...(r.secoes.length ? r.secoes.map((s) => `${s.titulo.toUpperCase()}\n${s.linhas.map((l) => '- ' + l).join('\n')}`) : ['Nenhuma pendência nesta semana.'])].join('\n\n');
  return htmlEmail({ titulo: `Resumo da semana · ${r.empresa}`, corpo, botao: 'Abrir o NEXUM RH', link: 'https://rh.nexumdp.com.br/',
    rodape: 'Você recebe este resumo toda segunda-feira porque é administrador no NEXUM RH. Para desligar ou trocar os e-mails: NEXUM RH > Configurações > Resumo semanal.' });
}

async function configResumo(tid) {
  return (await db.collection('tenants').doc(tid).collection('meta').doc('resumoSemanal').get()).data() || {};
}

/** Envia o resumo de uma empresa agora. */
export async function enviarResumo(tid, base = hoje()) {
  const cfg = await configResumo(tid), r = await montarResumo(tid, base);
  const para = (Array.isArray(cfg.emails) && cfg.emails.length ? cfg.emails : [r.email]).map((e) => String(e || '').trim().toLowerCase()).filter(emailOk).slice(0, 5);
  if (!para.length) return { ok: false, motivo: 'Sem e-mail para enviar' };
  const html = htmlResumo(r), envios = [];
  for (const e of para) envios.push({ para: e, ...(await enviarEmail(e, `Resumo da semana no NEXUM RH · ${r.empresa}`, html, [], { nome: 'NEXUM RH' }).catch((x) => ({ ok: false, motivo: x.message }))) });
  const ok = envios.some((x) => x.ok);
  await db.collection('tenants').doc(tid).collection('meta').doc('resumoSemanal').set({ ultimo: { em: agora(), semana: semanaDe(base), ok, para, pendencias: r.pendencias, motivo: ok ? '' : envios.map((x) => x.motivo).filter(Boolean).join('; ') } }, { merge: true });
  return { ok, envios, resumo: r };
}

/** Rotina (de hora em hora): na segunda-feira, a partir das 8h de Brasília, manda o resumo de todas as empresas ativas. */
export async function resumosSemanais() {
  if (!emailLigado()) return { pulado: 'e-mail desligado' };
  const agoraBr = new Date(Date.now() - BRT), base = isoDia(Date.now());
  if (agoraBr.getUTCDay() !== 1 || agoraBr.getUTCHours() < 8) return { pulado: 'fora do horário' };
  const semana = semanaDe(base), out = { enviados: 0, pulados: 0, erros: 0 };
  const ts = (await db.collection('tenants').get()).docs;
  let feitos = 0;
  for (const d of ts) {
    const t = d.data() || {};
    if (t.exclusaoPendente || t.cancelado || t.bloqueado === true || (t.expiraTs && (t.expiraTs.toMillis ? t.expiraTs.toMillis() : new Date(t.expiraTs).getTime()) < Date.now() - 7 * 864e5)) { out.pulados++; continue; }
    const cfg = await configResumo(d.id);
    if (cfg.ligado === false || cfg.ultimo?.semana === semana) { out.pulados++; continue; }
    if (feitos >= 15) break; // no máximo 15 empresas por rodada; a próxima hora continua
    feitos++;
    try { const r = await enviarResumo(d.id, base); r.ok ? out.enviados++ : out.erros++; } catch { out.erros++; }
  }
  return out;
}

/** NEXUM RH (administrador logado): ver a prévia, enviar agora ou ligar/desligar e trocar os e-mails. */
export async function resumoParaRh(token, auth, d = {}) {
  let tk; try { tk = await auth.verifyIdToken(token); } catch { throw erro('Entre de novo no NEXUM RH.', 401, 'sessao'); }
  const u = (await db.collection('users').doc(tk.uid).get()).data();
  if (!u || u.tipo !== 'rh' || u.ativo !== true || !u.tenantId) throw erro('Só o RH da empresa usa o resumo semanal.', 403);
  if (u.exige2 === true && Number(u.ok2 || 0) !== Number(tk.auth_time || -1)) throw erro('Confirme o código da verificação em duas etapas no NEXUM RH e tente de novo.', 403);
  const tid = u.tenantId, ref = db.collection('tenants').doc(tid).collection('meta').doc('resumoSemanal');
  if (d.acao === 'salvar' || d.acao === 'enviar') { if (u.role !== 'admin') throw erro('Só o administrador da empresa muda o resumo semanal.', 403); }
  if (d.acao === 'salvar') {
    const emails = (Array.isArray(d.emails) ? d.emails : []).map((e) => String(e || '').trim().toLowerCase()).filter(emailOk).slice(0, 5);
    await ref.set({ ligado: d.ligado !== false, emails, alteradoEm: agora(), alteradoPor: tk.email || u.nome || '' }, { merge: true });
    await registrar('Resumo semanal do NEXUM RH', `${tid} · ${d.ligado !== false ? 'ligado' : 'desligado'} · ${emails.join(', ') || 'e-mail do cadastro'}`, tk.email || 'RH', tid);
  }
  if (d.acao === 'enviar') return { ...(await enviarResumo(tid)), config: await configResumo(tid) };
  const cfg = await configResumo(tid), r = await montarResumo(tid);
  return { config: { ligado: cfg.ligado !== false, emails: cfg.emails || [], ultimo: cfg.ultimo || null }, emailCadastro: r.email, resumo: r };
}
