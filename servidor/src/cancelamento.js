// Cancelamento de contrato (NEXUM RH, NexumCell e DATACON) pelo Nexum Pay:
//   prévia da multa → cancelar (multa no Asaas + termo de encerramento em PDF + e-mail + bloqueio dos acessos + aviso ao suporte),
//   bloquear / desbloquear, remover acessos, excluir dados (guarda o que a lei manda) e enviar o contrato por e-mail.
//
// A multa por encerramento antecipado só vale para quem aceitou um contrato com essa cláusula:
//   - contrato com permanência de 12 meses (versão 2.0 dos contratos de uso), ou marcado à mão pelo dono no Portal do Dono;
//   - quem só aderiu ao Plano Fidelidade paga a multa do termo aditivo (desconto mensal x meses que faltam);
//   - os demais cancelam sem multa (os contratos 1.x dizem "cancele quando quiser, sem multa").
import { db, C, env, erro, config, agora, hoje, addDias, difDias, r2, brl, texto, soD, docFmt, dataBr, emailOk, primeiro, sha256, registrar, notificarDono, proximoNumero, ORIGENS, APP_URL } from './base.js';
import { cancelarBoleto, asaasLigado, asaasSandbox } from './asaas.js';
import { criarFatura } from './faturas.js';
import { enviarEmail, htmlEmail, registrarDisparo } from './mensagens.js';
import { chamarOrigem } from './integracoes.js';
import { fidAtiva } from './fidelidade.js';
import { destinatarios } from './acessos.js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// ---------------------------------------------------------------- configuração (Portal do Dono > Integrações e configurações)
export const CANC_PADRAO = {
  pctMulta: 100,         // % das mensalidades que faltam (pedido da Wevellen em 20/12/2026: os meses restantes do contrato de 12 meses)
  vencimentoDias: 5,     // vencimento do boleto da multa
  testeDias: 7,          // teste grátis / arrependimento: cancelar dentro deste prazo não tem multa
  permanenciaMeses: 12,  // prazo do contrato 2.0
  vigencia: '',          // data em que o contrato 2.0 passou a valer na NexumCell e no DATACON (aceites a partir dela têm a cláusula)
  versaoRh: '2.0',       // versão do contrato do NEXUM RH que tem a cláusula (o cadastro grava tenants/{id}.aceiteTermos.versao)
  suporteEmail: '',      // quem recebe o aviso de cada cancelamento (vazio = os e-mails do dono)
  contratos: { NEXUM_RH: 'https://vendas.nexumdp.com.br/contrato.html', NEXUMCELL: 'https://nexumrh.github.io/gerente/contrato.html', DATACON: 'https://nexumrh.github.io/nexum-hub/datacon/contrato.html' },
};
export async function cfgCanc() {
  const c = (await config()).cancelamento || {};
  return { ...CANC_PADRAO, ...c, contratos: { ...CANC_PADRAO.contratos, ...(c.contratos || {}) } };
}

const vNum = (v) => { const [a, b] = String(v || '0').split('.').map((x) => Number(x) || 0); return a + b / 100; };
const isoDe = (v) => { if (!v) return ''; if (typeof v === 'number') return new Date(v - 3 * 3600e3).toISOString().slice(0, 10); if (typeof v === 'string') return v.slice(0, 10); if (v.toDate) return v.toDate().toISOString().slice(0, 10); if (v instanceof Date) return v.toISOString().slice(0, 10); return ''; };
const addMesesData = (iso, n) => { const [a, m, d] = iso.split('-').map(Number), x = new Date(Date.UTC(a, m - 1 + n, d, 12)); if (x.getUTCDate() !== d) x.setUTCDate(0); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
const sistemaDe = (c) => ORIGENS[c.origem]?.nome || 'NEXUM';

// ---------------------------------------------------------------- contrato de cada empresa
/** Qual contrato vale para esta empresa e se ele tem a cláusula de permanência. */
export async function contratoDe(m, c, cc) {
  cc = cc || await cfgCanc();
  let versao = '', aceite = '', base = '', pagoAte = '';
  if (c.origem === 'NEXUM_RH' && c.origemId) {
    const t = (await db.collection('tenants').doc(c.origemId).get()).data() || {};
    versao = String(t.aceiteTermos?.versao || ''); aceite = isoDe(t.aceiteTermos?.em) || isoDe(t.criadoEm); pagoAte = isoDe(t.expiraTs);
    base = vNum(versao) >= vNum(cc.versaoRh) ? `aceite do contrato ${versao} no cadastro do NEXUM RH em ${dataBr(aceite)}` : '';
  } else {
    versao = String(c.contratoVersao || ''); aceite = isoDe(c.contratoAceiteEm) || isoDe(c.criadoEm);
    if (vNum(versao) >= 2) base = `aceite do contrato ${versao} no cadastro do ${sistemaDe(c)} em ${dataBr(aceite)}`;
    else if (cc.vigencia && aceite && aceite >= cc.vigencia) base = `cadastro no ${sistemaDe(c)} em ${dataBr(aceite)}, depois que o contrato 2.0 passou a valer (${dataBr(cc.vigencia)})`;
  }
  // 20/12/2026: nenhum sistema foi vendido ainda, então todo contrato tem a fidelidade de 12 meses
  // (só não tem quando o dono marca à mão em "Ajustar contrato")
  if (!base) base = `contrato ${vNum(versao) >= 2 ? versao : '2.0'} do ${sistemaDe(c)}: fidelidade de ${cc.permanenciaMeses} meses`;
  const manual = c.contratoManual || null; // { permanencia: true|false, inicio?, por, em, obs }
  const permanencia = manual ? manual.permanencia === true : true;
  const origemRegra = manual ? `marcado no Portal do Dono por ${manual.por || 'dono'} em ${dataBr(isoDe(manual.em))}${manual.obs ? ' (' + manual.obs + ')' : ''}` : base;
  // início do prazo: data marcada pelo dono, ou o 1º pagamento de mensalidade, ou o fim do teste grátis
  let inicio = manual?.inicio || '', inicioPagamento = false, credito = 0;
  if (permanencia) {
    const fs = (await C.faturas().where('matricula', '==', m).get()).docs.map((d) => d.data()).filter((f) => f.situacao === 'PAGA' && f.tipo === 'MENSALIDADE');
    const pagas = fs.map((f) => String(f.pagoData || '')).filter(Boolean).sort();
    if (!inicio) { inicio = pagas[0] || (aceite ? addDias(aceite, cc.testeDias) : hoje()); inicioPagamento = !!pagas[0]; }
    // períodos já pagos e ainda não usados abatem a multa: no NEXUM RH pela validade da licença; nos outros, pelas mensalidades futuras já pagas
    if (c.origem !== 'NEXUM_RH') credito = r2(fs.filter((f) => f.vencimento > hoje()).reduce((s, f) => s + (Number(f.valorPago ?? f.valor) || 0), 0));
  }
  return { permanencia, versao, aceite, inicio, inicioPagamento, pagoAte, credito, fim: permanencia && inicio ? addMesesData(inicio, cc.permanenciaMeses) : '', meses: cc.permanenciaMeses, regra: origemRegra || 'contrato sem fidelidade (cancela sem multa)', manual: !!manual };
}

/** Mês n depois da data (mesmo dia; no fim do mês, o último dia). */
const addMes = (iso, n) => { const [a, m, d] = iso.split('-').map(Number), x = new Date(Date.UTC(a, m - 1 + n, d, 12)); if (x.getUTCDate() !== d) x.setUTCDate(0); return x.toISOString().slice(0, 10); };
/** Mensalidades da fidelidade que ainda não começaram depois de "desde" (as já vencidas continuam devidas à parte). */
export function mesesRestantes(inicio, meses, desde) { let n = 0; for (let k = 0; k < meses; k++) if (addMes(inicio, k) > desde) n++; return n; }

/** Prévia: quanto fica a multa se cancelar hoje e por quê.
 *  Multa = mensalidade atual x mensalidades da fidelidade que faltam (x % da configuração), menos o que já foi pago adiantado. */
export async function previa(m, c, cc) {
  cc = cc || await cfgCanc();
  const ct = await contratoDe(m, c, cc), hj = hoje(), mensal = r2(c.valorMensal || 0);
  const out = { matricula: m, empresa: c.nome, sistema: sistemaDe(c), origem: c.origem, mensal, contrato: ct, multa: 0, diasRestantes: 0, mesesRestantes: 0, pctMulta: Number(cc.pctMulta) || 0, tipo: 'SEM_MULTA', explicacao: '', vencimentoMulta: addDias(hj, cc.vencimentoDias), jaCancelado: !!c.cancelamento?.em };
  const fid = fidAtiva(c, hj) ? c.fidelidade : null; // Plano Fidelidade (termo aditivo): vale o prazo dele
  if (!ct.permanencia && !fid) { out.explicacao = 'O contrato desta empresa foi marcado sem fidelidade: o cancelamento é sem multa.'; return out; }
  if (!fid) {
    const fimTeste = ct.aceite ? addDias(ct.aceite, cc.testeDias) : '';
    if (fimTeste && hj < fimTeste && !c.contratoManual?.inicio) { out.tipo = 'TESTE'; out.explicacao = `Ainda dentro dos ${cc.testeDias} dias de teste grátis (até ${dataBr(fimTeste)}): cancela sem multa.`; return out; }
  }
  const inicio = fid ? fid.inicio : ct.inicio, meses = fid ? Number(fid.meses) || cc.permanenciaMeses : ct.meses, fim = fid ? fid.fim : ct.fim;
  if (!fim || hj > fim) { out.tipo = 'CUMPRIDO'; out.explicacao = `A fidelidade de ${meses} meses terminou em ${dataBr(fim)}: cancela sem multa.`; return out; }
  if (!fid && ct.inicioPagamento && hj < addDias(ct.inicio, cc.testeDias)) { out.tipo = 'ARREPENDIMENTO'; out.explicacao = `Dentro dos ${cc.testeDias} dias do primeiro pagamento (direito de arrependimento, até ${dataBr(addDias(ct.inicio, cc.testeDias))}): cancela sem multa. A devolução do pagamento é feita pelo suporte.`; return out; }
  const desde = ct.pagoAte && ct.pagoAte > hj ? ct.pagoAte : hj;
  out.diasRestantes = Math.max(0, difDias(fim, desde));
  out.mesesRestantes = mesesRestantes(inicio, meses, desde);
  const bruto = r2(mensal * out.mesesRestantes * (out.pctMulta / 100));
  out.multa = r2(Math.max(0, bruto - (ct.credito || 0)));
  out.tipo = out.multa > 0 ? (fid ? 'FIDELIDADE' : 'PERMANENCIA') : 'SEM_MULTA';
  const plural = (n) => `${n} mensalidade${n === 1 ? '' : 's'}`;
  out.explicacao = `${fid ? `Plano Fidelidade (termo aditivo assinado em ${dataBr(isoDe(fid.assinadaEm))})` : 'Fidelidade'} de ${meses} meses, de ${dataBr(inicio)} a ${dataBr(fim)}. ${desde > hj ? `Já está pago até ${dataBr(desde)}; depois disso faltam` : 'Faltam'} ${plural(out.mesesRestantes)}: ${brl(mensal)} x ${out.mesesRestantes}${out.pctMulta !== 100 ? ` x ${out.pctMulta}%` : ''} = ${brl(bruto)}${ct.credito ? `, menos ${brl(ct.credito)} de mensalidades futuras já pagas = ${brl(out.multa)}` : ''}.`;
  return out;
}

// ---------------------------------------------------------------- bloqueio nos sistemas
const MOTIVOS_NOSSOS = ['cancelamento', 'nexum-pay-dono'];
/** Aplica no sistema de origem: cancelar | bloquear | desbloquear | removerAcessos | excluir. */
export async function aplicarNaOrigem(c, acao, motivo = '') {
  if (!c.origemId || !['NEXUM_RH', 'NEXUMCELL', 'DATACON'].includes(c.origem)) return { ok: true, sem: true };
  try {
    if (c.origem === 'NEXUM_RH') return await aplicarRh(c.origemId, acao, motivo);
    const r = await chamarOrigem(c.origem, { acao: acao === 'removerAcessos' ? 'bloquear' : acao, id: c.origemId, motivo: texto(motivo, 200) });
    return { ok: true, ...(r && typeof r === 'object' ? r : {}) };
  } catch (e) { return { ok: false, erro: texto(e.message, 300) }; }
}

async function aplicarRh(tid, acao, motivo) {
  const ref = db.collection('tenants').doc(tid), t = (await ref.get()).data();
  if (!t) return { ok: false, erro: 'empresa não encontrada no NEXUM RH' };
  const users = (await db.collection('users').where('tenantId', '==', String(tid)).get()).docs;
  if (acao === 'desbloquear') {
    await ref.set({ bloqueado: MOTIVOS_NOSSOS.includes(t.bloqueadoPor) ? false : !!t.bloqueado, cancelado: false, bloqueadoPor: MOTIVOS_NOSSOS.includes(t.bloqueadoPor) ? '' : (t.bloqueadoPor || ''), desbloqueadoEm: agora() }, { merge: true });
    let n = 0; for (const u of users) if (u.data().desativadoPor === 'nexum-pay') { await u.ref.set({ ativo: true, desativadoPor: '' }, { merge: true }); n++; }
    return { ok: true, logins: n };
  }
  if (acao === 'excluir') return excluirRh(tid, ref, t, users);
  const upd = { bloqueado: true, bloqueadoPor: acao === 'cancelar' ? 'cancelamento' : 'nexum-pay-dono', bloqueioMotivo: texto(motivo, 200), bloqueadoEm: agora() };
  if (acao === 'cancelar') Object.assign(upd, { cancelado: true, canceladoEm: agora() });
  await ref.set(upd, { merge: true });
  // logins da empresa (RH, Portal do Colaborador, celular de ponto): desativados e marcados para poder voltar no desbloqueio
  let n = 0;
  if (acao === 'cancelar' || acao === 'removerAcessos') for (const u of users) if (u.data().ativo === true) { await u.ref.set({ ativo: false, desativadoPor: 'nexum-pay', desativadoEm: agora() }, { merge: true }); n++; }
  return { ok: true, logins: n };
}

// Exclusão no NEXUM RH: apaga os dados da empresa (funcionários, ponto, folha, documentos) e os logins.
// Fica só o cadastro mínimo da empresa (nome, CNPJ, aceite do contrato e o registro do cancelamento), que é prova do contrato.
// Empresas grandes têm milhares de registros: a exclusão anda em partes (agora e a cada rotina de hora em hora) até acabar.
async function excluirRh(tid, ref, t, users) {
  const lote = db.batch(); for (const u of users) lote.delete(u.ref); if (users.length) await lote.commit();
  await ref.set({ nome: t.nome || '', cnpj: t.cnpj || '', aceiteTermos: t.aceiteTermos || null, criadoEm: t.criadoEm || '', cancelado: true, canceladoEm: t.canceladoEm || agora(), bloqueado: true, bloqueadoPor: 'cancelamento',
    dadosExcluidosEm: agora(), exclusaoPendente: true, plano: t.plano || '', expiraTs: t.expiraTs || new Date() });
  const r = await continuarExclusaoRh(tid, 6);
  return { ok: true, logins: users.length, ...r };
}
/** Apaga até "voltas" lotes de 300 registros das subcoleções da empresa. Devolve { apagados, terminou }. */
export async function continuarExclusaoRh(tid, voltas = 4) {
  const ref = db.collection('tenants').doc(tid); let apagados = 0;
  for (let i = 0; i < voltas; i++) {
    const subs = await db.listarSubcolecoes(`tenants/${tid}`);
    if (!subs.length) { await ref.set({ exclusaoPendente: false, exclusaoConcluidaEm: agora() }, { merge: true }); return { apagados, terminou: true }; }
    const s = await ref.collection(subs[0]).limit(300).get();
    const lote = db.batch();
    for (const d of s.docs) {
      // reuniões por vídeo têm subcoleções (sinalização e bate-papo)
      if (subs[0] === 'reunioes') for (const sub of await db.listarSubcolecoes(d.ref.path).catch(() => [])) { const x = await d.ref.collection(sub).limit(300).get(); const l2 = db.batch(); for (const y of x.docs) l2.delete(y.ref); if (x.docs.length) await l2.commit(); apagados += x.docs.length; }
      lote.delete(d.ref);
    }
    if (s.docs.length) await lote.commit(); apagados += s.docs.length;
  }
  return { apagados, terminou: false };
}
/** Rotina: continua as exclusões que ficaram pela metade. */
export async function continuarExclusoes() {
  const s = await db.collection('tenants').where('exclusaoPendente', '==', true).limit(2).get(), out = [];
  for (const d of s.docs) out.push({ tid: d.id, ...(await continuarExclusaoRh(d.id, 3).catch((e) => ({ erro: e.message }))) });
  return out;
}

// ---------------------------------------------------------------- termo de encerramento (PDF)
const NAVY = rgb(0.02, 0.055, 0.149), AZUL = rgb(0.086, 0.388, 0.941), CINZA = rgb(0.39, 0.45, 0.55), LINHA = rgb(0.86, 0.9, 0.96);
export async function termoPdf({ numero, c, m, p, emp, motivo, quem, fatura, quando }) {
  const pdf = await PDFDocument.create(), R = await pdf.embedFont(StandardFonts.TimesRoman), B = await pdf.embedFont(StandardFonts.TimesRomanBold), H = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, A = 841.89, M = 54, WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  const limpo = (s) => String(s ?? '').replace(/./gu, (ch) => (ch.charCodeAt(0) <= 255 || WIN.includes(ch) ? ch : '?'));
  let pg, y;
  const nova = () => { pg = pdf.addPage([W, A]); y = A - M; pg.drawText(limpo(`NEXUM · Termo de encerramento ${numero} · matrícula ${m}`), { x: M, y: 24, size: 8, font: R, color: CINZA }); };
  const larg = (s, f, t) => f.widthOfTextAtSize(limpo(s), t);
  const linhas = (s, f, t, max) => { const out = []; let l = ''; for (const w of String(s).split(/\s+/)) { const x = l ? l + ' ' + w : w; if (larg(x, f, t) > max && l) { out.push(l); l = w; } else l = x; } if (l) out.push(l); return out; };
  const par = (s, o = {}) => { const f = o.f || R, t = o.t || 10.5; for (const l of linhas(s, f, t, W - 2 * M)) { if (y < M + 20) nova(); const x = o.centro ? (W - larg(l, f, t)) / 2 : M; pg.drawText(limpo(l), { x, y, size: t, font: f, color: o.c || NAVY }); y -= t * 1.45; } y -= o.dep ?? 6; };
  nova();
  pg.drawText('NEXUM', { x: M, y, size: 16, font: H, color: AZUL }); y -= 30;
  par('TERMO DE ENCERRAMENTO DE CONTRATO', { f: B, t: 13, centro: true, dep: 2 });
  par(`${p.sistema} · Nº ${numero} · ${quando}`, { t: 9.5, centro: true, c: CINZA, dep: 14 });
  par(`CONTRATADA: ${emp.razao || emp.nome || 'NEXUM'}${emp.cnpj ? ', CNPJ ' + docFmt(emp.cnpj) : ''}${emp.endereco ? ', com sede em ' + emp.endereco : ''}, doravante NEXUM.`);
  par(`CONTRATANTE: ${c.razao || c.nome}${c.doc ? ', CNPJ/CPF ' + docFmt(c.doc) : ''}, matrícula Nexum Pay ${m}.`);
  const cls = [
    ['DO ENCERRAMENTO', `Fica encerrado nesta data o contrato de uso do ${p.sistema} entre as partes, ${quem === 'cliente' ? 'por pedido da CONTRATANTE' : 'por decisão registrada pela NEXUM'}${motivo ? ` (motivo informado: ${motivo})` : ''}. O acesso ao ${p.sistema} e ao Nexum Pay foi encerrado na mesma data.`],
    ['DO CONTRATO', `Regra aplicada: ${p.contrato.regra}.${p.contrato.permanencia ? ` Fidelidade de ${p.contrato.meses} meses, de ${dataBr(p.contrato.inicio)} a ${dataBr(p.contrato.fim)}.` : ''}`],
    ['DA MULTA POR ENCERRAMENTO ANTECIPADO', p.multa > 0 ? `${p.explicacao} O valor de ${brl(p.multa)} será pago por boleto bancário ou PIX emitido pelo Asaas${fatura?.vencimento ? `, com vencimento em ${dataBr(fatura.vencimento)}` : ''}, enviado ao e-mail da CONTRATANTE. Depois do pagamento, a nota fiscal de serviço é enviada ao mesmo e-mail.` : `Não há multa. ${p.explicacao}`],
    ['DOS VALORES JÁ VENCIDOS', 'As mensalidades vencidas e não pagas até esta data continuam devidas, com os acréscimos previstos no contrato. As mensalidades com vencimento futuro foram canceladas.'],
    ['DOS DADOS', 'Os dados da CONTRATANTE no sistema ficam guardados por 90 (noventa) dias para pedido de cópia pelo suporte e depois podem ser excluídos, salvo os que a lei manda guardar (notas fiscais, cobranças, contratos e registros de acesso).'],
    ['DA QUITAÇÃO', 'Pagos os valores acima, as partes dão quitação recíproca quanto ao contrato encerrado, sem prejuízo das obrigações de confidencialidade e proteção de dados, que continuam valendo.'],
  ];
  cls.forEach(([t, s], i) => par(`CLÁUSULA ${i + 1}ª – ${t}. ${s}`));
  if (y < 200) nova();
  y -= 8; pg.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINHA }); y -= 18;
  pg.drawText('REGISTRO', { x: M, y, size: 10, font: H, color: AZUL }); y -= 18;
  const reg = [['Pedido por', quem === 'cliente' ? 'CONTRATANTE (app ou sistema)' : 'NEXUM (Portal do Dono)'], ['Data e hora (Brasília)', quando], ['Mensalidade', brl(p.mensal)], ['Multa', brl(p.multa)], ['Boleto', fatura?.asaas?.invoiceUrl || (fatura ? 'gerado no Nexum Pay' : 'não há')]];
  for (const [a, b] of reg) { pg.drawText(limpo(a), { x: M, y, size: 8.5, font: R, color: CINZA }); for (const l of linhas(b, B, 9, W - 2 * M - 150)) { pg.drawText(limpo(l), { x: M + 150, y, size: 9, font: B, color: NAVY }); y -= 13; } y -= 2; }
  return pdf.saveAsBase64();
}

async function boletoPdfBase64(f) {
  const u = f?.asaas?.bankSlipUrl; if (!u || !/^https:\/\//.test(u)) return null;
  try { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (!r.ok || !/pdf/i.test(r.headers.get('content-type') || '')) return null; const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); } catch { return null; }
}

/** E-mail do encerramento: termo em PDF + boleto (PDF, link, linha digitável e PIX copia e cola). */
export async function enviarQuebra(m, c, por = 'Sistema') {
  const k = c.cancelamento; if (!k) throw erro('Esta empresa não tem contrato cancelado.');
  const cfg = await config(), fat = k.fatura ? { id: k.fatura, ...((await C.faturas().doc(k.fatura).get()).data() || {}) } : null;
  const p = k.previa, emp = cfg.empresa, quando = k.quando || new Date(k.em - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const termo = await termoPdf({ numero: k.termo, c, m, p, emp, motivo: k.motivo, quem: k.quem, fatura: fat, quando: dataBr(quando.slice(0, 10)) + ' ' + quando.slice(11, 16) });
  const anexos = [{ nome: `Termo-de-encerramento-${k.termo}.pdf`, base64: termo }];
  const bol = fat && fat.situacao === 'ABERTA' ? await boletoPdfBase64(fat) : null; if (bol) anexos.push({ nome: `Boleto-multa-${m}.pdf`, base64: bol });
  const pagar = fat && fat.situacao === 'ABERTA' && fat.asaas;
  const corpo = `Olá, ${primeiro(c.responsavel || c.nome)}!\n\nO contrato do ${p.sistema} da ${c.nome} foi encerrado e os acessos ao ${p.sistema} e ao Nexum Pay foram cancelados. O termo de encerramento está anexado.\n\n` +
    (p.multa > 0 ? `${p.explicacao}\n\n${pagar ? `O boleto da multa${bol ? ' está anexado e' : ''} pode ser pago pelo link abaixo, com PIX ou boleto, até ${dataBr(fat.vencimento)}.${fat.asaas.linhaDigitavel ? `\n\nLinha digitável:\n${fat.asaas.linhaDigitavel}` : ''}${fat.asaas.pixCopiaCola ? `\n\nPIX copia e cola:\n${fat.asaas.pixCopiaCola}` : ''}\n\nAssim que o pagamento for confirmado, você recebe o recibo e a nota fiscal neste e-mail.` : fat?.situacao === 'PAGA' ? 'A multa já está paga. Obrigado.' : 'O boleto da multa chega em seguida em outro e-mail.'}` : 'Não há multa a pagar.') +
    '\n\nAs mensalidades já vencidas e não pagas continuam devidas. Se precisar de uma cópia dos dados da empresa, peça ao suporte em até 90 dias.';
  const html = htmlEmail({ titulo: 'Contrato encerrado', destaque: [['Empresa', c.nome], ['Sistema', p.sistema], ['Multa', brl(p.multa)], ...(pagar ? [['Vencimento', dataBr(fat.vencimento)]] : [])], corpo, ...(pagar && fat.asaas.invoiceUrl ? { link: fat.asaas.invoiceUrl, botao: 'Pagar a multa' } : {}) });
  const para = await destinatarios(c), rs = [];
  for (const e of para) rs.push(await enviarEmail(e, `Contrato encerrado · ${p.sistema} · ${c.nome}`, html, anexos).catch((x) => ({ ok: false, motivo: x.message })));
  const ok = rs.some((r) => r?.ok);
  await registrarDisparo({ matricula: m, fatura: k.fatura || '', tipo: 'encerramento', canal: 'email', ok, motivo: rs.find((r) => !r?.ok)?.motivo || (para.length ? '' : 'sem e-mail'), por });
  await C.clientes().doc(m).set({ cancelamento: { ...k, emailEm: agora(), emailOk: ok, emailPara: para } }, { merge: true });
  return { ok, para, anexos: anexos.map((a) => a.nome) };
}

async function avisarSuporte(c, m, p, k, res) {
  const cc = await cfgCanc(), para = [...new Set([cc.suporteEmail, ...env('DONO_EMAIL').split(',')].map((e) => String(e || '').trim().toLowerCase()).filter(emailOk))].slice(0, 5);
  const origem = res.ok === false ? `Não consegui bloquear no ${p.sistema}: ${res.erro}. Bloqueie à mão.` : res.sem ? '' : `Bloqueio no ${p.sistema}: feito${res.logins ? ` (${res.logins} login(s) desativados)` : ''}.`;
  const txt = `${c.nome} (${p.sistema}, matrícula ${m}) cancelou o contrato${k.quem === 'cliente' ? ' pelo app ou pelo sistema' : ` (feito por ${k.por})`}. Multa: ${brl(p.multa)}.${k.motivo ? ` Motivo: ${k.motivo}.` : ''} ${origem}`;
  await notificarDono('CANCELAMENTO', `Contrato cancelado · ${c.nome}`, txt, { matricula: m });
  const html = htmlEmail({ titulo: 'Contrato cancelado', destaque: [['Empresa', c.nome], ['Sistema', p.sistema], ['Multa', brl(p.multa)], ['Termo', k.termo]], corpo: txt + '\n\nO termo e o boleto já foram enviados ao cliente. Confira a ficha no Portal do Dono do Nexum Pay.', link: `${APP_URL()}/dono/`, botao: 'Abrir o Portal do Dono', rodape: 'Aviso interno do Nexum Pay.' });
  for (const e of para) await enviarEmail(e, `Cancelamento: ${c.nome} (${p.sistema})`, html).catch(() => null);
}

// ---------------------------------------------------------------- cancelar
/** Cancela o contrato de uma matrícula. quem: 'cliente' | 'dono'. semMulta: só o dono (ex.: hipóteses sem multa do contrato). */
export async function cancelarContrato(m, { motivo = '', por = 'Sistema', quem = 'cliente', semMulta = false, confirmacao = '' } = {}) {
  if (String(confirmacao).trim().toUpperCase() !== 'CANCELAR') throw erro('Para confirmar, digite CANCELAR.');
  const ref = C.clientes().doc(m), c = (await ref.get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  if (c.cancelamento?.em) throw erro('O contrato desta empresa já foi cancelado.');
  const cc = await cfgCanc(), p = await previa(m, c, cc);
  if (semMulta && p.multa > 0) { p.multaDispensada = p.multa; p.multa = 0; p.explicacao = `Multa de ${brl(p.multaDispensada)} dispensada no Portal do Dono por ${por}.`; p.tipo = 'DISPENSADA'; }
  // trava contra dois cliques: grava o cancelamento antes de criar a cobrança
  const em = agora(), quando = new Date(em - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  await db.runTransaction(async (tx) => { const s = await tx.get(ref); if (s.data()?.cancelamento?.em) throw erro('O contrato desta empresa já foi cancelado.'); tx.set(ref, { cancelamento: { em, por, quem, motivo: texto(motivo, 300), andamento: true } }, { merge: true }); });
  // 1. mensalidades futuras em aberto: canceladas (a multa já conta os meses que faltam)
  const hj = hoje(), canceladas = [];
  for (const d of (await C.faturas().where('matricula', '==', m).get()).docs) {
    const f = d.data(); if (f.situacao !== 'ABERTA' || f.tipo === 'MULTA' || f.vencimento <= hj) continue;
    if (f.asaas?.id) await cancelarBoleto(d.id, 'Cancelamento do contrato').catch(() => null);
    await d.ref.set({ situacao: 'CANCELADA', canceladaEm: agora(), canceladaPor: 'Cancelamento do contrato' }, { merge: true }); canceladas.push(d.id);
  }
  // 2. multa: fatura com boleto e PIX no Asaas
  let fatura = null;
  if (p.multa > 0) {
    fatura = await criarFatura({ matricula: m, valor: p.multa, vencimento: p.vencimentoMulta, tipo: 'MULTA', boleto: true, por,
      descricao: `Multa por cancelamento antecipado: ${p.mesesRestantes} mensalidade(s) restante(s) da fidelidade` });
  }
  // 3. termo, acesso ao Nexum Pay e registro
  const numero = await proximoNumero('encerramento', 'TE');
  const k = { em, quando, por, quem, motivo: texto(motivo, 300), multa: p.multa, fatura: fatura?.id || '', termo: numero, previa: p, mensalidadesCanceladas: canceladas, andamento: false };
  k.hash = await sha256(JSON.stringify({ m, numero, em, multa: p.multa, regra: p.contrato.regra }));
  await ref.set({ cancelamento: k, situacaoAcesso: 'CANCELADO', situacaoAntesCancelamento: c.situacaoAcesso || '', cobrar: false, versaoSessao: (c.versaoSessao || 0) + 1, debitoAuto: null }, { merge: true });
  // 4. bloqueio no sistema (NEXUM RH direto no banco; NexumCell e DATACON pelo servidor deles)
  const res = await aplicarNaOrigem(c, 'cancelar', motivo);
  await ref.set({ cancelamento: { ...k, origem: res } }, { merge: true });
  // 5. e-mail ao cliente (termo + boleto) e aviso ao suporte
  const novo = (await ref.get()).data();
  const envio = await enviarQuebra(m, novo, por).catch((e) => ({ ok: false, erro: e.message }));
  await avisarSuporte(c, m, p, k, res).catch(() => null);
  await registrar('Contrato cancelado', `${m} · ${c.nome} · ${p.sistema} · multa ${brl(p.multa)} · termo ${numero}${res.ok === false ? ' · bloqueio no sistema falhou: ' + res.erro : ''}`, por, m);
  return { ok: true, matricula: m, multa: p.multa, fatura: fatura ? { id: fatura.id, vencimento: fatura.vencimento, invoiceUrl: fatura.asaas?.invoiceUrl || '', erroBoleto: fatura.asaas ? '' : (asaasLigado() ? 'boleto não gerado' : 'Asaas não configurado') } : null, termo: numero, origem: res, email: envio, sandbox: asaasSandbox() };
}

// ---------------------------------------------------------------- ações do dono
export async function bloquearEmpresa(m, { motivo = '', por }) {
  const ref = C.clientes().doc(m), c = (await ref.get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  await ref.set({ situacaoAcesso: c.situacaoAcesso === 'CANCELADO' ? 'CANCELADO' : 'BLOQUEADO', bloqueadoEm: agora(), bloqueadoPor: por, motivoBloqueio: texto(motivo, 200), bloqueioSistema: true, versaoSessao: (c.versaoSessao || 0) + 1, ...(c.situacaoAcesso === 'CANCELADO' ? {} : { situacaoAntesBloqueio: c.situacaoAcesso || '' }) }, { merge: true });
  const res = await aplicarNaOrigem(c, 'bloquear', motivo);
  await registrar('Empresa bloqueada', `${m} · ${c.nome} · ${sistemaDe(c)}${res.ok === false ? ' · falhou no sistema: ' + res.erro : ''}`, por, m);
  return { ok: true, origem: res };
}
export async function desbloquearEmpresa(m, { por }) {
  const ref = C.clientes().doc(m), c = (await ref.get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  if (c.dadosExcluidosEm) throw erro('Os dados desta empresa foram excluídos: não dá para desbloquear.');
  const volta = c.situacaoAcesso === 'CANCELADO' ? (c.situacaoAntesCancelamento || 'LIBERADO') : (c.situacaoAntesBloqueio || 'LIBERADO');
  const upd = { situacaoAcesso: volta === 'BLOQUEADO' || volta === 'CANCELADO' ? 'LIBERADO' : volta, bloqueioSistema: false, desbloqueadoEm: agora(), desbloqueadoPor: por };
  if (c.cancelamento?.em) Object.assign(upd, { cancelamento: null, cancelamentoDesfeito: { ...c.cancelamento, desfeitoEm: agora(), desfeitoPor: por }, cobrar: true });
  await ref.set(upd, { merge: true });
  const res = await aplicarNaOrigem(c, 'desbloquear');
  await registrar(c.cancelamento?.em ? 'Cancelamento desfeito e empresa desbloqueada' : 'Empresa desbloqueada', `${m} · ${c.nome} · ${sistemaDe(c)}${c.cancelamento?.fatura ? ' · a fatura da multa continua: cancele em Faturas se não for cobrar' : ''}`, por, m);
  return { ok: true, origem: res, multaContinua: !!c.cancelamento?.fatura };
}
export async function removerAcessos(m, { por }) {
  const ref = C.clientes().doc(m), c = (await ref.get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  await ref.set({ versaoSessao: (c.versaoSessao || 0) + 1, situacaoAcesso: c.situacaoAcesso === 'CANCELADO' ? 'CANCELADO' : 'BLOQUEADO', situacaoAntesBloqueio: c.situacaoAcesso === 'CANCELADO' ? (c.situacaoAntesBloqueio || '') : (c.situacaoAcesso || ''), acessosRemovidosEm: agora(), acessosRemovidosPor: por }, { merge: true });
  const res = await aplicarNaOrigem(c, 'removerAcessos', 'Acessos removidos pela NEXUM');
  await registrar('Acessos removidos', `${m} · ${c.nome} · ${sistemaDe(c)}${res.logins ? ` · ${res.logins} login(s)` : ''}${res.ok === false ? ' · falhou no sistema: ' + res.erro : ''}`, por, m);
  return { ok: true, origem: res };
}

/** Exclui os dados pessoais e de uso da empresa. Guarda faturas, notas, recibos, contrato, termo e registros (obrigação legal). */
export async function excluirDados(m, { por, confirmacao = '' }) {
  const ref = C.clientes().doc(m), c = (await ref.get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  if (!c.cancelamento?.em) throw erro('Cancele o contrato antes de excluir os dados.');
  if (c.dadosExcluidosEm) throw erro('Os dados desta empresa já foram excluídos.');
  const esperado = 'EXCLUIR ' + (soD(c.doc) || m);
  if (String(confirmacao).trim().toUpperCase().replace(/[.\/-]/g, '') !== esperado.replace(/[.\/-]/g, '')) throw erro(`Para confirmar, digite ${esperado}.`);
  const res = await aplicarNaOrigem(c, 'excluir', 'Exclusão de dados pedida no Portal do Dono');
  let chamados = 0; for (const d of (await C.chamados().where('matricula', '==', m).get()).docs) { await d.ref.delete().catch(() => null); chamados++; }
  // fica: matrícula, origem, razão/nome e CNPJ (aparecem nas notas e nas cobranças), o cancelamento e o termo
  const fica = { matricula: m, origem: c.origem, origemId: c.origemId || '', nome: c.nome || '', razao: c.razao || '', doc: c.doc || '', cancelamento: c.cancelamento, contratoManual: c.contratoManual || null, fidelidade: c.fidelidade || null,
    situacaoAcesso: 'EXCLUIDO', cobrar: false, dadosExcluidosEm: agora(), dadosExcluidosPor: por, versaoSessao: (c.versaoSessao || 0) + 1, criadoEm: c.criadoEm || null };
  await ref.set(fica);
  await registrar('Dados da empresa excluídos', `${m} · ${c.nome} · ${sistemaDe(c)} · ${chamados} atendimento(s) apagado(s)${res.ok === false ? ' · no sistema: ' + res.erro : res.apagados ? ` · ${res.apagados} registro(s) apagados no ${sistemaDe(c)}` : ''}. Guardados: faturas, notas, recibos, contrato, termo e registros.`, por, m);
  return { ok: true, origem: res, chamados };
}

/** Envia por e-mail o contrato que vale para a empresa (link da versão publicada) e a situação dele. */
export async function enviarContrato(m, { por }) {
  const c = (await C.clientes().doc(m).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  const cc = await cfgCanc(), p = await previa(m, c, cc), link = cc.contratos[c.origem] || '';
  if (!link) throw erro('Este cliente não tem sistema de origem com contrato publicado.');
  const corpo = `Olá, ${primeiro(c.responsavel || c.nome)}!\n\nSegue o contrato de uso do ${p.sistema} da ${c.nome}.\n\n` + (p.contrato.permanencia
    ? `O seu contrato tem prazo de ${p.contrato.meses} meses, de ${dataBr(p.contrato.inicio)} a ${dataBr(p.contrato.fim)}. Se cancelar antes do fim, a multa é o valor das mensalidades que faltam, como está no contrato.`
    : 'O seu contrato não tem prazo mínimo: você pode cancelar quando quiser, sem multa.') + `\n\nMensalidade atual: ${brl(p.mensal)}.`;
  const para = await destinatarios(c), html = htmlEmail({ titulo: 'Seu contrato', destaque: [['Empresa', c.nome], ['Sistema', p.sistema], ['Mensalidade', brl(p.mensal)]], corpo, link, botao: 'Ler o contrato' }), rs = [];
  for (const e of para) rs.push(await enviarEmail(e, `Contrato do ${p.sistema} · ${c.nome}`, html).catch((x) => ({ ok: false, motivo: x.message })));
  const ok = rs.some((r) => r?.ok);
  await registrarDisparo({ matricula: m, tipo: 'contrato', canal: 'email', ok, motivo: rs.find((r) => !r?.ok)?.motivo || (para.length ? '' : 'sem e-mail'), por });
  await registrar('Contrato enviado por e-mail', `${m} · ${c.nome} · ${para.join(', ') || 'sem e-mail'}`, por, m);
  return { ok, para, link };
}

/** Ajuste manual do dono: esta empresa tem (ou não) o contrato com permanência; início do prazo opcional. */
export async function marcarContrato(m, { permanencia, inicio, obs, limpar }, por) {
  const ref = C.clientes().doc(m), c = (await ref.get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  if (limpar) { await ref.set({ contratoManual: null }, { merge: true }); await registrar('Contrato: ajuste manual removido', `${m} · ${c.nome}`, por, m); return { ok: true }; }
  if (inicio && !/^\d{4}-\d{2}-\d{2}$/.test(inicio)) throw erro('Data de início inválida.');
  const v = { permanencia: permanencia === true, inicio: inicio || '', obs: texto(obs, 160), por, em: agora() };
  await ref.set({ contratoManual: v }, { merge: true });
  await registrar('Contrato: ajuste manual', `${m} · ${c.nome} · ${v.permanencia ? 'com fidelidade de 12 meses' : 'sem fidelidade'}${v.inicio ? ' desde ' + dataBr(v.inicio) : ''}${v.obs ? ' · ' + v.obs : ''}`, por, m);
  return { ok: true };
}

// ---------------------------------------------------------------- rotas
const normM = (s) => { const t = String(s || '').trim().toUpperCase(); return /^\d{7}$/.test(t) ? 'M' + t : t; };
export const ROTAS_DONO_CANC = {
  async contratoEmpresa(d) { const m = normM(d.matricula), c = (await C.clientes().doc(m).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404); return { previa: await previa(m, c), cancelamento: c.cancelamento || null, contratoManual: c.contratoManual || null, dadosExcluidosEm: c.dadosExcluidosEm || null, situacaoAcesso: c.situacaoAcesso }; },
  async cancelarContrato(d, req, eu) { if (eu.papel !== 'DONO') throw erro('Só o dono pode cancelar contratos.', 403); return cancelarContrato(normM(d.matricula), { motivo: d.motivo, por: eu.nome, quem: 'dono', semMulta: d.semMulta === true, confirmacao: d.confirmacao }); },
  async reenviarQuebra(d, req, eu) { const m = normM(d.matricula), c = (await C.clientes().doc(m).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404); return enviarQuebra(m, c, eu.nome); },
  async bloquearEmpresa(d, req, eu) { if (eu.papel !== 'DONO') throw erro('Só o dono pode bloquear.', 403); return bloquearEmpresa(normM(d.matricula), { motivo: d.motivo, por: eu.nome }); },
  async desbloquearEmpresa(d, req, eu) { if (eu.papel !== 'DONO') throw erro('Só o dono pode desbloquear.', 403); return desbloquearEmpresa(normM(d.matricula), { por: eu.nome }); },
  async removerAcessos(d, req, eu) { if (eu.papel !== 'DONO') throw erro('Só o dono pode remover os acessos.', 403); return removerAcessos(normM(d.matricula), { por: eu.nome }); },
  async excluirDados(d, req, eu) { if (eu.papel !== 'DONO') throw erro('Só o dono pode excluir dados.', 403); return excluirDados(normM(d.matricula), { por: eu.nome, confirmacao: d.confirmacao }); },
  async enviarContrato(d, req, eu) { return enviarContrato(normM(d.matricula), { por: eu.nome }); },
  async marcarContrato(d, req, eu) { if (eu.papel !== 'DONO') throw erro('Só o dono pode mudar isso.', 403); return marcarContrato(normM(d.matricula), d, eu.nome); },
};

/** App do cliente: prévia e cancelamento de uma das contratações do mesmo CNPJ (precisa estar liberada). */
export function rotaClienteCancelamento(exigirCliente, grupoCnpj) {
  return async function cancelamento(d, req) {
    const eu = await exigirCliente(req), g = await grupoCnpj(eu), m = normM(d.matricula || eu.matricula), c = g.find((x) => x.matricula === m);
    if (!c || c.situacaoAcesso !== 'LIBERADO') throw erro('Contratação não encontrada neste CNPJ.', 404);
    if (d.acao === 'cancelar') return cancelarContrato(m, { motivo: d.motivo, por: `Cliente (${texto(d.nome || eu.responsavel || eu.nome, 80)})`, quem: 'cliente', confirmacao: d.confirmacao });
    return { previa: await previa(m, c), empresas: g.filter((x) => x.situacaoAcesso === 'LIBERADO').map((x) => ({ matricula: x.matricula, nome: x.nome, sistema: sistemaDe(x) })) };
  };
}

/** NEXUM RH: o administrador logado cancela o contrato da empresa dele dentro do RH (rota /api/rh/cancelamento). */
export async function cancelamentoRh(token, auth, d) {
  let t; try { t = await auth.verifyIdToken(token); } catch { throw erro('Entre de novo no NEXUM RH.', 401, 'sessao'); }
  const u = (await db.collection('users').doc(t.uid).get()).data();
  if (!u || u.tipo !== 'rh' || u.ativo !== true || !u.tenantId || u.role !== 'admin') throw erro('Só o administrador da empresa pode cancelar o contrato.', 403);
  if (u.exige2 === true && Number(u.ok2 || 0) !== Number(t.auth_time || -1)) throw erro('Confirme o código da verificação em duas etapas no NEXUM RH e tente de novo.', 403);
  const ix = (await C.indice().doc(`NEXUM_RH_${String(u.tenantId).replace(/\//g, '_')}`).get()).data(), m = ix?.matricula, c = m ? (await C.clientes().doc(m).get()).data() : null;
  if (!c) throw erro('A sua empresa ainda não está no Nexum Pay. Fale com o suporte para cancelar.', 404);
  if (d?.acao === 'cancelar') return cancelarContrato(m, { motivo: d.motivo, por: `Administrador do RH (${String(t.email || u.nome || '').toLowerCase()})`, quem: 'cliente', confirmacao: d.confirmacao });
  return { previa: await previa(m, c) };
}
