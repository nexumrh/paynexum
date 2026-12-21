// Nota de serviço em PDF no modelo de formulário de NFS-e (quadros: emitente, tomador, discriminação, ISS, canhoto),
// com a logo do sistema contratado: NEXUM RH (NEXUM), NexumCell (NEXUM + CELL) ou DATACON.
// Honestidade fiscal: o documento só se chama "Nota Fiscal de Serviços" quando existe o número da NFS-e oficial
// (emitida pela prefeitura, à mão ou pelo Asaas). Sem número, sai como "Demonstrativo de serviço prestado",
// com a faixa "sem valor fiscal". Nada aqui inventa número, código de verificação ou imposto.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { brl, dataBr, docFmt, nomeComp, ORIGENS, r2 } from './base.js';
import { LOGO_NEXUM_PNG, LOGO_DATACON_JPG } from './logos.js';

const AZUL = rgb(0.086, 0.31, 0.78), NAVY = rgb(0.02, 0.07, 0.2), TINTA = rgb(0.06, 0.1, 0.2), CINZA = rgb(0.36, 0.42, 0.52);
const BORDA = rgb(0.16, 0.24, 0.45), FUNDO = rgb(0.85, 0.91, 0.99), VERDE = rgb(0.086, 0.6, 0.27), AMBAR = rgb(0.71, 0.33, 0.04), BRANCO = rgb(1, 1, 1);
const WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const limpo = (s) => String(s ?? '').replace(/→/g, '>').replace(/[✔✓]/g, '').replace(/./gu, (c) => (c.charCodeAt(0) <= 255 || WIN.includes(c) ? c : '?'));
const b64bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

/**
 * d = { origem, numero, codigo, emitidaEm (ms ou ISO), competencia (texto), descricao, valor, pagoData, forma, controle,
 *       tomador: {nome, doc, email, endereco, cidade, uf, cep, inscricao}, emitente: {razao, nome, cnpj, endereco, cidade, uf, email, telefone, im},
 *       codigoServico, aliquota (%), link }
 * Devolve base64 do PDF.
 */
export async function notaServicoPdf(d) {
  const pdf = await PDFDocument.create(), pg = pdf.addPage([595.28, 841.89]);
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const oficial = !!String(d.numero || '').trim(), sis = ORIGENS[d.origem]?.nome || 'NEXUM', em = d.emitente || {}, to = d.tomador || {};
  const M = 28, W = 595.28 - 2 * M;
  const larg = (s, o = {}) => (o.b ? B : R).widthOfTextAtSize(limpo(s), o.s || 8);
  const tx = (s, x, y, o = {}) => pg.drawText(limpo(s), { x, y, size: o.s || 8, font: o.b ? B : R, color: o.c || TINTA });
  const corta = (s, max, o = {}) => { s = limpo(s); if (larg(s, o) <= max) return s; while (s.length > 1 && larg(s + '...', o) > max) s = s.slice(0, -1); return s + '...'; };
  const quebra = (s, max, o = {}) => { const ps = limpo(s).split(/\s+/), ls = []; let l = ''; for (const p of ps) { const t = l ? l + ' ' + p : p; if (larg(t, o) > max && l) { ls.push(l); l = p; } else l = t; } if (l) ls.push(l); return ls; };
  const caixa = (x, y, w, h, o = {}) => pg.drawRectangle({ x, y, width: w, height: h, borderColor: BORDA, borderWidth: o.bw ?? 0.8, ...(o.fill ? { color: o.fill } : {}) });
  // célula com rótulo em cima e valor embaixo
  const cel = (x, y, w, h, rot, val, o = {}) => {
    caixa(x, y, w, h, o);
    tx(rot.toUpperCase(), x + 5, y + h - 9, { s: 6.4, b: true, c: o.fill ? NAVY : CINZA });
    if (val !== undefined && val !== null && val !== '') tx(corta(val, w - 10, { s: o.vs || 9, b: o.vb !== false }), x + 5, y + 5 + (o.vy || 0), { s: o.vs || 9, b: o.vb !== false });
  };
  const emissao = d.emitidaEm ? dataBr(new Date(typeof d.emitidaEm === 'number' ? d.emitidaEm - 3 * 3600e3 : d.emitidaEm).toISOString()) : dataBr(d.pagoData || new Date().toISOString());
  const valor = r2(Number(d.valor) || 0), aliq = Number(d.aliquota) || 0, iss = aliq ? r2((valor * aliq) / 100) : 0;
  const nomeEmit = em.razao || em.nome || 'NEXUM';

  // ---------- título ----------
  let y = 841.89 - 46;
  const titulo = oficial ? 'NOTA FISCAL DE SERVIÇOS' : 'DEMONSTRATIVO DE SERVIÇO PRESTADO';
  tx(titulo, (595.28 - larg(titulo, { s: 17, b: true })) / 2, y, { s: 17, b: true, c: AZUL });
  if (!oficial) { const aviso = 'SEM VALOR FISCAL  ·  NÃO SUBSTITUI A NOTA FISCAL DE SERVIÇO ELETRÔNICA (NFS-e)'; const lw = larg(aviso, { s: 7, b: true }) + 16;
    pg.drawRectangle({ x: (595.28 - lw) / 2, y: y - 17, width: lw, height: 12, color: rgb(1, 0.95, 0.85), borderColor: AMBAR, borderWidth: 0.6 }); tx(aviso, (595.28 - lw) / 2 + 8, y - 13.5, { s: 7, b: true, c: AMBAR }); }
  y -= oficial ? 14 : 26;

  // ---------- quadro do emitente (logo) e dados da nota ----------
  const hTopo = 150, xR = M + W * 0.42, wR = W - W * 0.42;
  y -= hTopo; caixa(M, y, W * 0.42, hTopo);
  // faixa escura com a logo do sistema
  const lx = M + 10, lw2 = W * 0.42 - 20, lh = 62, ly = y + hTopo - 10 - lh;
  pg.drawRectangle({ x: lx, y: ly, width: lw2, height: lh, color: NAVY });
  if (d.origem === 'DATACON') {
    const im = await pdf.embedJpg(b64bytes(LOGO_DATACON_JPG)), h = lh, w = (im.width / im.height) * h;
    pg.drawImage(im, { x: lx + (lw2 - w) / 2, y: ly, width: w, height: h });
  } else {
    const im = await pdf.embedPng(b64bytes(LOGO_NEXUM_PNG)), h = 30, w = (im.width / im.height) * h, extra = d.origem === 'NEXUMCELL' ? 'CELL' : d.origem === 'NEXUM_RH' ? 'RH' : '';
    const ew = extra ? larg(extra, { s: 12, b: true }) + 16 : 0, x0 = lx + (lw2 - w - ew) / 2;
    pg.drawImage(im, { x: x0, y: ly + (lh - h) / 2, width: w, height: h });
    if (extra) { pg.drawLine({ start: { x: x0 + w + 7, y: ly + 18 }, end: { x: x0 + w + 7, y: ly + lh - 18 }, thickness: 0.8, color: rgb(0.6, 0.7, 0.9) }); tx(extra, x0 + w + 15, ly + lh / 2 - 4.5, { s: 12, b: true, c: rgb(0.62, 0.72, 0.96) }); }
  }
  let ey = ly - 13;
  tx(corta(nomeEmit, lw2, { s: 9, b: true }), lx, ey, { s: 9, b: true }); ey -= 11;
  for (const l of [em.cnpj ? 'CNPJ ' + docFmt(em.cnpj) + (em.im ? '  ·  Insc. municipal ' + em.im : '') : '', [em.endereco, [em.cidade, em.uf].filter(Boolean).join('/')].filter(Boolean).join(' - '), [em.email, em.telefone].filter(Boolean).join('  ·  ')].filter(Boolean)) {
    for (const q of quebra(l, lw2, { s: 7.2 }).slice(0, 2)) { tx(q, lx, ey, { s: 7.2, c: CINZA }); ey -= 9; }
  }
  // lado direito: número, destinação, verificação, emissão
  const h1 = 26, h2 = 52, h3 = 36, h4 = hTopo - h1 - h2 - h3;
  let ry = y + hTopo - h1;
  caixa(xR, ry, wR, h1, { fill: FUNDO });
  if (oficial) { tx('NOTA FISCAL DE SERVIÇOS Nº', xR + 6, ry + 9, { s: 8, b: true, c: NAVY }); tx(String(d.numero), xR + 12 + larg('NOTA FISCAL DE SERVIÇOS Nº', { s: 8, b: true }), ry + 8.4, { s: 11, b: true, c: AZUL }); tx('VIA  1ª', xR + wR - 44, ry + 9, { s: 8, b: true, c: NAVY }); }
  else { tx('DEMONSTRATIVO Nº', xR + 6, ry + 9, { s: 8, b: true, c: NAVY }); tx(corta(d.controle || '', wR - 110, { s: 9.5, b: true }), xR + 12 + larg('DEMONSTRATIVO Nº', { s: 8, b: true }), ry + 8.6, { s: 9.5, b: true, c: AZUL }); }
  ry -= h2; caixa(xR, ry, wR, h2);
  tx('DESTINAÇÃO DO DOCUMENTO', xR + wR / 2 - larg('DESTINAÇÃO DO DOCUMENTO', { s: 7.5 }) / 2, ry + h2 - 12, { s: 7.5, c: TINTA });
  const marca = (x, yy, rot, on) => { pg.drawRectangle({ x, y: yy, width: 9, height: 9, borderColor: BORDA, borderWidth: 0.8, color: BRANCO }); if (on) { pg.drawLine({ start: { x: x + 2, y: yy + 4.6 }, end: { x: x + 3.9, y: yy + 2.3 }, thickness: 1.4, color: AZUL }); pg.drawLine({ start: { x: x + 3.9, y: yy + 2.3 }, end: { x: x + 7.4, y: yy + 7.2 }, thickness: 1.4, color: AZUL }); } tx(rot, x + 14, yy + 1.5, { s: 7.5 }); };
  marca(xR + 14, ry + 21, 'USUÁRIO FINAL', true); marca(xR + wR / 2 + 18, ry + 21, 'REMESSA', false);
  marca(xR + 14, ry + 7, 'SUBCONTRATAÇÃO', false); marca(xR + wR / 2 + 18, ry + 7, 'ENTRADA', false);
  ry -= h3; cel(xR, ry, wR, h3, oficial ? 'Código de verificação' : 'Situação da NFS-e', oficial ? (d.codigo || 'consulte no site da prefeitura') : 'Aguardando emissão pela prefeitura', { vs: oficial ? 9 : 8.2 });
  ry -= h4; cel(xR, ry, wR, h4, 'Data de emissão', emissao, { vs: 9.5 });

  // ---------- tomador ----------
  const linha = (rot, val, h = 22) => { y -= h; cel(M, y, W, h, rot, val); };
  linha('Tomador do serviço ou destinatário', to.nome || '');
  linha('Endereço', to.endereco || '');
  y -= 22; cel(M, y, W * 0.58, 22, 'Cidade', to.cidade || ''); cel(M + W * 0.58, y, W * 0.14, 22, 'UF', to.uf || ''); cel(M + W * 0.72, y, W * 0.28, 22, 'CEP', to.cep || '');
  y -= 22; cel(M, y, W * 0.58, 22, 'CNPJ/CPF', to.doc ? docFmt(to.doc) : ''); cel(M + W * 0.58, y, W * 0.42, 22, 'Inscrição', to.inscricao || '');

  // ---------- discriminação ----------
  const cols = [['CÓDIGO', 0.1], ['QUANT.', 0.08], ['DESCRIÇÃO', 0.44], ['ALÍQ.', 0.08], ['UNIT.', 0.15], ['TOTAL', 0.15]];
  const xs = []; let acc = M; for (const [, f] of cols) { xs.push(acc); acc += f * W; }
  y -= 30; caixa(M, y, W, 30, { fill: FUNDO });
  cols.forEach(([n, f], i) => {
    if (i >= 4) return;
    if (i) pg.drawLine({ start: { x: xs[i], y }, end: { x: xs[i], y: y + 30 }, thickness: 0.8, color: BORDA });
    tx(n, xs[i] + (f * W - larg(n, { s: 7.5, b: true })) / 2, y + 11, { s: 7.5, b: true, c: NAVY });
  });
  pg.drawLine({ start: { x: xs[4], y }, end: { x: xs[4], y: y + 30 }, thickness: 0.8, color: BORDA });
  pg.drawLine({ start: { x: xs[4], y: y + 15 }, end: { x: M + W, y: y + 15 }, thickness: 0.8, color: BORDA });
  pg.drawLine({ start: { x: xs[5], y }, end: { x: xs[5], y: y + 15 }, thickness: 0.8, color: BORDA });
  tx('PREÇO', xs[4] + (0.3 * W - larg('PREÇO', { s: 7.5, b: true })) / 2, y + 19, { s: 7.5, b: true, c: NAVY });
  tx('UNIT.', xs[4] + (0.15 * W - larg('UNIT.', { s: 7.5, b: true })) / 2, y + 4.5, { s: 7.5, b: true, c: NAVY });
  tx('TOTAL', xs[5] + (0.15 * W - larg('TOTAL', { s: 7.5, b: true })) / 2, y + 4.5, { s: 7.5, b: true, c: NAVY });
  const desc = quebra(d.descricao || 'Prestação de serviço', 0.44 * W - 10, { s: 7.8 }).slice(0, 3), hItem = Math.max(24, 10 + desc.length * 9.5);
  const vazias = 3, hVaz = 16, hTab = hItem + vazias * hVaz;
  y -= hTab; caixa(M, y, W, hTab);
  for (let i = 1; i < cols.length; i++) pg.drawLine({ start: { x: xs[i], y }, end: { x: xs[i], y: y + hTab }, thickness: 0.8, color: BORDA });
  for (let k = 0; k < vazias; k++) pg.drawLine({ start: { x: M, y: y + hVaz * (k + 1) }, end: { x: M + W, y: y + hVaz * (k + 1) }, thickness: 0.6, color: BORDA });
  const yi = y + hTab - 13, dir = (s, i, yy, o = {}) => tx(s, xs[i] + cols[i][1] * W - 5 - larg(s, o), yy, o);
  tx(corta(d.codigoServico || '-', 0.1 * W - 8, { s: 7.8 }), xs[0] + 4, yi, { s: 7.8 }); tx('1', xs[1] + (0.08 * W - larg('1', { s: 7.8 })) / 2, yi, { s: 7.8 });
  desc.forEach((l, k) => tx(l, xs[2] + 5, yi - k * 9.5, { s: 7.8 }));
  const aq = aliq ? String(aliq).replace('.', ',') + '%' : '-'; tx(aq, xs[3] + (0.08 * W - larg(aq, { s: 7.8 })) / 2, yi, { s: 7.8 });
  dir(brl(valor).replace('R$', '').trim(), 4, yi, { s: 7.8 }); dir(brl(valor).replace('R$', '').trim(), 5, yi, { s: 7.8, b: true });
  y -= 20; caixa(M, y, W * 0.7, 20); caixa(M + W * 0.7, y, W * 0.3, 20, { fill: FUNDO });
  if (d.pagoData) { tx('PAGO EM ' + dataBr(d.pagoData) + (d.forma ? ' · ' + d.forma.toUpperCase() : ''), M + 6, y + 6.5, { s: 7.5, b: true, c: VERDE }); }
  tx('TOTAL', M + W * 0.7 + 6, y + 6.5, { s: 7.5, b: true, c: NAVY }); tx(brl(valor), M + W - 6 - larg(brl(valor), { s: 10.5, b: true }), y + 5.5, { s: 10.5, b: true });

  // ---------- deduções e ISS ----------
  y -= 20; cel(M, y, W, 20, 'Deduções legais', '', { fill: FUNDO }); tx('R$ 0,00', M + W - 6 - larg('R$ 0,00', { s: 8.5, b: true }), y + 6, { s: 8.5, b: true });
  y -= 22; cel(M, y, W * 0.62, 22, 'Base de cálculo do ISS', brl(valor), { fill: FUNDO }); cel(M + W * 0.62, y, W * 0.38, 22, 'Valor do ISS', aliq ? brl(iss) : 'conforme o regime tributário', { fill: FUNDO, vs: aliq ? 9 : 7.8 });

  // ---------- informações complementares ----------
  const hInfo = 74; y -= hInfo;
  caixa(M, y, W * 0.66, hInfo); caixa(M + W * 0.66, y, W * 0.34, hInfo);
  tx('INFORMAÇÕES COMPLEMENTARES', M + 5, y + hInfo - 9, { s: 6.4, b: true, c: CINZA });
  const comp = [
    `Sistema: ${sis}.${d.competencia ? ' Referência: ' + d.competencia + '.' : ''}`,
    d.pagoData ? `Pagamento recebido em ${dataBr(d.pagoData)}${d.forma ? ' (' + d.forma + ')' : ''}, processado pelo NEXUM PAY.` : '',
    oficial ? `Representação da NFS-e nº ${d.numero} emitida pela prefeitura.${d.link ? ' Nota oficial: ' + d.link : ' Confira a autenticidade no site da prefeitura.'}` : 'A NFS-e oficial é emitida pela prefeitura e aparece no NEXUM PAY assim que for registrada.',
  ].filter(Boolean).join(' ');
  quebra(comp, W * 0.66 - 10, { s: 7.4 }).slice(0, 6).forEach((l, k) => tx(l, M + 5, y + hInfo - 21 - k * 9, { s: 7.4 }));
  tx('Nº DE CONTROLE DO', M + W * 0.66 + 10, y + hInfo - 22, { s: 8.5 }); tx('FORMULÁRIO', M + W * 0.66 + 10, y + hInfo - 34, { s: 8.5 });
  tx(corta(d.controle || '-', W * 0.34 - 20, { s: 9.5, b: true }), M + W * 0.66 + 10, y + hInfo - 50, { s: 9.5, b: true, c: AZUL });

  // ---------- rodapé do emitente ----------
  const hRod = 40; y -= hRod; caixa(M, y, W, hRod);
  const rod = `${nomeEmit}${em.cnpj ? ', CNPJ ' + docFmt(em.cnpj) : ''}${em.endereco ? ', ' + em.endereco : ''}${em.cidade ? ', ' + em.cidade + (em.uf ? '/' + em.uf : '') : ''}. Documento gerado eletronicamente pelo NEXUM PAY em ${dataBr(new Date(Date.now() - 3 * 3600e3).toISOString())}${oficial ? '' : '. Não tem valor fiscal'}.`;
  quebra(rod, W - 12, { s: 7.4 }).slice(0, 3).forEach((l, k) => tx(l, M + 6, y + hRod - 12 - k * 9.5, { s: 7.4, c: CINZA }));

  // ---------- canhoto ----------
  y -= 14; pg.drawLine({ start: { x: M, y: y + 6 }, end: { x: M + W, y: y + 6 }, thickness: 0.7, color: CINZA, dashArray: [4, 3] }); tx('Destaque aqui', M + W - larg('Destaque aqui', { s: 6.5 }), y - 3, { s: 6.5, c: CINZA });
  const hCan = 92; y -= hCan + 4;
  pg.drawRectangle({ x: M, y, width: W, height: hCan, borderColor: BORDA, borderWidth: 0.9 });
  const wNum = W * 0.2, wEsq = W - wNum;
  pg.drawLine({ start: { x: M + wEsq, y }, end: { x: M + wEsq, y: y + hCan }, thickness: 0.8, color: BORDA });
  pg.drawLine({ start: { x: M, y: y + hCan - 34 }, end: { x: M + wEsq, y: y + hCan - 34 }, thickness: 0.8, color: BORDA });
  pg.drawLine({ start: { x: M + wEsq * 0.32, y }, end: { x: M + wEsq * 0.32, y: y + hCan - 34 }, thickness: 0.8, color: BORDA });
  const l1 = `RECEBEMOS DE ${nomeEmit.toUpperCase()} OS SERVIÇOS`, l2 = oficial ? 'CONSTANTES DA NOTA FISCAL INDICADA AO LADO' : 'CONSTANTES DO DEMONSTRATIVO INDICADO AO LADO';
  tx(corta(l1, wEsq - 16, { s: 8.2 }), M + (wEsq - Math.min(wEsq - 16, larg(l1, { s: 8.2 }))) / 2, y + hCan - 14, { s: 8.2 }); tx(l2, M + (wEsq - larg(l2, { s: 8.2 })) / 2, y + hCan - 26, { s: 8.2 });
  const c1 = wEsq * 0.32; tx('DATA DO RECEBIMENTO', M + (c1 - larg('DATA DO RECEBIMENTO', { s: 7.8 })) / 2, y + 40, { s: 7.8 }); tx('____/____/______', M + (c1 - larg('____/____/______', { s: 8 })) / 2, y + 14, { s: 8, c: CINZA });
  const c2x = M + c1, c2 = wEsq - c1; tx('IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR', c2x + (c2 - larg('IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR', { s: 7.8 })) / 2, y + 40, { s: 7.8 });
  pg.drawLine({ start: { x: c2x + 20, y: y + 14 }, end: { x: c2x + c2 - 20, y: y + 14 }, thickness: 0.6, color: CINZA });
  const nx = M + wEsq, tN = oficial ? ['NOTA', 'FISCAL', 'Nº ' + d.numero] : ['DEMONS-', 'TRATIVO', 'Nº ' + (d.controle || '')];
  tN.forEach((t, k) => { const s = k === 2 ? 8.5 : 9.5, tt = corta(t, wNum - 8, { s, b: k === 2 }); tx(tt, nx + (wNum - larg(tt, { s, b: k === 2 })) / 2, y + hCan - 30 - k * 15, { s, b: k === 2 }); });

  pdf.setTitle(`${oficial ? 'Nota fiscal de serviços ' + d.numero : 'Demonstrativo de serviço ' + (d.controle || '')} - ${sis}`); pdf.setAuthor(nomeEmit); pdf.setCreator('NEXUM PAY');
  const bytes = await pdf.save();
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Dados da nota a partir de uma fatura paga do NEXUM PAY. */
export function dadosDaFatura({ id, f, cli, cfg }) {
  const nf = f.nfse || {}, temNumero = !!nf.numero && (nf.manual || nf.status === 'AUTHORIZED' || !!nf.pdfUrl);
  const ref = f.competencia ? 'Mensalidade de ' + nomeComp(f.competencia) : f.descricao || 'Fatura';
  const sis = ORIGENS[f.origem]?.nome || 'NEXUM', base = String(cfg.nfse?.descricao || 'Licença de uso de software (SaaS) - mensalidade').replace(/[—–]/g, '-');
  return {
    origem: f.origem, numero: temNumero ? String(nf.numero) : '', codigo: nf.codigo || '', emitidaEm: temNumero ? nf.emitidaEm || null : null,
    competencia: f.competencia ? nomeComp(f.competencia) : '', descricao: `${base} ${sis}. ${ref}.`, valor: f.valorPago ?? f.valor, pagoData: f.pagoData || '', forma: f.forma || '',
    controle: f.recibo || id, link: /^https:\/\//.test(nf.pdfUrl || '') ? nf.pdfUrl : '',
    tomador: { nome: cli.razao || cli.nome, doc: cli.doc, email: cli.email, endereco: cli.endereco || '', cidade: cli.cidade || '', uf: cli.uf || '', cep: cli.cep || '', inscricao: 'Matrícula ' + (cli.matricula || f.matricula) },
    emitente: cfg.empresa || {}, codigoServico: cfg.nfse?.codigoServico || '', aliquota: Number(cfg.nfse?.iss) || 0,
  };
}
