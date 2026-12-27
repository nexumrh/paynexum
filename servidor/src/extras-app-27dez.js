// NEXUM PAY · extras do app do cliente (27/12/2026)
//   Indique e ganhe: link de indicação, indicados, quem já virou cliente e o desconto acumulado (30% por indicado, configurável).
//   Pacote do contador: pagamentos, recibos e notas do ano (ou do mês) num PDF só, ou enviados todo mês ao e-mail do contador.
//   Linha do tempo do contrato: plano, valor, reajuste, fidelidade e descontos, com data.
//   Anexos do chat: foto ou print (e PDF pequeno) que o cliente manda no suporte; a equipe vê pelo CRM/Portal do Dono.
// Nada aqui cobra, dá desconto sozinho ou muda fatura: o desconto da indicação é mostrado e quem aplica é a equipe (Solution).
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { C, db, erro, config, agora, hoje, texto, r2, brl, dataBr, nomeComp, soD, emailOk, docFmt, exigirCliente, registrar, notificarDono, ORIGENS, addMeses, competencia, limparCacheConfig } from './base.js';
import { grupoCnpj } from './cliente.js';
import { reciboPdf } from './pdf.js';
import { notaServicoPdf, dadosDaFatura } from './nota-doc.js';
import { enviarEmail, htmlEmail, emailLigado } from './mensagens.js';

export const EXTRAS_VERSAO = 'EX-27-dez';
const SITE = 'https://vendas.nexumdp.com.br/';

/** Contratações do mesmo CNPJ que o cliente pode ver (a do login sempre; as outras só liberadas). */
async function grupoVisivel(c) { return (await grupoCnpj(c)).filter((x) => x.matricula === c.matricula || x.situacaoAcesso === 'LIBERADO'); }
async function alvoDo(c, matricula) {
  const g = await grupoVisivel(c);
  if (!matricula) return { g, alvos: g };
  const x = g.find((y) => y.matricula === String(matricula));
  if (!x) throw erro('Contratação não encontrada.', 404);
  return { g, alvos: [x] };
}

/* =================================================================== Indique e ganhe */
export const IND_PADRAO = { ligado: true, pct: 30, texto: 'Indique uma empresa para a NEXUM. Quando ela virar cliente (primeira mensalidade paga), você ganha 30% de desconto numa mensalidade. Os descontos se somam.' };
export const cfgIndicacao = (cfg) => ({ ...IND_PADRAO, ...(cfg.indicacao || {}) });
const limpaCod = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
/** Código de indicação: o mesmo do NEXUM RH (id da empresa) quando houver; senão a matrícula do Nexum Pay. */
export function codigosDe(g) {
  const rh = g.find((x) => x.origem === 'NEXUM_RH' && x.origemId);
  const principal = limpaCod(rh ? rh.origemId : g[0].matricula);
  const todos = new Set([principal]);
  for (const x of g) { todos.add(limpaCod(x.matricula)); if (x.origemId) { todos.add(String(x.origemId)); todos.add(String(x.origemId).toLowerCase()); todos.add(limpaCod(x.origemId)); } }
  return { principal, todos: [...todos].filter(Boolean).slice(0, 10) };
}
const d8 = (v) => soD(v).slice(-8);
async function consulta(col, campo, valores) {
  if (!valores.length) return [];
  try { return (await db.collection(col).where(campo, 'in', valores).get()).docs.map((q) => ({ id: q.id, ...q.data() })); } catch (e) { return []; }
}
/** Empresa indicada que já pagou a primeira mensalidade no Nexum Pay (pelo id da empresa do NEXUM RH ou pelo CNPJ). */
async function pagou(tenantId, cnpj) {
  const cls = [];
  if (tenantId) cls.push(...(await C.clientes().where('origemId', '==', tenantId).get()).docs.map((q) => q.id));
  if (soD(cnpj).length >= 11) cls.push(...(await C.clientes().where('doc', '==', soD(cnpj)).get()).docs.map((q) => q.id));
  for (const m of [...new Set(cls)].slice(0, 6)) {
    const fs = (await C.faturas().where('matricula', '==', m).get()).docs.map((q) => q.data()).filter((f) => f.situacao === 'PAGA').sort((a, b) => String(a.pagoData).localeCompare(String(b.pagoData)));
    if (fs.length) return fs[0].pagoData || hoje();
  }
  return '';
}
const nomeCurto = (s) => texto(s, 60) || 'Empresa indicada';
/** Indicados de um grupo (CNPJ): empresas que entraram pelo link, indicações feitas pelo NEXUM RH e contatos pelo link. */
export async function indicadosDe(g) {
  const { todos } = codigosDe(g), tids = g.filter((x) => x.origem === 'NEXUM_RH' && x.origemId).map((x) => x.origemId), meusDocs = new Set(g.map((x) => soD(x.doc)));
  const [tens, leads, form] = await Promise.all([consulta('tenants', 'indicadoPor', todos), consulta('leads', 'indicadoPor', todos), consulta('indicacoes', 'tid', tids.slice(0, 10))]);
  const itens = [], usados = new Set();
  for (const t of tens) {
    if (tids.includes(t.id) || meusDocs.has(soD(t.cnpj))) continue; // a própria empresa não conta
    usados.add('t:' + t.id); if (t.telefone) usados.add('w:' + d8(t.telefone)); if (t.cnpj) usados.add('d:' + soD(t.cnpj)); if (t.email) usados.add('e:' + String(t.email).toLowerCase());
    const pg = await pagou(t.id, t.cnpj);
    itens.push({ id: 't:' + t.id, empresa: nomeCurto(t.nome), desde: String(t.criadoEm || '').slice(0, 10) || null, situacao: pg ? 'cliente' : t.trial ? 'teste' : t.cancelado || t.excluido ? 'encerrada' : 'aguardando', clienteDesde: pg || null, fonte: 'link' });
  }
  for (const x of form) {
    if ((x.whatsapp && usados.has('w:' + d8(x.whatsapp))) || (x.email && usados.has('e:' + String(x.email).toLowerCase())) || (x.cnpj && usados.has('d:' + soD(x.cnpj)))) continue;
    if (x.whatsapp) usados.add('w:' + d8(x.whatsapp));
    const st = String(x.status || 'nova'), pg = st === 'cliente' && x.tenantId ? await pagou(x.tenantId, x.cnpj) : '';
    itens.push({ id: 'i:' + x.id, empresa: nomeCurto(x.empresa), desde: String(x.criadoEm || '').slice(0, 10) || null, situacao: pg ? 'cliente' : st === 'perdida' ? 'encerrada' : st === 'teste' ? 'teste' : st === 'cliente' ? 'aguardando' : 'contato', clienteDesde: pg || null, fonte: 'sistema' });
  }
  for (const l of leads) {
    if (l.whatsapp && usados.has('w:' + d8(l.whatsapp))) continue;
    if (l.whatsapp) usados.add('w:' + d8(l.whatsapp));
    itens.push({ id: 'l:' + l.id, empresa: nomeCurto(l.empresa || l.nome), desde: String(l.em || '').slice(0, 10) || null, situacao: l.status === 'perdido' ? 'encerrada' : 'contato', clienteDesde: null, fonte: 'link' });
  }
  return itens.sort((a, b) => String(b.desde || '').localeCompare(String(a.desde || '')));
}
/** Resumo do desconto: cada indicado que virou cliente vale pct% de uma mensalidade. Usado = o que a equipe já aplicou. */
export function descontoIndicacao(itens, g, ci) {
  const convertidos = itens.filter((x) => x.situacao === 'cliente').length, base = g[0];
  const mensal = Number(base.valorMensal) || 0, pctTotal = convertidos * ci.pct;
  const acumulado = r2(mensal * pctTotal / 100), usado = r2(g.reduce((t, x) => t + (Number(x.indicacaoUsado?.valor) || 0), 0));
  return { convertidos, pct: ci.pct, pctTotal, mensal, acumulado, usado, saldo: r2(Math.max(0, acumulado - usado)) };
}

/* =================================================================== Pacote do contador */
const FORMA = { PIX: 'PIX', BOLETO: 'Boleto', CARTAO: 'Cartão', CREDIT_CARD: 'Cartão', DINHEIRO: 'Dinheiro', MANUAL: 'Baixa manual', TRANSFERENCIA: 'Transferência' };
const WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const limpo = (s) => String(s ?? '').replace(/[–—]/g, '-').replace(/./gu, (ch) => (ch.charCodeAt(0) <= 255 || WIN.includes(ch) ? ch : '?'));
async function faturasPagas(alvos, ano, mes) {
  const out = [];
  for (const x of alvos) {
    const l = (await C.faturas().where('matricula', '==', x.matricula).get()).docs.map((q) => ({ id: q.id, ...q.data(), _cli: x }))
      .filter((f) => f.situacao === 'PAGA' && String(f.pagoData || '').slice(0, mes ? 7 : 4) === (mes || String(ano)));
    out.push(...l);
  }
  return out.sort((a, b) => String(a.pagoData).localeCompare(String(b.pagoData)));
}
async function notaPdfDe(f, cfg) {
  const nf = f.nfse || {};
  if (nf.arquivo) { const a = (await C.notas().doc(f.id).get()).data(); if (a?.b64) return { b64: a.b64, oficial: true }; }
  if (nf.pdfUrl && /^https:\/\//.test(nf.pdfUrl)) {
    try {
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000), r = await fetch(nf.pdfUrl, { signal: ac.signal }); clearTimeout(t);
      if (r.ok && String(r.headers.get('content-type') || '').includes('pdf')) { const b = new Uint8Array(await r.arrayBuffer()); return { bytes: b, oficial: true }; }
    } catch (e) { }
  }
  const dd = dadosDaFatura({ id: f.id, f, cli: { ...f._cli, matricula: f.matricula }, cfg });
  return { b64: await notaServicoPdf(dd), oficial: !!dd.numero };
}
/** PDF único: resumo dos pagamentos e, em seguida, o recibo e a nota de cada pagamento. */
export async function montarPacote(c, { ano, mes, matricula } = {}) {
  const cfg = await config(), { alvos } = await alvoDo(c, matricula);
  ano = Number(ano) || Number(hoje().slice(0, 4));
  if (mes && !/^\d{4}-\d{2}$/.test(String(mes))) throw erro('Mês inválido.');
  const fs = (await faturasPagas(alvos, ano, mes)).slice(0, 40);
  const pdf = await PDFDocument.create(), R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const NAVY = rgb(0.03, 0.09, 0.22), AZUL = rgb(0.09, 0.39, 0.94), CINZA = rgb(0.39, 0.45, 0.55), LINHA = rgb(0.86, 0.9, 0.96), W = 595.28, H = 841.89, M = 40;
  let pg, y;
  const tx = (s, x, yy, o = {}) => pg.drawText(limpo(s), { x, y: yy, size: o.s || 9, font: o.b ? B : R, color: o.c || NAVY });
  const larg = (s, o = {}) => (o.b ? B : R).widthOfTextAtSize(limpo(s), o.s || 9);
  const corta = (s, max, o = {}) => { s = limpo(s); while (s.length > 1 && larg(s, o) > max) s = s.slice(0, -2) + '.'; return s; };
  const titulo = mes ? `Pagamentos de ${nomeComp(mes)}` : `Pagamentos de ${ano}`;
  const emp = alvos[0], cols = [['Pago em', 58], ['Sistema', 70], ['Referência', 120], ['Forma', 60], ['Recibo', 82], ['Nota', 62], ['Valor', 63]];
  const novaPagina = () => {
    pg = pdf.addPage([W, H]);
    pg.drawRectangle({ x: 0, y: H - 92, width: W, height: 92, color: NAVY }); pg.drawRectangle({ x: 0, y: H - 95, width: W, height: 3, color: AZUL });
    tx('NEXUM', M, H - 44, { s: 18, b: true, c: rgb(1, 1, 1) }); tx('PAY', M + larg('NEXUM ', { s: 18, b: true }), H - 44, { s: 18, b: true, c: rgb(0.5, 0.71, 1) });
    tx('PACOTE DO CONTADOR', W - M - larg('PACOTE DO CONTADOR', { s: 13, b: true }), H - 42, { s: 13, b: true, c: rgb(1, 1, 1) });
    tx(titulo, W - M - larg(titulo, { s: 9.5 }), H - 60, { s: 9.5, c: rgb(0.78, 0.84, 0.95) });
    tx(cfg.empresa.razao || cfg.empresa.nome || 'NEXUM', M, H - 64, { s: 8.5, c: rgb(0.78, 0.84, 0.95) });
    y = H - 122;
  };
  const cabTabela = () => { let x = M; pg.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: rgb(0.95, 0.97, 1) }); for (const [n, w] of cols) { tx(n.toUpperCase(), x + 4, y, { s: 7.5, b: true, c: CINZA }); x += w; } y -= 22; };
  novaPagina();
  tx(emp.razao || emp.nome, M, y, { s: 13, b: true }); y -= 16;
  tx([emp.doc ? (soD(emp.doc).length === 14 ? 'CNPJ ' : 'CPF ') + docFmt(emp.doc) : '', 'Matrícula ' + alvos.map((x) => x.matricula).join(', ')].filter(Boolean).join('   ·   '), M, y, { s: 9, c: CINZA }); y -= 14;
  tx(`Gerado em ${dataBr(hoje())} pelo app Nexum Pay. Valores pagos pela empresa à NEXUM pelas licenças de uso de software.`, M, y, { s: 8.5, c: CINZA }); y -= 26;
  const total = r2(fs.reduce((t, f) => t + (Number(f.valorPago ?? f.valor) || 0), 0));
  pg.drawRectangle({ x: M, y: y - 30, width: W - 2 * M, height: 46, color: rgb(0.95, 0.97, 1), borderColor: LINHA, borderWidth: 1 });
  tx('TOTAL PAGO NO PERÍODO', M + 14, y + 2, { s: 7.5, b: true, c: CINZA }); tx(brl(total), M + 14, y - 18, { s: 16, b: true, c: rgb(0.02, 0.5, 0.3) });
  const qt = `${fs.length} pagamento${fs.length === 1 ? '' : 's'}`; tx(qt, W - M - 14 - larg(qt, { s: 10, b: true }), y - 10, { s: 10, b: true }); y -= 56;
  if (!fs.length) { tx('Nenhum pagamento confirmado neste período.', M, y, { s: 10, c: CINZA }); }
  else {
    cabTabela();
    for (const f of fs) {
      if (y < 70) { novaPagina(); cabTabela(); }
      const sis = ORIGENS[f._cli.origem]?.nome || 'NEXUM', ref = f.competencia ? 'Mensalidade ' + nomeComp(f.competencia) : f.descricao || 'Cobrança';
      const nota = f.nfse?.numero ? 'Nº ' + f.nfse.numero : 'Demonstrativo';
      const vals = [dataBr(f.pagoData), sis, ref, FORMA[f.forma] || f.forma || '-', f.recibo || f.id, nota, brl(f.valorPago ?? f.valor)];
      let x = M; vals.forEach((v, i) => { const w = cols[i][1]; const s = corta(v, w - 8); tx(s, i === 6 ? x + w - 4 - larg(s) : x + 4, y, { s: 8.5, b: i === 6 }); x += w; });
      pg.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 0.5, color: LINHA }); y -= 18;
    }
    y -= 8; if (y < 80) novaPagina();
    tx('Nas páginas seguintes: o recibo e a nota de cada pagamento, na mesma ordem. "Demonstrativo" = nota de serviço sem número oficial (sem valor fiscal);', M, y, { s: 7.5, c: CINZA }); y -= 11;
    tx('quando a nota oficial da prefeitura sai, ela substitui o demonstrativo no próximo pacote.', M, y, { s: 7.5, c: CINZA });
  }
  const anexar = async (src) => { try { const d = await PDFDocument.load(src.bytes || src.b64, { ignoreEncryption: true }); const ps = await pdf.copyPages(d, d.getPageIndices()); ps.forEach((p) => pdf.addPage(p)); return true; } catch (e) { return false; } };
  for (const f of fs) {
    await anexar({ b64: await reciboPdf({ id: f.id, f, cli: f._cli, emp: cfg.empresa, numero: f.recibo || f.id }) });
    await anexar(await notaPdfDe(f, cfg));
  }
  const nome = `Pacote-contador-${limpaCod(emp.nome).slice(0, 20) || 'empresa'}-${mes || ano}.pdf`;
  return { nome, base64: await pdf.saveAsBase64(), pagamentos: fs.length, total };
}
const contadorPub = (c) => ({ email: c.contador?.email || '', mensal: !!c.contador?.mensal, ultimoEnvio: c.contador?.ultimoEnvio || '', ultimoErro: c.contador?.ultimoErro || '', emailLigado: emailLigado() });
async function enviarPacote(c, p, para, periodo) {
  const cfg = await config();
  return enviarEmail(para, `Pagamentos ${c.razao || c.nome} · ${periodo} · NEXUM`, htmlEmail({ titulo: 'Pacote do contador', destaque: [['Empresa', c.razao || c.nome], ['Período', periodo], ['Total pago', brl(p.total)]],
    corpo: `Olá!\n\nSegue em anexo, num PDF só, o resumo dos pagamentos de ${c.razao || c.nome} à ${cfg.empresa.razao || cfg.empresa.nome || 'NEXUM'} no período (${p.pagamentos} pagamento${p.pagamentos === 1 ? '' : 's'}), com o recibo e a nota de cada um.\n\nEste envio foi pedido pela empresa no app Nexum Pay. Para parar de receber, peça à empresa que desligue o envio mensal no app.`,
    rodape: 'Você recebeu este e-mail porque a empresa cadastrou este endereço como o do contador no Nexum Pay.' }), [{ nome: p.nome, base64: p.base64 }], { nome: 'NEXUM PAY' });
}
/** Rotina diária: do dia 5 em diante, manda o pacote do mês anterior a quem ligou o envio mensal. Sem o Brevo, não faz nada. */
export async function contadorMensal() {
  if (!emailLigado()) return { semEmail: true };
  const dia = hoje(); if (Number(dia.slice(8, 10)) < 5) return { cedo: true };
  const ant = addMeses(competencia(dia), -1);
  const cls = (await C.clientes().where('contador.mensal', '==', true).get()).docs.map((q) => ({ matricula: q.id, ...q.data() })).filter((c) => c.situacaoAcesso === 'LIBERADO' && emailOk(c.contador?.email) && c.contador?.ultimoEnvio !== ant);
  let enviados = 0;
  for (const c of cls.slice(0, 15)) {
    try {
      const p = await montarPacote(c, { mes: ant, matricula: c.matricula }), r = p.pagamentos ? await enviarPacote(c, p, c.contador.email, nomeComp(ant)) : { ok: true, vazio: true };
      await C.clientes().doc(c.matricula).set({ contador: { ...c.contador, ultimoEnvio: r.ok ? ant : c.contador.ultimoEnvio || '', ultimoErro: r.ok ? '' : texto(r.motivo, 140), ultimoEnvioEm: agora() } }, { merge: true });
      if (r.ok && !r.vazio) { enviados++; await registrar('Pacote do contador enviado', `${c.matricula} · ${nomeComp(ant)} · ${p.pagamentos} pagamento(s)`, 'Rotina mensal', c.matricula); }
    } catch (e) { await C.clientes().doc(c.matricula).set({ contador: { ...c.contador, ultimoErro: texto(e.message, 140) } }, { merge: true }); }
  }
  return { enviados, pendentes: Math.max(0, cls.length - 15) };
}

/* =================================================================== Linha do tempo do contrato */
// Retrato diário de cada contrato (plano, valor, vencimento, fidelidade, situação): o que mudar vira um evento em pay_linhaTempo.
const foto = (c) => ({ plano: c.plano || '', valorMensal: r2(c.valorMensal), diaVencimento: Number(c.diaVencimento) || 0, fidelidade: c.fidelidade?.tok || '', situacao: c.situacaoAcesso || '' });
export async function fotografarContratos() {
  const est = (await C.estado().get()).data() || {}; if (est.ltDia === hoje()) return { hoje: true };
  await C.estado().set({ ltDia: hoje() }, { merge: true });
  const cls = (await C.clientes().get()).docs.filter((q) => q.data().situacaoAcesso !== 'EXCLUIDO'); let eventos = 0;
  for (const q of cls) {
    const c = q.data(), f = foto(c), ref = db.collection('pay_contratoFoto').doc(q.id), a = (await ref.get()).data();
    if (!a) { await ref.set({ ...f, em: agora() }); continue; }
    const ev = [];
    if (a.plano !== f.plano && f.plano) ev.push(['plano', 'Mudança de plano', `Plano ${a.plano || 'anterior'} para ${f.plano}.`]);
    if (a.valorMensal !== f.valorMensal && f.valorMensal) ev.push([f.valorMensal > a.valorMensal ? 'reajuste' : 'valor', f.valorMensal > a.valorMensal ? 'Mensalidade reajustada' : 'Mensalidade menor', `De ${brl(a.valorMensal)} para ${brl(f.valorMensal)}.`]);
    if (a.diaVencimento !== f.diaVencimento && f.diaVencimento) ev.push(['vencimento', 'Dia do vencimento', `Do dia ${a.diaVencimento} para o dia ${f.diaVencimento}.`]);
    if (a.situacao !== f.situacao && ['LIBERADO', 'BLOQUEADO', 'CANCELADO'].includes(f.situacao)) ev.push(['acesso', { LIBERADO: 'Acesso liberado', BLOQUEADO: 'Acesso bloqueado', CANCELADO: 'Contrato encerrado' }[f.situacao], '']);
    for (const [tipo, titulo, txt] of ev) { await db.collection('pay_linhaTempo').add({ matricula: q.id, em: agora(), data: hoje(), tipo, titulo, texto: txt, por: 'Sistema' }); eventos++; }
    if (ev.length || a.fidelidade !== f.fidelidade) await ref.set({ ...f, em: agora() });
  }
  return { contratos: cls.length, eventos };
}
/** Outros módulos (mudança de plano, reajuste, acordo...) podem registrar um evento direto na linha do tempo. */
export async function marcarLinhaTempo(matricula, tipo, titulo, txt = '', por = 'Sistema') {
  await db.collection('pay_linhaTempo').add({ matricula, em: agora(), data: hoje(), tipo: texto(tipo, 30), titulo: texto(titulo, 80), texto: texto(txt, 300), por: texto(por, 60) }).catch(() => null);
}
const LOG_LT = [
  [/^Plano Fidelidade assinado$/, 'fidelidade', 'Plano Fidelidade assinado'],
  [/^Contrato cancelado$/, 'acesso', 'Contrato encerrado'],
  [/^(Reajuste|Mensalidade reajustada)/i, 'reajuste', 'Mensalidade reajustada'],
  [/^Mudança de plano|Plano alterado|Plano mudado/i, 'plano', 'Mudança de plano'],
  [/^Acordo/i, 'acordo', 'Acordo de pagamento'],
  [/vencimento/i, 'vencimento', 'Dia do vencimento alterado'],
  [/^Desconto/i, 'desconto', 'Desconto'],
];
async function eventosDe(x) {
  const ev = [], add = (data, tipo, titulo, txt = '', o = {}) => data && ev.push({ data: String(data).slice(0, 10), tipo, titulo, texto: txt, matricula: x.matricula, sistema: ORIGENS[x.origem]?.nome || 'NEXUM', ...o });
  const iso = (ms) => (ms ? new Date(Number(ms) - 3 * 3600e3).toISOString().slice(0, 10) : '');
  add(iso(x.criadoEm), 'inicio', 'Entrada no Nexum Pay', [x.plano ? `Plano ${x.plano}` : '', x.valorOrigem || x.valorMensal ? `mensalidade de ${brl(x.valorOrigem || x.valorMensal)}` : '', x.diaVencimento ? `vencimento todo dia ${x.diaVencimento}` : ''].filter(Boolean).join(', ') + '.');
  if (x.liberadoEm) add(iso(x.liberadoEm), 'acesso', 'Acesso liberado', 'A empresa passou a pagar as mensalidades pelo app.');
  const fid = x.fidelidade;
  if (fid && (fid.inicio || fid.assinadaEm)) {
    add(fid.inicio || iso(fid.assinadaEm), 'fidelidade', 'Plano Fidelidade', [fid.meses ? `${fid.meses} meses` : '', fid.cheio && fid.mensal ? `mensalidade de ${brl(fid.cheio)} para ${brl(fid.mensal)}` : fid.mensal ? `mensalidade de ${brl(fid.mensal)}` : '', fid.licencas ? `${fid.licencas} licenças em bônus` : ''].filter(Boolean).join(', ') + '.');
    if (fid.fim) add(fid.fim, 'fim', fid.fim > hoje() ? 'Fim da fidelidade (previsto)' : 'Fim da fidelidade', '', { futuro: fid.fim > hoje() });
  }
  const fs = (await C.faturas().where('matricula', '==', x.matricula).get()).docs.map((q) => q.data()).filter((f) => f.situacao !== 'CANCELADA');
  const mens = fs.filter((f) => f.competencia && (f.tipo || 'MENSALIDADE') === 'MENSALIDADE').sort((a, b) => a.competencia.localeCompare(b.competencia));
  let ant = null;
  for (const f of mens) {
    const base = r2(f.descontoOuro?.valorCheio || f.valor), comFid = fid && fid.mensal && r2(fid.mensal) === base && f.competencia >= String(fid.inicio || '').slice(0, 7);
    if (ant !== null && base && base !== ant && !comFid) add(f.competencia + '-01', base > ant ? 'reajuste' : 'valor', base > ant ? 'Mensalidade reajustada' : 'Mensalidade menor', `De ${brl(ant)} para ${brl(base)} a partir de ${nomeComp(f.competencia)}.`);
    if (base) ant = base;
    if (f.descontoOuro?.desconto) add(f.competencia + '-01', 'desconto', `Desconto Cliente Ouro (${f.descontoOuro.nivel || 'nível'})`, `${f.descontoOuro.pct}% na mensalidade de ${nomeComp(f.competencia)}: ${brl(f.descontoOuro.desconto)} a menos.`);
    if (f.descontoIndicacao?.valor) add(f.competencia + '-01', 'desconto', 'Desconto de indicação', `${brl(f.descontoIndicacao.valor)} a menos na mensalidade de ${nomeComp(f.competencia)}.`);
  }
  if (x.indicacaoUsado?.historico) for (const h of x.indicacaoUsado.historico.slice(-12)) add(h.data, 'desconto', 'Desconto de indicação aplicado', `${brl(h.valor)}${h.ref ? ' em ' + texto(h.ref, 60) : ''}.`);
  const marcados = (await db.collection('pay_linhaTempo').where('matricula', '==', x.matricula).get()).docs.map((q) => q.data());
  for (const m of marcados) add(m.data || iso(m.em), m.tipo || 'outro', m.titulo || 'Mudança no contrato', m.texto || '');
  const logs = (await C.log().where('alvo', '==', x.matricula).get().catch(() => ({ docs: [] }))).docs.map((q) => q.data());
  for (const l of logs) { const r = LOG_LT.find(([re]) => re.test(String(l.acao || ''))); if (r) add(iso(l.em), r[1], r[2], ''); }
  return ev;
}
export async function linhaTempo(c, matricula) {
  const { alvos } = await alvoDo(c, matricula), ev = [];
  for (const x of alvos.slice(0, 4)) ev.push(...(await eventosDe(x)));
  // tira repetidos (mesmo dia, tipo e título): o retrato diário e o registro do sistema podem contar a mesma mudança
  const vistos = new Set(), out = [];
  for (const e of ev.sort((a, b) => b.data.localeCompare(a.data) || (a.tipo === 'inicio') - (b.tipo === 'inicio'))) {
    const k = [e.matricula, e.data, e.tipo, e.titulo.replace(/\s*\(.*\)$/, '')].join('|');
    const k2 = [e.matricula, e.data, e.tipo].join('|');
    if (vistos.has(k) || (!e.texto && vistos.has(k2))) continue; vistos.add(k); vistos.add(k2); out.push(e);
  }
  const contratos = alvos.map((x) => ({ matricula: x.matricula, sistema: ORIGENS[x.origem]?.nome || 'NEXUM', plano: x.plano || '', valorMensal: r2(x.valorMensal), diaVencimento: x.diaVencimento || null,
    fidelidade: x.fidelidade ? { meses: x.fidelidade.meses || null, fim: x.fidelidade.fim || '', mensal: x.fidelidade.mensal || null } : null }));
  return { contratos, eventos: out.slice(0, 120) };
}

/* =================================================================== Anexos do chat */
const TIPOS_ANEXO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const MAX_ANEXO_B64 = 900000; // ~650 KB (o app reduz a foto antes de mandar)
export async function guardarAnexo(c, chamadoId, { nome, tipo, base64 }) {
  const b = String(base64 || '').replace(/^data:[^,]+,/, '');
  if (!TIPOS_ANEXO.includes(tipo)) throw erro('Mande uma foto (JPG, PNG) ou um PDF.');
  if (!b || b.length > MAX_ANEXO_B64) throw erro('O arquivo é grande demais. Mande uma foto ou um print (até 650 KB).');
  if (!/^[A-Za-z0-9+/=\s]+$/.test(b.slice(0, 2000))) throw erro('Arquivo inválido.');
  const ref = db.collection('pay_anexos').doc();
  await ref.set({ matricula: c.matricula, chamado: chamadoId, nome: texto(nome || 'arquivo', 80), tipo, b64: b, tamanho: Math.round(b.length * 0.75), em: agora() });
  return { id: ref.id, nome: texto(nome || 'arquivo', 80), tipo, tamanho: Math.round(b.length * 0.75) };
}
export async function lerAnexo(id, matricula) {
  const a = (await db.collection('pay_anexos').doc(String(id || '')).get()).data();
  if (!a || (matricula && a.matricula !== matricula)) throw erro('Arquivo não encontrado.', 404);
  return { nome: a.nome, tipo: a.tipo, base64: a.b64 };
}

/* =================================================================== rotas do app do cliente */
export const ROTAS_CLIENTE_EXTRAS = {
  async indicacoes(d, req) {
    const c = await exigirCliente(req), cfg = await config(), ci = cfgIndicacao(cfg);
    if (!ci.ligado) return { ligado: false };
    const g = await grupoVisivel(c), { principal } = codigosDe(g), itens = await indicadosDe(g);
    return { ligado: true, codigo: principal, link: SITE + '?ind=' + principal, texto: ci.texto, itens: itens.slice(0, 60), resumo: { total: itens.length, ...descontoIndicacao(itens, g, ci) } };
  },
  async contadorPacote(d, req) {
    const c = await exigirCliente(req);
    return montarPacote(c, { ano: d.ano, mes: d.mes, matricula: d.matricula });
  },
  async contador(d, req) {
    const c = await exigirCliente(req), ref = C.clientes().doc(c.matricula);
    if (d.acao === 'salvar') {
      const email = String(d.email || '').trim().toLowerCase();
      if (email && !emailOk(email)) throw erro('Confira o e-mail do contador.');
      const antes = c.contador?.email || '', novo = { ...(c.contador || {}), email, mensal: !!d.mensal && !!email, alteradoEm: agora() };
      await ref.set({ contador: novo }, { merge: true });
      if (email !== antes) {
        await registrar('E-mail do contador alterado', `${c.matricula} · ${email || '(removido)'}`, `Cliente (${c.nome})`, c.matricula);
        // aviso ao e-mail da empresa: alguém mudou para onde vão os pagamentos
        if (emailOk(c.email) && email) await enviarEmail(c.email, 'E-mail do contador cadastrado · Nexum Pay', htmlEmail({ titulo: 'E-mail do contador cadastrado', destaque: [['Contador', email], ['Envio mensal', novo.mensal ? 'Ligado' : 'Desligado']], corpo: `Olá!\n\nO e-mail ${email} foi cadastrado no Nexum Pay como o do contador da empresa ${c.nome}. Ele pode receber o pacote com os pagamentos, recibos e notas.\n\nSe não foi você, entre no Nexum Pay e troque ou apague o e-mail em Perfil > Pacote do contador.` })).catch(() => null);
      }
      return { contador: contadorPub({ contador: novo }) };
    }
    if (d.acao === 'enviar') {
      const para = c.contador?.email;
      if (!emailOk(para)) throw erro('Cadastre o e-mail do contador primeiro.');
      if (!emailLigado()) throw erro('O envio por e-mail ainda não foi ligado pela NEXUM. Baixe o PDF e mande ao contador por enquanto.', 503, 'semEmail');
      if ((c.contador?.enviadoEm || 0) > agora() - 10 * 60e3) throw erro('Aguarde 10 minutos para mandar de novo.');
      const p = await montarPacote(c, { ano: d.ano, mes: d.mes, matricula: d.matricula });
      const r = await enviarPacote(c, p, para, d.mes ? nomeComp(d.mes) : String(Number(d.ano) || hoje().slice(0, 4)));
      await ref.set({ contador: { ...(c.contador || {}), enviadoEm: agora(), ultimoErro: r.ok ? '' : texto(r.motivo, 140) } }, { merge: true });
      if (!r.ok) throw erro('Não foi possível mandar o e-mail agora. Baixe o PDF e mande ao contador.', 502);
      await registrar('Pacote do contador enviado', `${c.matricula} · ${p.pagamentos} pagamento(s) · pedido no app`, `Cliente (${c.nome})`, c.matricula);
      return { ok: true, pagamentos: p.pagamentos, para };
    }
    return { contador: contadorPub(c) };
  },
  async linhaTempo(d, req) { const c = await exigirCliente(req); return linhaTempo(c, d.matricula); },
  async suporteAnexo(d, req) {
    const c = await exigirCliente(req, { soLiberado: false });
    if (d.acao === 'ver') return lerAnexo(d.id, c.matricula);
    throw erro('Ação inválida.');
  },
};

/* =================================================================== rotas do Portal do Dono / CRM */
export const ROTAS_DONO_EXTRAS = {
  async anexo(d) { return lerAnexo(d.id); },
  async indicacaoConfig(d, req, eu) {
    if (d.salvar) {
      if (!['DONO', 'EQUIPE', 'FINANCEIRO'].includes(eu.papel)) throw erro('Sem permissão.', 403);
      const pct = Math.min(100, Math.max(1, Math.round(Number(d.salvar.pct) || 30)));
      const ind = { ligado: !!d.salvar.ligado, pct, texto: texto(d.salvar.texto || IND_PADRAO.texto.replace('30%', pct + '%'), 300), em: agora(), por: eu.nome };
      await C.config().set({ indicacao: ind }, { merge: true }); limparCacheConfig();
      await registrar('Indique e ganhe alterado', `${ind.ligado ? 'ligado' : 'desligado'} · ${pct}%`, eu.nome);
    }
    const cfg = await config(true);
    return { config: cfgIndicacao(cfg), padrao: IND_PADRAO };
  },
  /** Quem tem desconto de indicação: indicados que pagaram, acumulado, já aplicado e saldo. */
  async indicacoesDono() {
    const ci = cfgIndicacao(await config()), tens = (await db.collection('tenants').get()).docs.map((q) => ({ id: q.id, ...q.data() })).filter((t) => t.indicadoPor);
    const cods = [...new Set(tens.map((t) => limpaCod(t.indicadoPor)))].slice(0, 200), cls = (await C.clientes().get()).docs.map((q) => ({ matricula: q.id, ...q.data() })).filter((c) => c.situacaoAcesso !== 'EXCLUIDO');
    const porCod = new Map(); for (const c of cls) { for (const k of [c.origemId, c.matricula]) if (k) porCod.set(limpaCod(k), c); }
    const vistos = new Set(), itens = [];
    for (const cod of cods) {
      const c = porCod.get(cod); if (!c || vistos.has(c.doc || c.matricula)) continue; vistos.add(c.doc || c.matricula);
      const g = await grupoCnpj(c), ind = await indicadosDe(g), r = descontoIndicacao(ind, g, ci);
      if (ind.length) itens.push({ matricula: c.matricula, nome: c.nome, sistema: ORIGENS[c.origem]?.nome || 'NEXUM', indicados: ind.length, ...r });
    }
    return { itens: itens.sort((a, b) => b.saldo - a.saldo), pct: ci.pct };
  },
  /** A equipe registra o desconto de indicação que aplicou numa fatura (o servidor não muda a fatura sozinho). */
  async indicacaoUsada(d, req, eu) {
    if (!['DONO', 'EQUIPE', 'FINANCEIRO'].includes(eu.papel)) throw erro('Sem permissão.', 403);
    const m = String(d.matricula || ''), c = (await C.clientes().doc(m).get()).data(), v = r2(d.valor);
    if (!c) throw erro('Cliente não encontrado.', 404);
    if (!(v > 0) || v > 100000) throw erro('Informe o valor aplicado.');
    const u = c.indicacaoUsado || { valor: 0, historico: [] }, h = { data: hoje(), valor: v, ref: texto(d.ref, 60), por: eu.nome };
    await C.clientes().doc(m).set({ indicacaoUsado: { valor: r2((Number(u.valor) || 0) + v), historico: [...(u.historico || []), h].slice(-40) } }, { merge: true });
    await registrar('Desconto de indicação aplicado', `${m} · ${brl(v)}${h.ref ? ' · ' + h.ref : ''}`, eu.nome, m);
    return { ok: true };
  },
};

/* =================================================================== suporte: anexo, fila, horário e visto */
import { chamadoAtual, mensagemCliente, MENU } from './suporte.js';
import { infoAtendimento, cfgAtendimento, ATEND_PADRAO, textoHorario } from './suporte-extras-27dez.js';
import { ROTAS_EQUIPE_CRM } from './base.js';
/** Junta às rotas que já existem: o chat do app ganha anexo, horário, fila e visto; o CRM e o Portal do Dono veem o anexo e marcam a leitura. */
export function envolverSuporte(ROTAS_CLIENTE, ROTAS_DONO) {
  const suporte = ROTAS_CLIENTE.suporte;
  ROTAS_CLIENTE.suporte = async (d, req) => {
    const cfg = await config();
    if (d.acao === 'anexo') {
      const c = await exigirCliente(req, { soLiberado: false });
      const ch = await chamadoAtual(c), an = await guardarAnexo(c, ch.id, { nome: d.nome, tipo: d.tipo, base64: d.base64 });
      const chamado = await mensagemCliente(c, { texto: d.texto, anexo: an });
      return { chamado, menu: MENU, atendimento: await infoAtendimento(chamado, cfg) };
    }
    const r = await suporte(d, req);
    if (r && r.chamado && d.acao !== 'ver') r.atendimento = await infoAtendimento({ id: r.chamado.id, status: r.chamado.status }, cfg).catch(() => null);
    if (d.acao === 'ver' && r?.chamado) {
      // atendimento anterior: devolve também os anexos e as ações das mensagens
      const c = await exigirCliente(req, { soLiberado: false }), x = (await C.chamados().doc(String(d.id || '')).get()).data();
      if (x && x.matricula === c.matricula) r.chamado.msgs = (x.msgs || []).map((m) => ({ de: m.de, t: m.t, em: m.em, por: m.por, ...(m.anexo ? { anexo: m.anexo } : {}) }));
    }
    return r;
  };
  const chamado = ROTAS_DONO.chamado;
  ROTAS_DONO.chamado = async (d, req, eu) => {
    const r = await chamado(d, req, eu), ch = r?.chamado;
    // visto: a equipe abriu a conversa depois da última mensagem do cliente
    if (ch && ch.status !== 'BOT') {
      const ult = (ch.msgs || []).filter((m) => m.de === 'cliente').reduce((t, m) => Math.max(t, m.em || 0), 0);
      if (ult && ult > (ch.lidoEquipeEm || 0)) { const em = agora(); await C.chamados().doc(ch.id).set({ lidoEquipeEm: em, lidoPor: eu?.nome || '' }, { merge: true }); ch.lidoEquipeEm = em; }
    }
    return r;
  };
  if (!ROTAS_EQUIPE_CRM.includes('anexo')) ROTAS_EQUIPE_CRM.push('anexo');
  ROTAS_DONO.atendimentoConfig = async (d, req, eu) => {
    if (d.salvar) {
      if (!['DONO', 'EQUIPE', 'SUPORTE'].includes(eu.papel)) throw erro('Sem permissão.', 403);
      const dias = {};
      for (let i = 0; i <= 6; i++) { const h = d.salvar.dias?.[i]; if (Array.isArray(h) && /^\d{2}:\d{2}$/.test(h[0]) && /^\d{2}:\d{2}$/.test(h[1]) && h[0] < h[1]) dias[i] = [h[0], h[1]]; }
      const a = { dias, minutos: Math.min(60, Math.max(1, Math.round(Number(d.salvar.minutos) || 5))), em: agora(), por: eu.nome };
      await C.config().set({ atendimento: a }, { merge: true }); limparCacheConfig();
      await registrar('Horário de atendimento alterado', textoHorario(a), eu.nome);
    }
    const a = cfgAtendimento(await config(true));
    return { config: a, texto: textoHorario(a), padrao: ATEND_PADRAO };
  };
}
