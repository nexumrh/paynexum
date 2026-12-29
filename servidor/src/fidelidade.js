// Plano Fidelidade no Nexum Pay (NEXUM RH, NexumCell e DATACON).
// O cliente vê o preço com desconto, escolhe, assina o termo aditivo no app e a mensalidade já passa a vir com o desconto.
//   NEXUM RH: preços por plano definidos no Painel do Dono do NEXUM RH (plataforma/fidelidade; padrão 12 meses, 149/299/539).
//   NexumCell e DATACON: percentual de desconto e meses definidos no Portal do Dono do Nexum Pay (pay_config/geral.fidelidade).
//     Enquanto o dono não liga e não põe o percentual, a fidelidade não aparece para esses clientes.
// Rotas: cliente → fidelidade {acao:'ver'|'aderir'}; público → fidelidadePrecos {origem}; dono → fidelidade {salvar?}.
import { db, C, config, erro, agora, hoje, r2, brl, texto, soD, docFmt, sha256, dataBr, ORIGENS, registrar, notificarDono, exigirCliente, APP_URL } from './base.js';
import { grupoCnpj } from './cliente.js';
import { gerarBoleto, cancelarBoleto, asaasLigado } from './asaas.js';
import { enviarEmail, htmlEmail } from './mensagens.js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// ---------------------------------------------------------------- preços
export const RH_PLANOS = { essencial: { nome: 'Ponto Essencial', limite: 10, cheio: 189 }, profissional: { nome: 'Profissional', limite: 50, cheio: 349 }, empresa: { nome: 'Empresarial', limite: 99999, cheio: 589 } };
export const RH_FID_PADRAO = { meses: 12, precos: { essencial: 149, profissional: 299, empresa: 539 } }; // o mesmo padrão do Painel do Dono do NEXUM RH
const ORIGENS_PCT = ['NEXUMCELL', 'DATACON'];
const PCT_PADRAO = { ligada: true, descontoPct: 10, meses: 12 };
const MESES_OK = (n) => Math.min(36, Math.max(3, Math.floor(Number(n) || 12)));
// NexumCell em dois níveis (pedido da Wevellen em 21/12/2026): a Básica ganha 2 licenças de venda e a Premium ganha 10.
// O que muda entre os dois é o prazo e as licenças; o percentual e os meses de cada um mudam no Portal do Dono.
const LIC_OK = (n, p) => Math.min(100, Math.max(0, Math.floor(Number(n ?? p) || 0)));
export const NC_PREMIUM_PADRAO = { ligada: true, meses: 24, licencas: 10 };
export const NC_BASICA_LICENCAS = 2;

async function cfgRh() {
  const cfg = await config(), d = (await db.collection('plataforma').doc('fidelidade').get()).data() || {};
  const cheios = { ...Object.fromEntries(Object.entries(RH_PLANOS).map(([k, p]) => [k, p.cheio])), ...(cfg.origens.NEXUM_RH?.precos || {}) };
  const fiel = { ...RH_FID_PADRAO.precos, ...(d.precos || {}) };
  const planos = Object.keys(RH_PLANOS).map((k) => ({ k, nome: RH_PLANOS[k].nome, limite: RH_PLANOS[k].limite, cheio: r2(cheios[k]), fiel: r2(fiel[k]) }))
    .filter((p) => p.cheio > 0 && p.fiel > 0 && p.fiel < p.cheio).map((p) => ({ ...p, desconto: r2(p.cheio - p.fiel) }));
  return { meses: MESES_OK(d.meses || RH_FID_PADRAO.meses), planos, ligada: d.ligada !== false };
}
export async function cfgPct(origem) {
  // padrão definido pela Wevellen em 15/12/2026: 10% por 12 meses na NexumCell e no DATACON (o Portal do Dono pode mudar ou desligar)
  const f = ((await config()).fidelidade || {})[origem] || PCT_PADRAO, pct = r2(f.descontoPct);
  const r = { ligada: f.ligada === true && pct > 0 && pct < 100, descontoPct: pct, meses: MESES_OK(f.meses || 12) };
  if (origem !== 'NEXUMCELL') return { ...r, niveis: [{ k: 'atual', nome: 'Plano Fidelidade', meses: r.meses, descontoPct: pct, licencas: 0 }] };
  const pm = { ...NC_PREMIUM_PADRAO, ...(f.premium || {}) }, ppct = r2(pm.descontoPct ?? pct);
  const niveis = [{ k: 'basica', nome: 'Fidelidade Básica', meses: r.meses, descontoPct: pct, licencas: LIC_OK(f.licencas, NC_BASICA_LICENCAS) }];
  if (pm.ligada !== false && ppct > 0 && ppct < 100) niveis.push({ k: 'premium', nome: 'Fidelidade Premium', meses: MESES_OK(pm.meses), descontoPct: ppct, licencas: LIC_OK(pm.licencas, NC_PREMIUM_PADRAO.licencas), destaque: true });
  return { ...r, niveis };
}

export const fidAtiva = (c, hj = hoje()) => !!(c?.fidelidade && !c.fidelidade.encerradaEm && c.fidelidade.fim >= hj);
/** Valor da mensalidade com a fidelidade (usado na sincronização com o sistema de origem). */
export function valorComFidelidade(c, valorOrigem) {
  if (!fidAtiva(c)) return r2(valorOrigem);
  const f = c.fidelidade;
  return f.tipo === 'percentual' ? r2(Number(valorOrigem) * (1 - (Number(f.descontoPct) || 0) / 100)) : r2(f.mensal);
}

/** Oferta para um cliente do Nexum Pay (ou null). */
export async function oferta(c) {
  const o = c.origem, sistema = ORIGENS[o]?.nome || 'NEXUM';
  if (o === 'NEXUM_RH') {
    const r = await cfgRh(); if (!r.ligada || !r.planos.length) return null;
    const atual = RH_PLANOS[c.plano] ? c.plano : 'essencial';
    return { origem: o, sistema, tipo: 'planos', meses: r.meses, atual, planos: r.planos };
  }
  if (ORIGENS_PCT.includes(o)) {
    const r = await cfgPct(o); if (!r.ligada) return null;
    const cheio = r2(c.valorOrigem ?? c.valorMensal); if (!(cheio > 0)) return null;
    const planos = r.niveis.map((n) => { const fiel = r2(cheio * (1 - n.descontoPct / 100)); return { ...n, nome: n.k === 'atual' ? c.plano || 'Plano atual' : n.nome, cheio, fiel, desconto: r2(cheio - fiel) }; });
    return { origem: o, sistema, tipo: 'percentual', meses: r.meses, descontoPct: r.descontoPct, atual: planos[0].k, planos };
  }
  return null;
}

// ---------------------------------------------------------------- contrato
const EXT = { 3: 'três', 6: 'seis', 12: 'doze', 18: 'dezoito', 24: 'vinte e quatro', 36: 'trinta e seis' };
const EXT_N = { 1: 'uma', 2: 'duas', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 8: 'oito', 10: 'dez', 12: 'doze', 15: 'quinze', 20: 'vinte' };
async function contratada() {
  const cfg = await config(), p = (await db.collection('plataforma').doc('publico').get()).data() || {};
  return { razao: cfg.empresa.razao || p.razao || cfg.empresa.nome || 'NEXUM', cnpj: cfg.empresa.cnpj || p.cnpj || '', endereco: cfg.empresa.endereco || p.endereco || '', foro: p.foro || [cfg.empresa.cidade, cfg.empresa.uf].filter(Boolean).join('/') || 'Foz do Iguaçu/PR' };
}
/** Cláusulas do termo aditivo (a mesma base do contrato do Plano Fidelidade do NEXUM RH). Texto para revisão da NEXUM, não é parecer jurídico. */
export function clausulas({ sistema, emp, cli, plano, planoAnterior, meses, tipo, descontoPct, assinante }) {
  meses = plano.meses || meses; descontoPct = plano.descontoPct ?? descontoPct;
  const d = r2(plano.cheio - plano.fiel), muda = planoAnterior && planoAnterior.k !== plano.k, lic = Number(plano.licencas) || 0, nivel = tipo === 'percentual' && plano.k !== 'atual' ? plano.nome : '';
  const desc = tipo === 'percentual' ? `desconto de ${descontoPct.toLocaleString('pt-BR')}% sobre a mensalidade do ${sistema}, que hoje é de ${brl(plano.cheio)} e passa a ${brl(plano.fiel)} por mês (desconto de ${brl(d)} por mês)` : `desconto de ${brl(d)} por mês na mensalidade do plano ${plano.nome}, que passa de ${brl(plano.cheio)} para ${brl(plano.fiel)} por mês`;
  const cs = [
    ['DO OBJETO E DO BENEFÍCIO', `${nivel ? `A CONTRATANTE adere ao nível ${nivel} do Plano Fidelidade. ` : ''}${muda ? `A CONTRATANTE passa do plano ${planoAnterior.nome} para o plano ${plano.nome} a partir da data deste aceite. ` : ''}Em troca da permanência mínima prevista na cláusula 2ª, a NEXUM concede à CONTRATANTE ${desc}, a partir da mensalidade do mês deste aceite, se ainda não estiver paga, e nas seguintes.${tipo === 'percentual' ? ' Se a mensalidade mudar por alteração do número de lojas, usuários ou plano, o mesmo percentual de desconto vale sobre o novo valor.' : ''}`],
    ...(lic > 0 ? [['DAS LICENÇAS DE VENDA EM BÔNUS', `Além do desconto, a NEXUM credita, sem custo, ${lic} (${EXT_N[lic] || lic}) licença${lic > 1 ? 's' : ''} de venda do ${sistema} na loja da CONTRATANTE, em até 2 (dois) dias úteis da data deste aceite. As licenças em bônus funcionam como as licenças compradas, não vencem, não têm valor em dinheiro e não são devolvidas, trocadas ou reembolsadas, inclusive no encerramento do contrato. Se a CONTRATANTE tiver mais de uma loja, as licenças entram na primeira loja cadastrada, e a NEXUM pode passá-las para outra loja da mesma empresa a pedido da CONTRATANTE.`]] : []),
    ['DO PRAZO DE PERMANÊNCIA', `O prazo de permanência é de ${meses} (${EXT[meses] || meses}) meses contados da data deste aceite. Ao fim do prazo, o desconto termina e a mensalidade volta ao preço vigente do plano, salvo nova adesão. Durante o prazo, continua valendo também a fidelidade prevista no contrato de uso.`],
    ['DA MULTA POR ENCERRAMENTO ANTECIPADO', `Se a CONTRATANTE cancelar o serviço, ou der causa à sua rescisão, antes do fim do prazo de permanência, pagará multa compensatória igual à soma das mensalidades que faltam até o fim do prazo de permanência, já com o desconto deste plano: ${brl(plano.fiel)} por mês multiplicado pelo número de mensalidades ainda não vencidas, abatidos os períodos já pagos e ainda não usados. A multa tem natureza de cláusula penal compensatória (arts. 408 a 416 do Código Civil), prefixa as perdas e danos pela rescisão antecipada e substitui, no mesmo período, a multa do contrato de uso, sem se somar a ela. Exemplo: saindo depois de pagar o 4º mês, faltam ${Math.max(0, meses - 4)} mensalidades e a multa é de ${brl(plano.fiel * Math.max(0, meses - 4))}.`],
    ['DAS HIPÓTESES SEM MULTA', 'Não haverá multa se: (a) a NEXUM descumprir o contrato; (b) o sistema ficar indisponível por mais de 72 (setenta e duas) horas seguidas por falha da NEXUM; (c) a NEXUM reajustar o preço do plano durante o prazo de permanência; (d) houver encerramento das atividades da CONTRATANTE, comprovado pela baixa do CNPJ.'],
    ['DO PAGAMENTO DA MULTA E DO ATRASO', 'A multa será cobrada pelo Nexum Pay, por PIX, boleto ou cartão, com vencimento em 5 (cinco) dias do encerramento. O atraso no pagamento da multa ou de qualquer mensalidade sujeitará a CONTRATANTE a multa moratória de 2% (dois por cento), juros de 1% (um por cento) ao mês e correção monetária pelo IPCA.'],
    ['DA COBRANÇA E DA INCLUSÃO NOS ÓRGÃOS DE PROTEÇÃO AO CRÉDITO', 'A NEXUM enviará lembretes de pagamento por e-mail e WhatsApp. Persistindo o débito por mais de 30 (trinta) dias do vencimento, a CONTRATANTE será notificada por escrito, com prazo de 10 (dez) dias para pagamento, e, não havendo pagamento, o débito poderá ser incluído nos órgãos de proteção ao crédito (SPC/Serasa), nos termos do art. 43, § 2º, do Código de Defesa do Consumidor e da Súmula 359 do STJ, sem prejuízo da cobrança judicial, com honorários de 10% (dez por cento).'],
    ['DOS DADOS PESSOAIS', 'Os dados informados neste aceite (nome e CPF de quem assina, IP e aparelho) serão tratados pela NEXUM para a execução deste contrato, a prova do aceite e o exercício regular de direitos, inclusive a cobrança, nos termos do art. 7º, incisos V e VI, da Lei 13.709/2018 (LGPD).'],
    ['DA ASSINATURA ELETRÔNICA', 'As partes reconhecem como válida a assinatura eletrônica deste instrumento, feita no app Nexum Pay com a sessão da matrícula da CONTRATANTE, com o registro de data, hora, IP, aparelho, assinatura manuscrita digitalizada e código de integridade (SHA-256), nos termos do art. 10, § 2º, da MP 2.200-2/2001, da Lei 14.063/2020 e dos arts. 107 e 425 do Código Civil. O signatário declara ter poderes para representar a CONTRATANTE.'],
    ['DO FORO', `Fica eleito o foro da Comarca de ${emp.foro || 'Foz do Iguaçu/PR'}.`],
  ];
  const partes = `CONTRATADA: ${emp.razao}${emp.cnpj ? ', CNPJ ' + docFmt(emp.cnpj) : ''}${emp.endereco ? ', com sede em ' + emp.endereco : ''}, doravante NEXUM. CONTRATANTE: ${cli.razao || cli.nome}${cli.doc ? ', CNPJ/CPF ' + docFmt(cli.doc) : ''}, matrícula Nexum Pay ${cli.matricula}, representada por ${assinante ? assinante.nome + ', CPF ' + docFmt(assinante.cpf) : 'quem assina eletronicamente este instrumento'}.`;
  const intro = `As partes, já vinculadas pelo contrato de uso do ${sistema}, cujas cláusulas permanecem em vigor, ajustam a adesão ao Plano Fidelidade nas condições seguintes:`;
  return { titulo: `CONTRATO DE ADESÃO AO PLANO FIDELIDADE ${sistema.toUpperCase()}`, sub: `Termo aditivo ao contrato de uso do ${sistema}${nivel ? ' · ' + nivel : ''} · Prazo de ${meses} meses${lic ? ` · ${lic} licenças em bônus` : ''}`, partes, intro, cs };
}
const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function contratoHtml(k) {
  return `<h2>${escH(k.titulo)}</h2><div class="ct">${escH(k.sub)}</div><p>${escH(k.partes)}</p><p>${escH(k.intro)}</p>` + k.cs.map(([t, p], i) => `<p><b class="cl">CLÁUSULA ${i + 1}ª – ${escH(t)}.</b> ${escH(p)}</p>`).join('');
}
export function contratoTexto(k) { return [k.titulo, k.sub, k.partes, k.intro, ...k.cs.map(([t, p], i) => `CLÁUSULA ${i + 1}ª – ${t}. ${p}`)].join('\n\n'); }

// ---------------------------------------------------------------- PDF do contrato assinado
const NAVY = rgb(0.02, 0.055, 0.149), AZUL = rgb(0.086, 0.388, 0.941), CINZA = rgb(0.39, 0.45, 0.55), LINHA = rgb(0.86, 0.9, 0.96);
export async function contratoPdf(k, cert, assinaturaPng) {
  const pdf = await PDFDocument.create(), R = await pdf.embedFont(StandardFonts.TimesRoman), B = await pdf.embedFont(StandardFonts.TimesRomanBold), H = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, A = 841.89, M = 54, WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  const limpo = (s) => String(s ?? '').replace(/./gu, (c) => (c.charCodeAt(0) <= 255 || WIN.includes(c) ? c : '?'));
  let pg, y;
  const nova = () => { pg = pdf.addPage([W, A]); y = A - M; pg.drawText(limpo('NEXUM · Plano Fidelidade · matrícula ' + cert.matricula), { x: M, y: 24, size: 8, font: R, color: CINZA }); };
  const larg = (s, f, t) => f.widthOfTextAtSize(limpo(s), t);
  const linhas = (s, f, t, max) => { const out = []; let l = ''; for (const p of String(s).split(/\s+/)) { const x = l ? l + ' ' + p : p; if (larg(x, f, t) > max && l) { out.push(l); l = p; } else l = x; } if (l) out.push(l); return out; };
  const par = (s, o = {}) => { const f = o.f || R, t = o.t || 10.5; for (const l of linhas(s, f, t, W - 2 * M)) { if (y < M + 20) nova(); const x = o.centro ? (W - larg(l, f, t)) / 2 : M; pg.drawText(limpo(l), { x, y, size: t, font: f, color: o.c || NAVY }); y -= t * 1.45; } y -= o.dep ?? 6; };
  nova();
  pg.drawText('NEXUM', { x: M, y, size: 16, font: H, color: AZUL }); y -= 30;
  par(k.titulo, { f: B, t: 12.5, centro: true, dep: 2 }); par(k.sub, { t: 9.5, centro: true, c: CINZA, dep: 12 });
  par(k.partes); par(k.intro);
  k.cs.forEach(([t, p], i) => par(`CLÁUSULA ${i + 1}ª – ${t}. ${p}`));
  if (y < 260) nova();
  y -= 8; pg.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINHA }); y -= 18;
  pg.drawText('CERTIFICADO DE ASSINATURA ELETRÔNICA', { x: M, y, size: 10, font: H, color: AZUL }); y -= 18;
  for (const [a, b] of [['Assinado por', cert.nome], ['CPF', docFmt(cert.cpf)], ['Em nome de', cert.empresa], ['Data e hora (Brasília)', cert.quando], ['IP', cert.ip], ['Aparelho', cert.aparelho], ['Código de integridade (SHA-256)', cert.hash]]) {
    if (!b) continue; pg.drawText(limpo(a), { x: M, y, size: 8.5, font: R, color: CINZA });
    for (const l of linhas(b, B, 9, W - 2 * M - 150)) { pg.drawText(limpo(l), { x: M + 150, y, size: 9, font: B, color: NAVY }); y -= 13; }
    y -= 2;
  }
  if (assinaturaPng) { try { const img = await pdf.embedPng(assinaturaPng), h = 70, w = Math.min(260, (img.width / img.height) * h); if (y < M + h + 30) nova(); y -= h; pg.drawImage(img, { x: M, y, width: w, height: h }); y -= 12; pg.drawText('Assinatura', { x: M, y, size: 8.5, font: R, color: CINZA }); } catch (e) { } }
  return pdf.saveAsBase64();
}

// ---------------------------------------------------------------- adesão
const addMesesData = (iso, n) => { const [a, m, d] = iso.split('-').map(Number), x = new Date(Date.UTC(a, m - 1 + n, d, 12)); if (x.getUTCDate() !== d) x.setUTCDate(0); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
function cpfOk(c) { c = soD(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false; for (const t of [9, 10]) { let s = 0; for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i); if (((s * 10) % 11) % 10 !== +c[t]) return false; } return true; }
const pubFid = (f) => f ? { tok: f.tok, tipo: f.tipo, plano: f.plano, planoNome: f.planoNome, cheio: f.cheio, mensal: f.mensal, descontoMensal: f.descontoMensal, descontoPct: f.descontoPct || null, meses: f.meses, inicio: f.inicio, fim: f.fim, assinadaEm: f.assinadaEm, encerradaEm: f.encerradaEm || null, licencas: f.licencas || 0, licencasCredito: f.licencasCredito || null } : null;
function mesAtual(f, hj = hoje()) { const [a, m, d] = f.inicio.split('-').map(Number), [b, n, e] = hj.split('-').map(Number); return Math.min(f.meses, Math.max(1, (b - a) * 12 + (n - m) + (e >= d ? 1 : 0))); }

async function ver(c) {
  if (c.fidelidadePendente?.tok && !fidAtiva(c)) return { ativa: false, pendente: c.fidelidadePendente, oferta: null, sistema: ORIGENS[c.origem]?.nome || 'NEXUM' }; // [VS-29-dez] esperando o SOLUTION
  if (c.fidelidade) {
    const f = c.fidelidade, ativa = fidAtiva(c), mes = ativa ? mesAtual(f) : null;
    if (ativa || f.encerradaEm || f.fim >= hoje()) return { ativa, fidelidade: pubFid(f), mes, economia: r2(f.descontoMensal * (mes || f.meses)), oferta: null, sistema: ORIGENS[c.origem]?.nome || 'NEXUM' };
  }
  const of = await oferta(c); if (!of) return { ativa: false, oferta: null, sistema: ORIGENS[c.origem]?.nome || 'NEXUM' };
  const emp = await contratada(), atualRh = of.tipo === 'planos' ? { k: of.atual, nome: RH_PLANOS[of.atual]?.nome || of.atual } : null;
  const contratos = Object.fromEntries(of.planos.map((p) => [p.k, contratoHtml(clausulas({ sistema: of.sistema, emp, cli: c, plano: p, planoAnterior: atualRh, meses: of.meses, tipo: of.tipo, descontoPct: of.descontoPct }))]));
  return { ativa: false, oferta: of, contratos, sistema: of.sistema };
}

async function aderir(d, c, req) {
  if (fidAtiva(c)) throw erro('A sua empresa já está no Plano Fidelidade.');
  if (c.fidelidadePendente?.tok) throw erro('A sua assinatura do Plano Fidelidade já está com a equipe da NEXUM. O desconto entra assim que ela confirmar.');
  const of = await oferta(c); if (!of) throw erro('O Plano Fidelidade não está disponível para a sua conta agora. Fale com o suporte.');
  const p = of.planos.find((x) => x.k === String(d.plano || of.atual)) || (of.planos.length === 1 ? of.planos[0] : null);
  if (!p) throw erro('Escolha um dos planos da fidelidade.');
  const nome = texto(d.nome, 100), cpf = soD(d.cpf), ass = String(d.assinatura || '');
  if (d.aceito !== true) throw erro('Marque que leu e aceita o contrato.');
  if (nome.split(' ').filter(Boolean).length < 2) throw erro('Escreva o nome completo de quem assina.');
  if (!cpfOk(cpf)) throw erro('Confira o CPF de quem assina.');
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(ass) || ass.length < 1500) throw erro('Desenhe a assinatura no quadro.');
  if (ass.length > 400000) throw erro('A assinatura ficou grande demais. Limpe e desenhe de novo.');
  const emp = await contratada(), atualRh = of.tipo === 'planos' ? { k: of.atual, nome: RH_PLANOS[of.atual]?.nome || of.atual } : null;
  const assinante = { nome, cpf }, k = clausulas({ sistema: of.sistema, emp, cli: c, plano: p, planoAnterior: atualRh, meses: of.meses, tipo: of.tipo, descontoPct: of.descontoPct, assinante });
  const meses = p.meses || of.meses, pct = p.descontoPct ?? of.descontoPct, lic = of.tipo === 'percentual' ? Number(p.licencas) || 0 : 0;
  const html = contratoHtml(k), txt = contratoTexto(k), em = new Date().toISOString(), ini = hoje(), fim = addMesesData(ini, meses);
  const ip = req.headers.get('CF-Connecting-IP') || (req.headers.get('X-Forwarded-For') || '').split(',')[0], aparelho = texto(req.headers.get('User-Agent'), 160), cidadeIp = texto([req.cf?.city, req.cf?.region].filter(Boolean).join('/'), 60);
  const hash = await sha256([txt, nome, cpf, c.matricula, em, ass.length].join('|'));
  const tok = [...crypto.getRandomValues(new Uint8Array(18))].map((x) => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 56]).join('');
  const fid = { tok, tipo: of.tipo, origem: c.origem, plano: p.k, planoNome: p.nome, planoAnterior: c.plano || '', cheio: p.cheio, mensal: p.fiel, descontoMensal: r2(p.cheio - p.fiel), ...(of.tipo === 'percentual' ? { descontoPct: pct } : {}),
    meses, inicio: ini, fim, assinadaEm: em, nome, cpf, ip, cidadeIp, aparelho, hash, via: 'nexum-pay', ...(lic ? { licencas: lic, licencasCredito: { ok: false, pendente: true } } : {}) };
  // [VS-29-dez] fidelidade só pelo SOLUTION: a assinatura fica esperando a equipe efetivar (vendas-solution.js)
  if (typeof globalThis.__npayFidSolution === 'function') { const pend = await globalThis.__npayFidSolution({ c, of, p, fid, k, html, txt, ass }); if (pend) return pend; }
  return aplicarAdesao({ c, of, p, fid, k, html, txt, ass });
}

/** Aplica a adesão assinada: contrato, plano e desconto, faturas, licenças e e-mail (na hora ou quando o SOLUTION efetiva). */
export async function aplicarAdesao({ c, of, p, fid, k, html, txt, ass, por = null }) {
  const { tok, nome, cpf, ip, cidadeIp, aparelho, hash, meses, fim } = fid, em = fid.assinadaEm, ini = fid.inicio, lic = Number(fid.licencas) || 0;
  await db.collection('pay_fidelidade').doc(tok).set({ ...fid, matricula: c.matricula, empresa: c.nome, doc: c.doc || '', email: c.email || '', html, texto: txt, assinatura: ass, ...(por ? { efetivadaPor: por, efetivadaEm: new Date().toISOString() } : {}) });
  await C.clientes().doc(c.matricula).set({ fidelidade: fid, valorMensal: p.fiel, ...(of.tipo === 'planos' ? { plano: p.k } : {}) }, { merge: true });

  // NEXUM RH: o Painel do Dono do RH mostra a fidelidade (multa, contrato) e o plano novo vale na hora
  if (c.origem === 'NEXUM_RH' && c.origemId) {
    await db.collection('tenants').doc(c.origemId).set({ fidelidade: { tok, inicio: ini, fim, meses, plano: p.k, mensal: p.fiel, cheio: p.cheio, descontoMensal: fid.descontoMensal, via: 'nexum-pay', assinadaEm: em }, ...(p.k !== c.plano ? { plano: p.k } : {}) }, { merge: true });
    await db.collection('fidelidadeAdesoes').doc(tok).set({ tid: c.origemId, empresa: c.nome || '', cnpj: c.doc || '', email: c.email || '', telefone: c.telefone || '', plano: p.k, planoAtual: of.atual, precoAtual: RH_PLANOS[of.atual]?.cheio || p.cheio, precoCheio: p.cheio, precoFiel: p.fiel, meses,
      status: 'assinada', criadaEm: em, criadaPor: por ? `Cliente pelo Nexum Pay (efetivada por ${por.nome})` : 'Cliente pelo Nexum Pay', assinadaEm: em, nome, cpf, ip, cidadeIp, aparelho, hash, html, assinatura: ass, matricula: c.matricula });
  }

  // mensalidades em aberto que ainda vão vencer: já com o desconto
  const hj = hoje(), abertas = (await C.faturas().where('matricula', '==', c.matricula).get()).docs.map((x) => ({ id: x.id, ...x.data() }))
    .filter((f) => f.situacao === 'ABERTA' && f.tipo === 'MENSALIDADE' && String(f.competencia || f.vencimento).slice(0, 7) >= hj.slice(0, 7) && r2(f.valor) !== p.fiel);
  let ajustadas = 0;
  for (const f of abertas) {
    const temBoleto = f.asaas?.id && f.asaas.status !== 'DELETED';
    try {
      if (temBoleto) await cancelarBoleto(f.id, 'Plano Fidelidade');
      await C.faturas().doc(f.id).set({ valor: p.fiel, valorSemFidelidade: f.valor, fidelidade: tok }, { merge: true });
      if (temBoleto && asaasLigado()) await gerarBoleto(f.id, 'Plano Fidelidade').catch(() => null);
      ajustadas++;
    } catch (e) { await notificarDono('FIDELIDADE', 'Fatura não ajustada na fidelidade', `${c.nome}: a fatura ${f.id} não recebeu o desconto (${e.message}). Ajuste em Faturas.`, { matricula: c.matricula }); }
  }

  // NexumCell: licenças de venda em bônus (o servidor da NexumCell credita na loja; se falhar, a rotina tenta de novo)
  let credito = null;
  if (lic) credito = await creditarLicencas({ ...c, fidelidade: fid });

  // contrato por e-mail (PDF assinado)
  const quando = new Date(Date.parse(em) - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1');
  let envio = { ok: false, motivo: 'sem e-mail' };
  try {
    const b64 = await contratoPdf(k, { nome, cpf, empresa: c.razao || c.nome, quando, ip, aparelho, hash, matricula: c.matricula }, Uint8Array.from(atob(ass.split(',')[1]), (x) => x.charCodeAt(0)));
    await db.collection('pay_fidelidade').doc(tok).set({ pdfGerado: true }, { merge: true });
    if (c.email) envio = await enviarEmail(c.email, `Seu contrato do Plano Fidelidade · ${of.sistema}`, htmlEmail({ titulo: 'Plano Fidelidade ativo',
      destaque: [['Mensalidade', brl(p.fiel)], ['Desconto', brl(fid.descontoMensal) + '/mês'], ['Prazo', `${meses} meses`], ...(lic ? [['Licenças em bônus', String(lic)]] : [])],
      corpo: `Olá, ${nome.split(' ')[0]}!\n\nA ${c.nome} entrou no Plano Fidelidade do ${of.sistema}${of.tipo === 'planos' || p.k !== 'atual' ? ` (${p.nome})` : ''}. A mensalidade passa de ${brl(p.cheio)} para ${brl(p.fiel)} até ${dataBr(fim)}, uma economia de ${brl(fid.descontoMensal * meses)} no período.${lic ? `\n\n${credito?.ok ? `As ${lic} licenças de venda em bônus já estão na loja ${credito.loja || ''}.` : `As ${lic} licenças de venda em bônus entram na loja em até 2 dias úteis.`}` : ''}\n\nO contrato assinado vai em anexo, em PDF. Guarde este e-mail.`,
      link: APP_URL() + '/', botao: 'Abrir o Nexum Pay' }), [{ nome: `Contrato-Plano-Fidelidade-${c.matricula}.pdf`, base64: b64 }]);
  } catch (e) { envio = { ok: false, motivo: e.message }; }
  await db.collection('pay_fidelidade').doc(tok).set({ email: { ...envio, em: agora() } }, { merge: true });
  await registrar('Plano Fidelidade assinado', `${c.nome} · ${p.nome} · ${brl(p.cheio)} → ${brl(p.fiel)} · ${meses} meses${lic ? ` · ${lic} licenças` : ''}`, `Cliente (${nome})`, c.matricula);
  await notificarDono('FIDELIDADE', 'Novo cliente no Plano Fidelidade', `${c.nome} (${of.sistema}) assinou o Plano Fidelidade: ${p.nome}, ${brl(p.fiel)} por mês por ${meses} meses${lic ? `, com ${lic} licenças em bônus${credito?.ok ? ' (já creditadas)' : ' (ainda não creditadas: confira em Plano Fidelidade)'}` : ''}.`, { matricula: c.matricula });
  return { ok: true, fidelidade: pubFid({ ...fid, ...(credito ? { licencasCredito: credito } : {}) }), faturasAjustadas: ajustadas, email: envio.ok ? c.email : null, emailMotivo: envio.ok ? null : envio.motivo || null };
}

// ---------------------------------------------------------------- licenças em bônus (NexumCell)
/** Pede ao servidor da NexumCell para creditar as licenças da fidelidade na loja (idempotente pelo token do contrato). */
export async function creditarLicencas(c) {
  const f = c.fidelidade; if (!f?.licencas || f.licencasCredito?.ok || c.origem !== 'NEXUMCELL' || !c.origemId) return f?.licencasCredito || null;
  let r;
  try {
    const { chamarOrigem } = await import('./integracoes.js');
    const x = await chamarOrigem('NEXUMCELL', { acao: 'licencasBrinde', id: c.origemId, q: f.licencas, ref: 'fid:' + f.tok, motivo: `Plano Fidelidade ${f.planoNome || ''}`.trim() });
    r = { ok: true, em: agora(), loja: texto(x.loja, 80), lojaId: texto(x.lojaId, 60), repetido: !!x.repetido };
  } catch (e) { r = { ok: false, pendente: true, em: agora(), erro: texto(e.message, 200), tentativas: (Number(f.licencasCredito?.tentativas) || 0) + 1 }; }
  await C.clientes().doc(c.matricula).set({ fidelidade: { ...f, licencasCredito: r } }, { merge: true });
  await db.collection('pay_fidelidade').doc(f.tok).set({ licencasCredito: r }, { merge: true }).catch(() => null);
  if (r.ok) await registrar('Licenças do Plano Fidelidade creditadas', `${c.nome} · ${f.licencas} licença(s) na loja ${r.loja || ''}`, 'Sistema', c.matricula);
  else if (r.tentativas === 1 || r.tentativas % 6 === 0) await notificarDono('FIDELIDADE', 'Licenças do Plano Fidelidade não creditadas', `${c.nome}: as ${f.licencas} licenças em bônus ainda não entraram na NexumCell (${r.erro}). O Nexum Pay tenta de novo sozinho; em Plano Fidelidade dá para tentar na hora.`, { matricula: c.matricula });
  return r;
}
/** Rotina: tenta de novo as licenças que não entraram (servidor da NexumCell fora do ar, integração ainda sem segredo...). */
export async function licencasPendentes(max = 10) {
  const l = (await C.clientes().where('origem', '==', 'NEXUMCELL').get()).docs.map((x) => ({ matricula: x.id, ...x.data() }))
    .filter((c) => c.fidelidade?.licencas > 0 && !c.fidelidade.licencasCredito?.ok && !c.fidelidade.encerradaEm).slice(0, max);
  let ok = 0; for (const c of l) if ((await creditarLicencas(c))?.ok) ok++;
  return { pendentes: l.length, creditadas: ok };
}

/** Contratação do mesmo CNPJ escolhida pelo sistema (origem) ou pela matrícula; sem nada, a do login. */
async function alvoDoGrupo(c, d) {
  const m = String(d.matricula || ''), o = String(d.origem || '').toUpperCase();
  if ((!m || m === c.matricula) && (!o || o === c.origem)) return c;
  const g = await grupoCnpj(c), x = g.find((y) => (m ? y.matricula === m : y.origem === o) && y.situacaoAcesso === 'LIBERADO');
  if (!x) throw erro(o && ORIGENS[o] ? `Esta empresa ainda não tem o ${ORIGENS[o].nome} liberado no Nexum Pay. Fale com o suporte.` : 'Contratação não encontrada neste CNPJ.', 404);
  return x;
}

// ---------------------------------------------------------------- rotas
export const ROTAS_CLIENTE_FID = {
  async fidelidade(d, req) {
    const c = await alvoDoGrupo(await exigirCliente(req), d);
    if (d.acao === 'aderir') return aderir(d, c, req);
    return { ...(await ver(c)), matricula: c.matricula, origem: c.origem };
  },
  /** Público (sem login): a tabela de preços que os sistemas mostram antes de levar o cliente ao Nexum Pay. */
  async fidelidadePrecos(d) {
    const o = String(d.origem || 'NEXUM_RH').toUpperCase();
    if (o === 'NEXUM_RH') { const r = await cfgRh(); return r.ligada && r.planos.length ? { origem: o, sistema: 'NEXUM RH', tipo: 'planos', meses: r.meses, planos: r.planos } : { origem: o, disponivel: false }; }
    if (ORIGENS_PCT.includes(o)) { const r = await cfgPct(o); return r.ligada ? { origem: o, sistema: ORIGENS[o].nome, tipo: 'percentual', meses: r.meses, descontoPct: r.descontoPct, niveis: r.niveis } : { origem: o, disponivel: false }; }
    throw erro('Sistema inválido.');
  },
};

export const ROTAS_DONO_FID = {
  async fidelidade(d, req, eu) {
    if (d.salvar && typeof d.salvar === 'object') {
      if (!['DONO', 'FINANCEIRO'].includes(eu.papel)) throw erro('Só o dono altera a fidelidade.', 403);
      const atual = (await C.config().get()).data() || {}, fid = { ...(atual.fidelidade || {}) };
      for (const o of ORIGENS_PCT) {
        const x = d.salvar[o]; if (!x || typeof x !== 'object') continue;
        const pct = r2(x.descontoPct);
        if (x.ligada === true && !(pct > 0 && pct < 100)) throw erro(`Informe o percentual de desconto do ${ORIGENS[o].nome} (entre 0 e 100).`);
        fid[o] = { ligada: x.ligada === true, descontoPct: pct > 0 && pct < 100 ? pct : 0, meses: MESES_OK(x.meses) };
        if (o === 'NEXUMCELL') {
          const ant = atual.fidelidade?.NEXUMCELL || {}, pm = x.premium && typeof x.premium === 'object' ? x.premium : ant.premium || {}, ppct = r2(pm.descontoPct ?? pct);
          if (x.ligada === true && pm.ligada !== false && !(ppct > 0 && ppct < 100)) throw erro('Informe o percentual de desconto da Fidelidade Premium (entre 0 e 100).');
          fid[o].licencas = LIC_OK(x.licencas ?? ant.licencas, NC_BASICA_LICENCAS);
          fid[o].premium = { ligada: pm.ligada !== false, descontoPct: ppct > 0 && ppct < 100 ? ppct : fid[o].descontoPct, meses: MESES_OK(pm.meses || NC_PREMIUM_PADRAO.meses), licencas: LIC_OK(pm.licencas, NC_PREMIUM_PADRAO.licencas) };
        }
      }
      await C.config().set({ fidelidade: fid }, { merge: true });
      const { limparCacheConfig } = await import('./base.js'); limparCacheConfig();
      await registrar('Plano Fidelidade alterado', JSON.stringify(fid), eu.nome);
    }
    if (d.creditar) {
      const c0 = (await C.clientes().doc(String(d.creditar)).get()).data(); if (!c0?.fidelidade?.licencas) throw erro('Este cliente não tem licenças da fidelidade.', 404);
      const r = await creditarLicencas({ matricula: String(d.creditar), ...c0 }); if (!r?.ok) throw erro('A NexumCell não respondeu: ' + (r?.erro || 'tente de novo.'), 502);
    }
    const hj = hoje(), cls = (await C.clientes().get()).docs.map((x) => ({ matricula: x.id, ...x.data() })).filter((c) => c.fidelidade);
    return { rh: await cfgRh(), NEXUMCELL: await cfgPct('NEXUMCELL'), DATACON: await cfgPct('DATACON'),
      clientes: cls.map((c) => ({ matricula: c.matricula, nome: c.nome, origem: c.origem, sistema: ORIGENS[c.origem]?.nome || '', ativa: fidAtiva(c, hj), ...pubFid(c.fidelidade), mes: fidAtiva(c, hj) ? mesAtual(c.fidelidade, hj) : null })).sort((a, b) => String(b.assinadaEm).localeCompare(String(a.assinadaEm))) };
  },
  async fidelidadeContrato(d) {
    const x = (await db.collection('pay_fidelidade').doc(String(d.tok || '')).get()).data(); if (!x) throw erro('Contrato não encontrado.', 404);
    return { html: x.html, nome: x.nome, cpf: x.cpf, empresa: x.empresa, assinadaEm: x.assinadaEm, ip: x.ip, aparelho: x.aparelho, hash: x.hash, assinatura: x.assinatura, email: x.email || null };
  },
};
