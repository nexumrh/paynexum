// Recibo de pagamento em PDF (enviado por e-mail quando a fatura é paga e baixado no app).
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { brl, dataBr, docFmt, nomeComp, ORIGENS, sha256, r2 } from './base.js';

const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CN = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function ate999(n) {
  if (n === 0) return ''; if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(CN[c]);
  if (r) p.push(r < 20 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ' e ' + U[r % 10] : ''));
  return p.join(' e ');
}
export function extenso(valor) {
  const v = r2(valor), reais = Math.floor(v), cent = Math.round((v - reais) * 100), partes = [];
  const mil = Math.floor(reais / 1000) % 1000, mi = Math.floor(reais / 1e6), un = reais % 1000;
  if (mi) partes.push(ate999(mi) + (mi === 1 ? ' milhão' : ' milhões'));
  if (mil) partes.push(mil === 1 ? 'mil' : ate999(mil) + ' mil');
  if (un) partes.push(ate999(un));
  let t = partes.length ? partes.join(partes.length > 1 && (un < 100 || un % 100 === 0) && un ? ' e ' : ' ') + (reais === 1 ? ' real' : (reais % 1e6 === 0 && reais ? ' de reais' : ' reais')) : '';
  if (cent) t += (t ? ' e ' : '') + ate999(cent) + (cent === 1 ? ' centavo' : ' centavos');
  return t || 'zero real';
}

const AZUL = rgb(0.086, 0.388, 0.941), NAVY = rgb(0.02, 0.055, 0.149), CINZA = rgb(0.39, 0.45, 0.55), LINHA = rgb(0.86, 0.9, 0.96), VERDE = rgb(0.086, 0.64, 0.29), CLARO = rgb(0.953, 0.968, 1);

/** f: fatura; cli: cliente; emp: dados da empresa emissora (config.empresa). Devolve base64. */
export async function reciboPdf({ id, f, cli, emp, numero }) {
  const pdf = await PDFDocument.create(), pg = pdf.addPage([595.28, 841.89]);
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, M = 46;
  const WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  const limpo = (s) => String(s ?? '').replace(/→/g, '>').replace(/[✔✓]/g, '').replace(/./gu, (c) => (c.charCodeAt(0) <= 255 || WIN.includes(c) ? c : '?'));
  const tx = (s, x, y, o = {}) => pg.drawText(limpo(s), { x, y, size: o.s || 10, font: o.b ? B : R, color: o.c || NAVY });
  const larg = (s, o = {}) => (o.b ? B : R).widthOfTextAtSize(limpo(s), o.s || 10);
  const quebra = (s, max, o = {}) => { const ps = String(s || '').split(' '), ls = []; let l = ''; for (const p of ps) { const t = l ? l + ' ' + p : p; if (larg(t, o) > max && l) { ls.push(l); l = p; } else l = t; } if (l) ls.push(l); return ls; };

  // faixa do topo
  pg.drawRectangle({ x: 0, y: 841.89 - 118, width: W, height: 118, color: NAVY });
  pg.drawRectangle({ x: 0, y: 841.89 - 122, width: W, height: 4, color: AZUL });
  tx('NEXUM', M, 778, { s: 22, b: true, c: rgb(1, 1, 1) }); tx('PAY', M + larg('NEXUM ', { s: 22, b: true }), 778, { s: 22, b: true, c: rgb(0.5, 0.71, 1) });
  tx(emp.razao || emp.nome || 'NEXUM', M, 758, { s: 9, c: rgb(0.78, 0.84, 0.95) });
  tx([emp.cnpj ? 'CNPJ ' + docFmt(emp.cnpj) : '', [emp.cidade, emp.uf].filter(Boolean).join('/')].filter(Boolean).join('  ·  '), M, 745, { s: 9, c: rgb(0.78, 0.84, 0.95) });
  const tit = 'RECIBO DE PAGAMENTO'; tx(tit, W - M - larg(tit, { s: 15, b: true }), 778, { s: 15, b: true, c: rgb(1, 1, 1) });
  const nn = 'Nº ' + numero; tx(nn, W - M - larg(nn, { s: 10, b: true }), 760, { s: 10, b: true, c: rgb(0.5, 0.71, 1) });
  const de = 'Emitido em ' + new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' às ').split(' às ').map((x, i) => (i ? x : dataBr(x))).join(' às ');
  tx(de, W - M - larg(de, { s: 9 }), 745, { s: 9, c: rgb(0.78, 0.84, 0.95) });

  // valor em destaque
  let y = 680;
  pg.drawRectangle({ x: M, y: y - 26, width: W - 2 * M, height: 70, color: CLARO, borderColor: LINHA, borderWidth: 1 });
  tx('VALOR PAGO', M + 18, y + 22, { s: 8.5, b: true, c: CINZA });
  tx(brl(f.valorPago ?? f.valor), M + 18, y - 4, { s: 24, b: true, c: VERDE });
  const st = 'PAGO'; pg.drawRectangle({ x: W - M - 78, y: y + 2, width: 60, height: 22, color: VERDE }); tx(st, W - M - 48 - larg(st, { s: 10, b: true }) / 2, y + 9, { s: 10, b: true, c: rgb(1, 1, 1) });
  y -= 52;
  const ext = 'Recebemos de ' + (cli.razao || cli.nome) + ' a importância de ' + extenso(f.valorPago ?? f.valor) + ', referente ao pagamento descrito abaixo, dando plena quitação.';
  for (const l of quebra(ext, W - 2 * M, { s: 10.5 })) { tx(l, M, y, { s: 10.5 }); y -= 15; }

  // blocos
  const bloco = (titulo, linhas) => {
    y -= 14; tx(titulo, M, y, { s: 9, b: true, c: AZUL }); y -= 6; pg.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINHA }); y -= 16;
    const col = (W - 2 * M) / 2;
    for (let i = 0; i < linhas.length; i += 2) {
      for (let j = 0; j < 2; j++) { const it = linhas[i + j]; if (!it) continue; tx(it[0].toUpperCase(), M + j * col, y, { s: 7.5, b: true, c: CINZA }); tx(it[1], M + j * col, y - 13, { s: 10.5, b: !!it[2] }); }
      y -= 34;
    }
  };
  bloco('PAGADOR', [['Razão social / nome', cli.razao || cli.nome, 1], ['CPF / CNPJ', docFmt(cli.doc) || '—'], ['Matrícula Nexum Pay', cli.matricula || f.matricula, 1], ['E-mail', cli.email || '—']]);
  bloco('PAGAMENTO', [['Sistema contratado', ORIGENS[f.origem]?.nome || 'NEXUM', 1], ['Referência', f.competencia ? nomeComp(f.competencia) : (f.descricao || '—')], ['Descrição', (f.descricao || 'Mensalidade').slice(0, 48)], ['Vencimento', dataBr(f.vencimento)],
    ['Valor da fatura', brl(f.valor)], ['Multa e juros', brl(Math.max(0, r2((f.valorPago ?? f.valor) - f.valor)))], ['Data do pagamento', dataBr(f.pagoData || new Date(f.pagoEm || Date.now()).toISOString())], ['Forma de pagamento', f.forma || 'Asaas'],
    ['Fatura', id], ['Cobrança Asaas', f.asaas?.id || '—']]);
  if (f.nfse?.numero) bloco('NOTA FISCAL DE SERVIÇO', [['Número da NFS-e', String(f.nfse.numero), 1], ['Situação', 'Autorizada']]);

  // autenticação
  const aut = (await sha256(`${id}|${f.matricula}|${f.valorPago ?? f.valor}|${f.pagoEm}`)).slice(0, 32).toUpperCase().replace(/(.{4})/g, '$1 ').trim();
  y -= 6; pg.drawRectangle({ x: M, y: y - 44, width: W - 2 * M, height: 52, color: CLARO, borderColor: LINHA, borderWidth: 1 });
  tx('AUTENTICAÇÃO ELETRÔNICA', M + 14, y - 8, { s: 7.5, b: true, c: CINZA }); tx(aut, M + 14, y - 24, { s: 10, b: true, c: AZUL });
  tx('Confira este recibo no app Nexum Pay (Faturas → Pagas).', M + 14, y - 37, { s: 8, c: CINZA });

  // rodapé
  pg.drawLine({ start: { x: M, y: 92 }, end: { x: W - M, y: 92 }, thickness: 1, color: LINHA });
  const rod = [emp.razao || emp.nome || 'NEXUM', emp.endereco, emp.email, emp.telefone].filter(Boolean).join('  ·  ');
  for (const [i, l] of quebra(rod, W - 2 * M, { s: 8 }).entries()) tx(l, M, 78 - i * 11, { s: 8, c: CINZA });
  tx('Pagamento processado pelo Asaas, instituição de pagamento autorizada pelo Banco Central do Brasil. Documento gerado eletronicamente.', M, 50, { s: 7.5, c: CINZA });
  tx('NEXUM PAY', W - M - larg('NEXUM PAY', { s: 8, b: true }), 34, { s: 8, b: true, c: AZUL });

  pdf.setTitle(`Recibo ${numero} - NEXUM PAY`); pdf.setAuthor('NEXUM PAY'); pdf.setCreator('NEXUM PAY');
  const bytes = await pdf.save();
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
