// E-mail (Brevo) e WhatsApp (programa NEXUM WhatsApp do CRM, pela fila wa_fila; ou Brevo WhatsApp, se configurado).
import { env, db, C, agora, texto, telWa, emailOk, APP_URL, config } from './base.js';

export const emailLigado = () => !!env('BREVO_API_KEY') && emailOk(env('BREVO_REMETENTE'));

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Moldura do e-mail no visual do Nexum Pay. corpo: texto simples (parágrafos separados por linha em branco). */
export function htmlEmail({ titulo, corpo, botao, link, rodape, destaque }) {
  const par = String(corpo || '').split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;line-height:1.6">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  return `<!doctype html><html><body style="margin:0;background:#EEF2FA;font-family:Arial,Helvetica,sans-serif;color:#0F172A">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2FA;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 8px 30px rgba(5,14,38,.08)">
<tr><td style="background:linear-gradient(135deg,#050E26,#0B2A6B 60%,#1663F0);padding:26px 30px;color:#fff">
<div style="font-size:13px;letter-spacing:.18em;font-weight:700;opacity:.85">NEXUM <span style="color:#7FB5FF">PAY</span></div>
<div style="font-size:22px;font-weight:700;margin-top:8px">${esc(titulo)}</div></td></tr>
${destaque ? `<tr><td style="padding:22px 30px 0"><table role="presentation" width="100%" style="background:#F3F7FF;border:1px solid #DCE6FA;border-radius:12px"><tr>${destaque.map(([k, v]) => `<td style="padding:12px 14px"><div style="font-size:11px;color:#64748B;text-transform:uppercase;letter-spacing:.06em">${esc(k)}</div><div style="font-size:16px;font-weight:700;margin-top:3px">${esc(v)}</div></td>`).join('')}</tr></table></td></tr>` : ''}
<tr><td style="padding:22px 30px 8px;font-size:15px">${par}
${link ? `<p style="margin:22px 0 10px"><a href="${esc(link)}" style="display:inline-block;background:#1663F0;color:#fff;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:10px">${esc(botao || 'Abrir o Nexum Pay')}</a></p>` : ''}
</td></tr>
<tr><td style="padding:16px 30px 26px;color:#64748B;font-size:12px;line-height:1.6;border-top:1px solid #EEF2FA">${esc(rodape || 'Você recebeu este e-mail porque é cliente NEXUM. Pagamentos processados pelo Asaas, instituição autorizada pelo Banco Central.')}<br>NEXUM PAY · ${esc(APP_URL().replace(/^https?:\/\//, ''))}</td></tr>
</table></td></tr></table></body></html>`;
}

export async function enviarEmail(para, assunto, html, anexos = [], o = {}) {
  if (!emailLigado()) return { ok: false, motivo: 'E-mail (Brevo) não configurado' };
  if (!emailOk(para)) return { ok: false, motivo: 'E-mail do cliente inválido' };
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env('BREVO_API_KEY'), 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { email: env('BREVO_REMETENTE'), name: o.nome || env('BREVO_REMETENTE_NOME', 'NEXUM PAY') }, to: [{ email: para }], subject: texto(assunto, 150), htmlContent: html, ...(anexos.length ? { attachment: anexos.map((a) => ({ name: a.nome, content: a.base64 })) } : {}) }) });
  if (!r.ok) { const j = await r.json().catch(() => ({})); return { ok: false, motivo: 'Brevo: ' + (j.message || r.status) }; }
  return { ok: true };
}

/** WhatsApp: 1) programa NEXUM WhatsApp (CRM, conectado pelo QR) — entra na fila e sai sozinho; 2) Brevo WhatsApp (modelo aprovado). */
export async function statusWhatsapp() {
  const s = (await db.collection('plataforma').doc('waWebStatus').get()).data() || {};
  const vivo = s.status === 'conectado' && s.vivoEm && Date.now() - new Date(s.vivoEm).getTime() < 5 * 60e3;
  return { crm: vivo, crmStatus: s.status || 'desconectado', brevo: !!(env('BREVO_API_KEY') && env('BREVO_WHATSAPP_NUMERO') && env('BREVO_WA_TEMPLATE')) };
}
export async function enviarWhatsapp(tel, mensagem, { nome = '', empresa = '' } = {}) {
  const numero = telWa(tel);
  if (!numero) return { ok: false, motivo: 'Telefone inválido' };
  const st = await statusWhatsapp().catch(() => ({}));
  if (!st.crm && st.brevo) {
    const r = await fetch('https://api.brevo.com/v3/whatsapp/sendMessage', { method: 'POST', headers: { 'api-key': env('BREVO_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderNumber: env('BREVO_WHATSAPP_NUMERO'), contactNumbers: [numero], templateId: Number(env('BREVO_WA_TEMPLATE')), params: { mensagem: texto(mensagem, 900) } }) });
    return r.ok ? { ok: true, canal: 'Brevo' } : { ok: false, motivo: 'Brevo WhatsApp ' + r.status };
  }
  // fila do programa NEXUM WhatsApp (mesmo caminho do CRM NEXUM): conversa n_<número> + mensagem pendente
  const em = new Date().toISOString(), id = 'n_' + numero, ref = db.collection('wa_conversas').doc(id);
  const conv = (await ref.get()).data();
  if (!conv) await ref.set({ numero, nome: texto(nome, 80), empresa: texto(empresa, 80), coluna: 'suporte', fila: 'suporte', etapa: 'fila', origem: 'nexum-pay', criadoEm: em, atualizadoEm: em, naoLidas: 0, ultimaMsg: '', ultimaDe: 'sistema' });
  const m = await ref.collection('msgs').add({ de: 'equipe', t: texto(mensagem, 1500), em, por: 'nexum-pay', envio: 'pendente', auto: true });
  await db.collection('wa_fila').add({ conv: id, texto: texto(mensagem, 1500), msg: m.id, por: 'nexum-pay', em });
  await ref.set({ ultimaMsg: texto(mensagem, 160), ultimaDe: 'equipe', atualizadoEm: em }, { merge: true });
  return { ok: true, canal: st.crm ? 'WhatsApp (CRM)' : 'WhatsApp (na fila: o programa NEXUM WhatsApp envia quando conectar)', fila: !st.crm };
}

/** Preenche {variaveis} de um modelo de mensagem. */
export function preencher(modelo, v) { return String(modelo || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m)); }

/** Registra um disparo (e-mail/WhatsApp) no histórico da cobrança automática. */
export async function registrarDisparo(d) { await C.disparos().add({ em: agora(), ...d }).catch(() => null); }

export const linkApp = () => APP_URL() + '/';
export { config };
