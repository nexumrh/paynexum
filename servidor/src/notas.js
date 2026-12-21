// Nota fiscal (NFS-e) das faturas pagas: acompanha a nota emitida pelo Asaas, aceita a nota anexada pelo Dono
// (número + link da prefeitura ou o PDF) e mostra nos dois lados: app do cliente e NEXUM PAY Dono.
import { C, erro, agora, texto, registrar, config, brl, nomeComp, dataBr, ORIGENS } from './base.js';
import { asaas, asaasLigado } from './asaas.js';
import { enviarEmail, htmlEmail, registrarDisparo, linkApp } from './mensagens.js';
import { notaServicoPdf, dadosDaFatura } from './nota-doc.js';

// status do Asaas → situação mostrada nas telas
const ST = { SCHEDULED: 'EMISSAO', SYNCHRONIZED: 'EMISSAO', AUTHORIZATION_PENDING: 'EMISSAO', PROCESSING_CANCELLATION: 'EMISSAO', AUTHORIZED: 'AUTORIZADA', CANCELLATION_DENIED: 'AUTORIZADA', CANCELED: 'CANCELADA', ERROR: 'ERRO' };
const FINAL = ['AUTHORIZED', 'CANCELED', 'ERROR'];
const MAX_PDF = 950000; // base64 (~700 KB de PDF): cabe num documento do Firestore

export function situacaoNota(nf) {
  if (!nf) return null;
  if (nf.manual) return 'AUTORIZADA';
  if (nf.erro && !nf.id) return 'ERRO';
  return ST[nf.status] || (nf.pdfUrl ? 'AUTORIZADA' : 'EMISSAO');
}

/** A nota como as telas mostram. Para o cliente, erro vira "em preparação" e nota cancelada não aparece. */
export function notaPub(f, dono = false) {
  const nf = f?.nfse, s = situacaoNota(nf);
  if (!s) return null;
  if (!dono && s === 'CANCELADA') return null;
  if (!dono && s === 'ERRO') return { situacao: 'EMISSAO', numero: '', pdfUrl: '', temArquivo: false };
  const base = { situacao: s, numero: nf.numero || '', pdfUrl: s === 'AUTORIZADA' ? nf.pdfUrl || '' : '', temArquivo: !!nf.arquivo, emitidaEm: nf.emitidaEm || null, manual: !!nf.manual };
  return dono ? { ...base, xmlUrl: nf.xmlUrl || '', erro: nf.erro || '', asaasId: nf.id || '', por: nf.por || '', avisado: !!nf.avisado } : base;
}

/** E-mail ao cliente: a nota fiscal da parcela paga está disponível.
 *  Contrato encerrado (multa ou cliente cancelado): o cliente não entra mais no Nexum Pay, então a nota vai no próprio e-mail
 *  (PDF anexado quando o Dono anexou o arquivo; senão o link da nota no Asaas/prefeitura). */
async function avisarNota(fid, f) {
  const cfg = await config();
  if (cfg.nfse.avisarCliente === false) return;
  const cli = (await C.clientes().doc(f.matricula).get()).data() || {};
  const ref = f.competencia ? nomeComp(f.competencia) : f.descricao, nf = f.nfse || {}, sis = ORIGENS[f.origem]?.nome || 'NEXUM';
  const encerrado = f.tipo === 'MULTA' || !!cli.cancelamento?.em;
  let ok = false, motivo = '';
  try {
    let anexos = [];
    if (encerrado && nf.arquivo) { const a = (await C.notas().doc(fid).get()).data(); if (a?.b64) anexos = [{ nome: a.nome || 'Nota-fiscal.pdf', base64: a.b64 }]; }
    const pdfUrl = /^https:\/\//.test(nf.pdfUrl || '') ? nf.pdfUrl : '';
    const corpo = encerrado
      ? `Olá!\n\nA nota fiscal de serviço ${f.tipo === 'MULTA' ? 'da multa de encerramento do contrato' : 'do seu pagamento'} do ${sis} já está disponível.${anexos.length ? ' O PDF da nota está anexado a este e-mail.' : pdfUrl ? ' Use o botão abaixo para ver ou baixar a nota.' : ''}\n\nGuarde este e-mail: como o contrato foi encerrado, o acesso ao Nexum Pay não fica mais disponível.`
      : `Olá!\n\nA nota fiscal de serviço da sua mensalidade do ${sis} já está disponível. Abra o Nexum Pay, entre em Faturas → Pagas e toque na parcela para ver ou baixar a nota.\n\nObrigado por ser cliente NEXUM.`;
    const r = await enviarEmail(cli.email, `Nota fiscal disponível · ${ref}`, htmlEmail({ titulo: 'Nota fiscal disponível', destaque: [['Referência', ref], ['Valor pago', brl(f.valorPago ?? f.valor)], ['Nota fiscal', nf.numero ? 'nº ' + nf.numero : 'emitida']],
      corpo, ...(encerrado ? (pdfUrl && !anexos.length ? { link: pdfUrl, botao: 'Ver a nota fiscal' } : {}) : { link: linkApp(), botao: 'Ver a nota no Nexum Pay' }) }), anexos);
    ok = !!r.ok; motivo = r.motivo || '';
  } catch (e) { motivo = texto(e.message, 200); }
  await registrarDisparo({ matricula: f.matricula, fatura: fid, tipo: 'nota', canal: 'email', ok, motivo });
  await C.faturas().doc(fid).set({ nfse: { ...nf, avisado: ok || !!nf.avisado } }, { merge: true });
}

/** Aplica na fatura o objeto "invoice" do Asaas (webhook ou consulta). */
export async function aplicarInvoice(fid, inv) {
  const ref = C.faturas().doc(fid), f = (await ref.get()).data();
  if (!f || f.nfse?.manual) return f?.nfse || null;
  const ant = f.nfse || {};
  const nf = { ...ant, id: inv.id || ant.id, status: inv.status || ant.status, numero: inv.number ? String(inv.number) : ant.numero || '', pdfUrl: inv.pdfUrl || ant.pdfUrl || '', xmlUrl: inv.xmlUrl || ant.xmlUrl || '',
    conferidaEm: agora(), erro: inv.status === 'ERROR' ? texto(inv.statusDescription || 'A prefeitura recusou a emissão.', 300) : '' };
  if (inv.status === 'AUTHORIZED' && !nf.emitidaEm) nf.emitidaEm = agora();
  await ref.set({ nfse: nf }, { merge: true });
  if (inv.status === 'AUTHORIZED' && ant.status !== 'AUTHORIZED') await registrar('Nota fiscal emitida', `${f.matricula} · ${fid} · NFS-e ${nf.numero || ''}`, 'Asaas', f.matricula);
  if (inv.status === 'AUTHORIZED' && !ant.avisado) await avisarNota(fid, { ...f, nfse: nf }).catch(() => null);
  return nf;
}

/** Consulta a nota no Asaas (só leitura) quando ela ainda está em emissão. */
export async function conferirNota(fid, f, minimo = 0) {
  const nf = f?.nfse;
  if (!nf?.id || nf.manual || !asaasLigado() || FINAL.includes(nf.status)) return nf || null;
  if (minimo && (nf.conferidaEm || 0) > agora() - minimo) return nf;
  return aplicarInvoice(fid, await asaas('/invoices/' + nf.id));
}

/** Rotina: confere as notas que ainda estão em emissão. */
export async function conferirNotasPendentes(limite = 20) {
  if (!asaasLigado()) return { conferidas: 0 };
  const pend = (await C.faturas().where('situacao', '==', 'PAGA').get()).docs.filter((d) => { const n = d.data().nfse; return n?.id && !n.manual && !FINAL.includes(n.status) && (n.conferidaEm || 0) < agora() - 50 * 60e3; }).slice(0, limite);
  let conferidas = 0;
  for (const d of pend) { try { await conferirNota(d.id, d.data()); conferidas++; } catch { } }
  return { conferidas };
}

/** Webhook do Asaas com eventos INVOICE_* (nota fiscal). */
export async function webhookNota(inv) {
  if (!inv?.id) return { ok: true, ignorado: true };
  const ref = String(inv.externalReference || '');
  let fid = ref.startsWith('npay:') ? ref.slice(5) : '';
  if (!fid) fid = (await C.faturas().where('nfse.id', '==', inv.id).get()).docs[0]?.id || '';
  if (!fid) return { ok: true, semFatura: true };
  await aplicarInvoice(fid, inv);
  return { ok: true, nota: true };
}

/** Arquivo da nota para baixar: PDF anexado pelo Dono ou link. */
export async function arquivoNota(fid, f) {
  const nf = f.nfse || {};
  if (nf.arquivo) {
    const a = (await C.notas().doc(fid).get()).data();
    if (a?.b64) return { nome: a.nome || `Nota-fiscal-${nf.numero || fid}.pdf`, base64: a.b64 };
  }
  if (nf.pdfUrl && situacaoNota(nf) === 'AUTORIZADA') return { url: nf.pdfUrl };
  return { situacao: situacaoNota(nf) };
}

/** Rotas do Dono para a nota de uma fatura. */
export async function notaDono(d, eu) {
  const fid = String(d.id || ''), ref = C.faturas().doc(fid), f = (await ref.get()).data();
  if (!f) throw erro('Fatura não encontrada.', 404);
  const acao = d.acao || 'ver';
  if (acao === 'ver') return { nota: notaPub(f, true) };
  if (acao === 'baixar') return arquivoNota(fid, f);
  if (acao === 'conferir') { if (!f.nfse?.id) throw erro('Esta fatura não tem nota do Asaas para conferir.'); const nf = await conferirNota(fid, f); return { nota: notaPub({ nfse: nf }, true) }; }
  if (acao === 'avisar') { if (situacaoNota(f.nfse) !== 'AUTORIZADA') throw erro('A nota ainda não foi emitida.'); await avisarNota(fid, f); return { ok: true, nota: notaPub((await ref.get()).data(), true) }; }
  if (f.situacao !== 'PAGA') throw erro('A nota fiscal fica disponível depois que a fatura é paga.');
  if (acao === 'modelo') { const cli = (await C.clientes().doc(f.matricula).get()).data() || {}; const dd = dadosDaFatura({ id: fid, f, cli: { ...cli, matricula: f.matricula }, cfg: await config() }); return { nome: `${dd.numero ? 'Nota-fiscal-' + dd.numero : 'Demonstrativo-' + dd.controle}.pdf`, base64: await notaServicoPdf(dd), oficial: !!dd.numero }; }
  if (acao === 'anexar') {
    if (f.nfse?.id && situacaoNota(f.nfse) === 'AUTORIZADA') throw erro('Esta fatura já tem a nota emitida pelo Asaas.');
    const numero = texto(d.numero, 40), link = String(d.link || '').trim(), pdf = String(d.pdf || '').replace(/^data:[^,]*,/, '');
    if (!numero) throw erro('Informe o número da nota fiscal.');
    if (link && !/^https:\/\/[^\s]+$/i.test(link)) throw erro('O link da nota precisa começar com https://');
    if (!link && !pdf) throw erro('Anexe o PDF da nota ou cole o link da prefeitura.');
    if (pdf && (pdf.length > MAX_PDF || !pdf.startsWith('JVBER'))) throw erro(pdf.length > MAX_PDF ? 'O PDF passa de 700 KB. Use o link da prefeitura.' : 'O arquivo precisa ser um PDF.');
    if (pdf) await C.notas().doc(fid).set({ b64: pdf, nome: `Nota-fiscal-${numero.replace(/[^\w-]/g, '')}.pdf`, matricula: f.matricula, em: agora(), por: eu?.nome || 'Dono' });
    const nf = { manual: true, numero, pdfUrl: link, arquivo: !!pdf, emitidaEm: /^\d{4}-\d{2}-\d{2}$/.test(d.data || '') ? new Date(d.data + 'T12:00:00-03:00').getTime() : agora(), por: eu?.nome || 'Dono', em: agora(), avisado: false };
    await ref.set({ nfse: nf }, { merge: true });
    await registrar('Nota fiscal anexada', `${f.matricula} · ${fid} · nº ${numero}${pdf ? ' · PDF' : ' · link'}`, eu?.nome || 'Dono', f.matricula);
    if (d.avisar !== false) await avisarNota(fid, { ...f, nfse: nf }).catch(() => null);
    return { ok: true, nota: notaPub((await ref.get()).data(), true) };
  }
  if (acao === 'remover') {
    if (!f.nfse?.manual) throw erro('Só a nota anexada à mão pode ser removida aqui.');
    if (f.nfse.arquivo) await C.notas().doc(fid).delete().catch(() => null);
    await ref.set({ nfse: null }, { merge: true });
    await registrar('Nota fiscal removida', `${f.matricula} · ${fid} · nº ${f.nfse.numero || ''}`, eu?.nome || 'Dono', f.matricula);
    return { ok: true, nota: null };
  }
  throw erro('Ação desconhecida.');
}

/** Lista para a tela "Notas fiscais" do Dono. */
export async function listaNotas(d, todos) {
  let fs = (await todos(C.faturas())).filter((f) => f.situacao === 'PAGA');
  if (/^\d{4}-\d{2}$/.test(d.mes || '')) fs = fs.filter((f) => String(f.pagoData || '').slice(0, 7) === d.mes);
  if (d.origem) fs = fs.filter((f) => f.origem === d.origem);
  const cl = Object.fromEntries((await todos(C.clientes())).map((c) => [c.id, c.nome]));
  const itens = fs.map((f) => ({ id: f.id, matricula: f.matricula, clienteNome: cl[f.matricula] || f.matricula, origem: f.origem, competencia: f.competencia || '', descricao: f.descricao || '', valorPago: f.valorPago ?? f.valor, pagoData: f.pagoData || '', forma: f.forma || '', recibo: f.recibo || '', nota: notaPub(f, true) }))
    .sort((a, b) => String(b.pagoData).localeCompare(String(a.pagoData)));
  const sit = (x) => x.nota?.situacao || 'SEM';
  const filtro = d.situacao ? itens.filter((x) => sit(x) === d.situacao) : itens;
  const cont = itens.reduce((o, x) => ((o[sit(x)] = (o[sit(x)] || 0) + 1), o), {});
  return { itens: filtro.slice(0, 1500), contagem: cont, asaasNota: (await config()).nfse.ligada };
}
export { dataBr };
