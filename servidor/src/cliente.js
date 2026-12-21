// Rotas do app do cliente (pay.nexumdp.com.br): entrar com a matrícula, faturas, pagar, carnê, recibo e suporte.
import { C, erro, config, agora, hoje, difDias, texto, r2, normMatricula, ehMatricula, soD, hashSenha, igual, sha256, assinarSessao, exigirCliente, SENHA_INICIAL, registrar, notificarDono, emailOk, ORIGENS } from './base.js';
import { gerarBoleto, asaasLigado } from './asaas.js';
import { reciboPdf } from './pdf.js';
import { enviarEmail, htmlEmail } from './mensagens.js';
import { chamadoAtual, mensagemCliente, MENU } from './suporte.js';
import { ROTAS_PAGAMENTO } from './pagamentos.js';
import { reenviarAcesso } from './acessos.js';
import { notaPub, conferirNota, arquivoNota } from './notas.js';
import { notaServicoPdf, dadosDaFatura } from './nota-doc.js';
import { situacaoOuro } from './cliente-ouro.js';
import { db } from './base.js';

const publico = (m, c) => ({ matricula: m, nome: c.nome, razao: c.razao, doc: c.doc, email: c.email, telefone: c.telefone, responsavel: c.responsavel, origem: c.origem, sistema: ORIGENS[c.origem]?.nome || 'NEXUM', plano: c.plano, valorMensal: c.valorMensal, diaVencimento: c.diaVencimento, situacaoAcesso: c.situacaoAcesso, senhaTrocada: !!c.senhaTrocada, liberadoEm: c.liberadoEm || null });
const faturaPub = (id, f) => ({ id, descontoOuro: f.descontoOuro ? { nivel: f.descontoOuro.nivel, pct: f.descontoOuro.pct, desconto: f.descontoOuro.desconto, valorCheio: f.descontoOuro.valorCheio } : null, competencia: f.competencia, descricao: f.descricao, tipo: f.tipo, origem: f.origem, valor: f.valor, vencimento: f.vencimento, situacao: f.situacao, pagoData: f.pagoData || null, valorPago: f.valorPago ?? null, forma: f.forma || '', recibo: f.recibo || '',
  asaas: f.asaas && f.asaas.status !== 'DELETED' ? { status: f.asaas.status, statusNome: f.asaas.statusNome, invoiceUrl: f.asaas.invoiceUrl, bankSlipUrl: f.asaas.bankSlipUrl, linhaDigitavel: f.asaas.linhaDigitavel, codigoBarras: f.asaas.codigoBarras, pixCopiaCola: f.asaas.pixCopiaCola, pixImg: f.asaas.pixImg } : null,
  nfse: f.situacao === 'PAGA' ? notaPub(f) : null, debitoAuto: f.pixAuto?.agendado ? 'PIX' : null, cartaoAuto: f.cartaoAuto ? { tentativas: f.cartaoAuto.tentativas, erro: f.cartaoAuto.erro || '' } : null });
const MAX_FALHAS = 5;
const docOk = (x) => x.length === 11 || x.length === 14;
// Entrar com o CNPJ (ou CPF) da empresa, ou com a matrícula (M + 7 números). Devolve as matrículas candidatas (não revela se existe).
async function acharLogin(v) {
  const m = normMatricula(v);
  if (ehMatricula(m)) return [m];
  const x = soD(v);
  if (!docOk(x)) throw erro('Digite o CNPJ da empresa (só os números ou com pontos) ou a matrícula (a letra M e 7 números).');
  return (await C.clientes().where('doc', '==', x).get()).docs.filter((q) => q.data().situacaoAcesso !== 'EXCLUIDO').map((q) => q.id);
}
/** Todas as contratações do mesmo CNPJ/CPF (NEXUM RH, NexumCell, DATACON...), a do login primeiro. */
export async function grupoCnpj(c) {
  const x = soD(c.doc);
  if (!docOk(x)) return [c];
  const l = (await C.clientes().where('doc', '==', x).get()).docs.filter((q) => q.id !== c.matricula && q.data().situacaoAcesso !== 'EXCLUIDO').map((q) => ({ matricula: q.id, ...q.data() }));
  return [c, ...l.sort((a, b) => String(a.origem).localeCompare(String(b.origem)) || a.matricula.localeCompare(b.matricula))];
}
/** A contratação dona da fatura, se for do mesmo CNPJ e estiver liberada (o próprio login sempre vale). */
async function donoDaFatura(c, matricula) {
  if (matricula === c.matricula) return c;
  const g = await grupoCnpj(c), x = g.find((y) => y.matricula === matricula);
  return x && x.situacaoAcesso === 'LIBERADO' ? x : null;
}
const prefere = (a, b) => (b.situacaoAcesso === 'LIBERADO') - (a.situacaoAcesso === 'LIBERADO') || (!!b.senhaTrocada - !!a.senhaTrocada) || (emailOk(b.email) - emailOk(a.email)) || (b.liberadoEm || 0) - (a.liberadoEm || 0);
const empresaPub = (c, aberto = 0, atrasadas = 0) => ({ matricula: c.matricula, nome: c.nome, origem: c.origem, sistema: ORIGENS[c.origem]?.nome || 'NEXUM', plano: c.plano || '', situacaoAcesso: c.situacaoAcesso, liberado: c.situacaoAcesso === 'LIBERADO', aberto, atrasadas });

/** Entre as contratações candidatas, a que recebe o código de "Esqueci a senha" (liberada e com e-mail primeiro). */
async function escolherConta(ms, filtro) {
  const l = [];
  for (const m of ms.slice(0, 12)) { const c = (await C.clientes().doc(m).get()).data(); if (c && c.situacaoAcesso !== 'EXCLUIDO' && filtro({ matricula: m, ...c })) l.push({ matricula: m, ...c }); }
  return l.sort(prefere)[0] || null;
}
/** Senha nova criada pelo cliente: vale para as outras contratações liberadas do mesmo CNPJ (entrar só com o CNPJ). */
async function senhaNoGrupo(c, s) {
  const out = [];
  for (const x of (await grupoCnpj(c)).slice(1)) {
    if (x.situacaoAcesso !== 'LIBERADO') continue;
    await C.clientes().doc(x.matricula).set({ senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: true, senhaTrocadaEm: agora(), versaoSessao: (x.versaoSessao || 0) + 1, codigoHash: '', falhas: 0, bloqueadoAte: 0 }, { merge: true });
    out.push(x.matricula);
  }
  return out;
}

export const ROTAS_CLIENTE = {
  async entrar(d) {
    const ms = await acharLogin(d.matricula), senha = String(d.senha || '');
    const cands = [];
    for (const m of ms.slice(0, 12)) { const c = (await C.clientes().doc(m).get()).data(); if (c && c.situacaoAcesso !== 'EXCLUIDO') cands.push({ matricula: m, ...c }); }
    if (!cands.length) throw erro('CNPJ/matrícula ou senha incorretos.', 401);
    const preso = cands.find((c) => c.bloqueadoAte > agora());
    if (preso) throw erro(`Muitas tentativas. Tente de novo em ${Math.ceil((preso.bloqueadoAte - agora()) / 60e3)} minuto(s) ou use "Esqueci a senha".`, 429);
    const certos = [];
    for (const c of cands) { const { hash } = await hashSenha(senha, c.senhaSal); if (igual(hash, c.senhaHash)) certos.push(c); }
    if (!certos.length) {
      const falhas = Math.max(...cands.map((c) => c.falhas || 0)) + 1;
      for (const c of cands) await C.clientes().doc(c.matricula).set({ falhas: falhas >= MAX_FALHAS ? 0 : falhas, ...(falhas >= MAX_FALHAS ? { bloqueadoAte: agora() + 15 * 60e3 } : {}) }, { merge: true });
      throw erro(falhas >= MAX_FALHAS ? 'Muitas tentativas. Aguarde 15 minutos ou use "Esqueci a senha".' : `CNPJ/matrícula ou senha incorretos. ${MAX_FALHAS - falhas} tentativa(s) restante(s).`, 401);
    }
    // a senha confere com uma (ou mais) contratações do CNPJ: entra pela melhor (liberada e com senha criada)
    const c = certos.sort(prefere)[0], m = c.matricula, ref = C.clientes().doc(m);
    if (!c.senhaTrocada && !c.provisoriaN && senha === SENHA_INICIAL) {
      // A senha pública 123456 não vale mais: quem está liberado recebe uma senha de primeiro acesso nova no e-mail e no RH.
      if (c.situacaoAcesso === 'CANCELADO') throw erro('O contrato desta empresa foi encerrado e o acesso ao Nexum Pay foi cancelado. O termo e o boleto foram enviados por e-mail.', 403, 'cancelado');
      if (c.situacaoAcesso !== 'LIBERADO') throw erro('O seu acesso ainda está aguardando liberação. Assim que for liberado, a senha de primeiro acesso chega no seu e-mail.', 403, 'aguardando');
      await reenviarAcesso(m, c, ['email'], 'Sistema (senha 123456 desativada)');
      throw erro('A senha 123456 não vale mais. Mandamos uma senha de primeiro acesso nova para o e-mail cadastrado.', 401, 'senhaNovaEnviada');
    }
    if (!c.senhaTrocada && c.provisoriaN && !(c.provisoriaExpira > agora())) throw erro('A sua senha de primeiro acesso venceu. Use "Esqueci a senha" para criar uma nova.', 401, 'provisoriaVencida');
    for (const x of cands) if (x.falhas || x.bloqueadoAte) await C.clientes().doc(x.matricula).set({ falhas: 0, bloqueadoAte: 0 }, { merge: true });
    await ref.set({ ultimoAcesso: agora(), ultimoLogin: ehMatricula(normMatricula(d.matricula)) ? 'matricula' : 'cnpj' }, { merge: true });
    const token = await assinarSessao({ tipo: 'cliente', m, v: c.versaoSessao || 0 }, d.lembrar ? 24 * 30 : 12);
    const { matricula: _, ...sem } = c;
    return { token, cliente: publico(m, sem), precisaTrocar: !c.senhaTrocada, liberado: c.situacaoAcesso === 'LIBERADO', empresas: cands.length };
  },

  async trocarSenha(d, req) {
    const c = await exigirCliente(req, { soLiberado: false }), nova = String(d.nova || '');
    if (!/^\S{6,32}$/.test(nova)) throw erro('A nova senha precisa ter de 6 a 32 caracteres, sem espaços.');
    if (nova === SENHA_INICIAL || nova === String(d.atual || '') || /^(\d)\1+$/.test(nova) || nova === '123456789') throw erro('Escolha uma senha diferente da de primeiro acesso e difícil de adivinhar.');
    const atual = await hashSenha(String(d.atual || ''), c.senhaSal);
    if (!igual(atual.hash, c.senhaHash)) throw erro('A senha atual não confere.');
    const s = await hashSenha(nova), v = (c.versaoSessao || 0) + 1;
    await C.clientes().doc(c.matricula).set({ senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: true, senhaTrocadaEm: agora(), versaoSessao: v }, { merge: true });
    const outras = await senhaNoGrupo(c, s);
    await registrar('Senha trocada pelo cliente', c.matricula + (outras.length ? ` · vale também para ${outras.join(', ')} (mesmo CNPJ)` : ''), c.nome, c.matricula);
    return { token: await assinarSessao({ tipo: 'cliente', m: c.matricula, v }), ok: true };
  },

  async esqueci(d) {
    const c = await escolherConta(await acharLogin(d.matricula), (x) => emailOk(x.email));
    if (!c) return { ok: true, oculto: true }; // não revela se existe
    const m = c.matricula, ref = C.clientes().doc(m);
    if (c.codigoEm > agora() - 60e3) throw erro('Aguarde 1 minuto para pedir outro código.');
    const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
    await ref.set({ codigoHash: await sha256(m + '|' + codigo), codigoEm: agora(), codigoTentativas: 0 }, { merge: true });
    await enviarEmail(c.email, 'Código para criar uma nova senha · Nexum Pay', htmlEmail({ titulo: 'Criar uma nova senha', destaque: [['Código', codigo], ['Empresa', c.nome]], corpo: `Olá!\n\nUse o código acima para criar uma nova senha no Nexum Pay. Ele vale por 15 minutos. A senha nova vale para todas as contratações da empresa (mesmo CNPJ).\n\nSe não foi você que pediu, ignore este e-mail.` }));
    const [u, dom] = c.email.split('@');
    return { ok: true, email: `${u.slice(0, 2)}***@${dom}` };
  },

  async redefinir(d) {
    const ms = await acharLogin(d.matricula), nova = String(d.nova || '');
    const c = await escolherConta(ms, (x) => x.codigoHash && x.codigoEm >= agora() - 15 * 60e3);
    if (!c) throw erro('Código vencido. Peça um novo.');
    const m = c.matricula, ref = C.clientes().doc(m);
    if ((c.codigoTentativas || 0) >= 5) throw erro('Muitas tentativas. Peça um novo código.');
    if (!igual(await sha256(m + '|' + String(d.codigo || '').trim()), c.codigoHash)) { await ref.set({ codigoTentativas: (c.codigoTentativas || 0) + 1 }, { merge: true }); throw erro('Código incorreto.'); }
    if (!/^\S{6,32}$/.test(nova) || nova === SENHA_INICIAL) throw erro('A nova senha precisa ter de 6 a 32 caracteres e ser diferente da inicial.');
    const s = await hashSenha(nova), v = (c.versaoSessao || 0) + 1;
    await ref.set({ senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: true, codigoHash: '', versaoSessao: v, falhas: 0, bloqueadoAte: 0 }, { merge: true });
    await senhaNoGrupo(c, s);
    return { ok: true };
  },

  async eu(d, req) {
    const c = await exigirCliente(req, { soLiberado: false }), cfg = await config();
    const ch = await chamadoAtual(c, false);
    const base = { cliente: publico(c.matricula, c), precisaTrocar: !c.senhaTrocada, liberado: c.situacaoAcesso === 'LIBERADO', suporte: { naoLidas: ch?.naoLidasCliente || 0, status: ch?.status || null },
      empresa: { nome: cfg.empresa.nome, telefone: cfg.empresa.telefone, email: cfg.empresa.email }, asaas: asaasLigado() };
    const grupo = await grupoCnpj(c);
    if (!base.liberado || !c.senhaTrocada) return { ...base, empresas: grupo.map((x) => empresaPub(x)) };
    const hj = hoje(), fs = [], empresas = [];
    for (const x of grupo) {
      if (x.situacaoAcesso !== 'LIBERADO') { empresas.push(empresaPub(x)); continue; }
      const l = (await C.faturas().where('matricula', '==', x.matricula).get()).docs.map((q) => ({ ...faturaPub(q.id, q.data()), matricula: x.matricula, sistema: ORIGENS[x.origem]?.nome || 'NEXUM', empresaNome: x.nome })).filter((f) => f.situacao !== 'CANCELADA');
      const ab = l.filter((f) => f.situacao === 'ABERTA');
      empresas.push(empresaPub(x, r2(ab.reduce((t, f) => t + f.valor, 0)), ab.filter((f) => f.vencimento < hj).length));
      fs.push(...l);
    }
    fs.sort((a, b) => b.vencimento.localeCompare(a.vencimento));
    const ab = fs.filter((f) => f.situacao === 'ABERTA'), prox = ab.slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] || null;
    return { ...base, empresas, faturas: fs, resumo: { aberto: r2(ab.reduce((t, f) => t + f.valor, 0)), atrasadas: ab.filter((f) => f.vencimento < hj).length, pagoAno: r2(fs.filter((f) => f.situacao === 'PAGA' && String(f.pagoData).slice(0, 4) === hj.slice(0, 4)).reduce((t, f) => t + (f.valorPago || f.valor), 0)),
      proxima: prox, diasProxima: prox ? difDias(prox.vencimento, hj) : null } };
  },

  async pagar(d, req) {
    const c = await exigirCliente(req), ref = C.faturas().doc(String(d.id || '')), f = (await ref.get()).data();
    if (!f || !(await donoDaFatura(c, f.matricula))) throw erro('Fatura não encontrada.', 404);
    if (f.situacao !== 'ABERTA') return { fatura: faturaPub(ref.id, f) };
    if (!asaasLigado()) throw erro('O pagamento online está indisponível no momento. Fale com o suporte.', 503);
    const a = await gerarBoleto(ref.id, 'Cliente (app)');
    return { fatura: faturaPub(ref.id, { ...f, asaas: a }) };
  },

  async carne(d, req) {
    const c = await exigirCliente(req), cfg = await config();
    // carnê de uma contratação do CNPJ (d.matricula) ou da que entrou
    const alvo = d.matricula ? await donoDaFatura(c, String(d.matricula)) : c;
    if (!alvo) throw erro('Contratação não encontrada.', 404);
    const ab = (await C.faturas().where('matricula', '==', alvo.matricula).get()).docs.filter((x) => x.data().situacao === 'ABERTA').sort((a, b) => a.data().vencimento.localeCompare(b.data().vencimento)).slice(0, cfg.cobranca.mesesCarne || 12);
    const out = [];
    for (const x of ab) {
      let f = x.data();
      if (asaasLigado() && (!f.asaas?.linhaDigitavel && !f.asaas?.pixCopiaCola || f.asaas?.status === 'DELETED')) { try { f = { ...f, asaas: await gerarBoleto(x.id, 'Cliente (carnê)') }; } catch { } }
      out.push(faturaPub(x.id, f));
    }
    const { matricula: _, ...sem } = alvo;
    return { parcelas: out, cliente: publico(alvo.matricula, sem), empresa: cfg.empresa };
  },

  async recibo(d, req) {
    const c = await exigirCliente(req), id = String(d.id || ''), f = (await C.faturas().doc(id).get()).data(), cfg = await config();
    const dono = f && f.situacao === 'PAGA' ? await donoDaFatura(c, f.matricula) : null;
    if (!dono) throw erro('Recibo disponível só para faturas pagas.', 404);
    return { nome: `Recibo-${f.recibo || id}.pdf`, base64: await reciboPdf({ id, f, cli: dono, emp: cfg.empresa, numero: f.recibo || id }) };
  },

  async nota(d, req) {
    const c = await exigirCliente(req), id = String(d.id || ''), ref = C.faturas().doc(id); let f = (await ref.get()).data();
    if (!f || f.situacao !== 'PAGA' || !(await donoDaFatura(c, f.matricula))) throw erro('A nota fiscal fica disponível depois que a fatura é paga.', 404);
    if (!f.nfse) throw erro('Esta parcela ainda não tem nota fiscal.', 404);
    try { const nf = await conferirNota(id, f, 5 * 60e3); if (nf) f = { ...f, nfse: nf }; } catch { }
    const a = await arquivoNota(id, f);
    return { ...a, nota: notaPub(f) };
  },

  /** Cliente Ouro: nível, sequência em dia e quanto falta (só aparece com o programa ligado). */
  async clienteOuro(d, req) {
    const c = await exigirCliente(req), cfg = await config();
    if (!cfg.clienteOuro?.ligado) return { ligado: false };
    const g = (await grupoCnpj(c)).filter((x) => x.matricula === c.matricula || x.situacaoAcesso === 'LIBERADO'), empresas = [];
    for (const x of g) { const s = await situacaoOuro(x, cfg); empresas.push({ matricula: x.matricula, sistema: ORIGENS[x.origem]?.nome || 'NEXUM', ...s }); }
    return { ligado: true, empresas };
  },

  /** Nota de serviço no modelo de formulário (logo do sistema): com o número da NFS-e oficial, se já houver; sem número, demonstrativo sem valor fiscal. */
  async notaServico(d, req) {
    const c = await exigirCliente(req), id = String(d.id || ''), f = (await C.faturas().doc(id).get()).data();
    const dono = f && f.situacao === 'PAGA' ? await donoDaFatura(c, f.matricula) : null;
    if (!dono) throw erro('A nota de serviço fica disponível depois que a fatura é paga.', 404);
    const dd = dadosDaFatura({ id, f, cli: { ...dono, matricula: f.matricula }, cfg: await config() });
    return { nome: `${dd.numero ? 'Nota-fiscal-' + dd.numero : 'Demonstrativo-' + dd.controle}.pdf`.replace(/[^\w.-]/g, ''), base64: await notaServicoPdf(dd), oficial: !!dd.numero };
  },

  /** Notas fiscais registradas pela NEXUM no Painel do Dono do NEXUM RH (coleção notasFiscais), das empresas NEXUM RH do mesmo CNPJ. */
  async notasPainel(d, req) {
    const c = await exigirCliente(req), g = (await grupoCnpj(c)).filter((x) => x.origem === 'NEXUM_RH' && x.origemId && (x.matricula === c.matricula || x.situacaoAcesso === 'LIBERADO'));
    const itens = [];
    for (const x of g) {
      const s = await db.collection('notasFiscais').where('tid', '==', x.origemId).get();
      for (const q of s.docs) { const n = q.data() || {}; if (!n.numero) continue;
        itens.push({ id: q.id, matricula: x.matricula, empresaNome: x.nome, sistema: 'NEXUM RH', numero: String(n.numero), codigo: n.codigo || '', valor: Number(n.valor) || 0, competencia: n.competencia || '', emitidaEm: n.emitidaEm || n.registradaEm || '', temPdf: !!n.pdf, temLink: /^https:\/\//.test(n.link || '') }); }
    }
    itens.sort((a, b) => String(b.emitidaEm).localeCompare(String(a.emitidaEm)));
    return { itens };
  },

  /** Abre uma nota do Painel do Dono: o PDF anexado, o link da prefeitura ou, sem eles, a representação no modelo de formulário. */
  async notaPainel(d, req) {
    const c = await exigirCliente(req), id = String(d.id || ''), s = await db.collection('notasFiscais').doc(id).get(), n = s.exists ? s.data() : null;
    const g = (await grupoCnpj(c)).filter((x) => x.origem === 'NEXUM_RH' && (x.matricula === c.matricula || x.situacaoAcesso === 'LIBERADO'));
    const dono = n && n.numero ? g.find((x) => x.origemId && x.origemId === n.tid) : null;
    if (!dono) throw erro('Nota fiscal não encontrada.', 404);
    const nome = `Nota-fiscal-${String(n.numero).replace(/[^\w-]/g, '')}.pdf`;
    if (d.modelo !== true) {
      if (/^data:application\/pdf;base64,/.test(n.pdf || '')) return { nome, base64: n.pdf.split(',')[1] };
      if (/^https:\/\//.test(n.link || '')) return { url: n.link };
    }
    const cfg = await config(), nf = (await db.collection('plataforma').doc('nfse').get()).data() || {};
    return { nome, base64: await notaServicoPdf({ origem: 'NEXUM_RH', numero: String(n.numero), codigo: n.codigo || '', emitidaEm: n.emitidaEm || null, competencia: n.competencia || '',
      descricao: `Licença de uso do software NEXUM RH${n.competencia ? ', referente ao período de ' + n.competencia : ''}.`, valor: Number(n.valor) || 0, controle: n.pagamentoId || id, link: /^https:\/\//.test(n.link || '') ? n.link : '',
      tomador: { nome: dono.razao || dono.nome || n.empresa, doc: dono.doc, inscricao: 'Matrícula ' + dono.matricula }, emitente: { ...cfg.empresa, razao: nf.razao || cfg.empresa.razao, cnpj: nf.cnpj || cfg.empresa.cnpj, im: nf.im || '' },
      codigoServico: String(nf.servico || '').split(' ')[0], aliquota: Number(nf.aliquota) || 0 }) };
  },

  // cartão salvo, pagar no cartão, débito automático (cartão ou Pix Automático) — ver pagamentos.js
  // pagar no cartão uma fatura de outra contratação do mesmo CNPJ: usa o cadastro (e o cartão salvo) daquela contratação
  ...Object.fromEntries(Object.keys(ROTAS_PAGAMENTO).map((k) => [k, async (d, req) => {
    const c = await exigirCliente(req);
    if (k === 'pagarCartao' && d.id) { const f = (await C.faturas().doc(String(d.id)).get()).data(); if (f && f.matricula !== c.matricula) { const x = await donoDaFatura(c, f.matricula); if (!x) throw erro('Fatura não encontrada.', 404); return ROTAS_PAGAMENTO[k](d, req, x); } }
    if (d.matricula && d.matricula !== c.matricula && ['pagamentos', 'cartaoSalvar', 'cartaoRemover', 'debitoAutomatico', 'pixAutoAtivar'].includes(k)) { const x = await donoDaFatura(c, String(d.matricula)); if (!x) throw erro('Contratação não encontrada.', 404); return ROTAS_PAGAMENTO[k](d, req, x); }
    return ROTAS_PAGAMENTO[k](d, req, c);
  }])),

  async suporte(d, req) {
    const c = await exigirCliente(req, { soLiberado: false });
    if (d.acao === 'enviar') return { chamado: await mensagemCliente(c, { texto: d.texto, opcao: d.opcao }), menu: MENU };
    if (d.acao === 'avaliar') { const ch = await chamadoAtual(c, false) || (await C.chamados().where('matricula', '==', c.matricula).get()).docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => b.criadoEm - a.criadoEm)[0]; if (ch) await C.chamados().doc(ch.id).set({ nota: Math.min(5, Math.max(1, Number(d.nota) || 5)) }, { merge: true }); return { ok: true }; }
    if (d.acao === 'historico') {
      const l = (await C.chamados().where('matricula', '==', c.matricula).get()).docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => b.criadoEm - a.criadoEm).slice(0, 20);
      return { itens: l.map((x) => ({ id: x.id, protocolo: x.protocolo, status: x.status, criadoEm: x.criadoEm, encerradoEm: x.encerradoEm || null, nota: x.nota || null, ultimaMsg: texto(x.ultimaMsg || '', 80), mensagens: (x.msgs || []).length })) };
    }
    if (d.acao === 'ver') {
      const x = (await C.chamados().doc(String(d.id || '')).get()).data();
      if (!x || x.matricula !== c.matricula) throw erro('Atendimento não encontrado.', 404);
      return { chamado: { protocolo: x.protocolo, status: x.status, criadoEm: x.criadoEm, msgs: (x.msgs || []).map((m) => ({ de: m.de, t: m.t, em: m.em, por: m.por })) } };
    }
    if (d.acao === 'novo') { const ch = await chamadoAtual(c, false); if (ch) await C.chamados().doc(ch.id).set({ status: 'ENCERRADO', encerradoEm: agora(), encerradoPor: 'Cliente' }, { merge: true }); }
    let ch = await chamadoAtual(c, false);
    if (!ch) {
      const ult = (await C.chamados().where('matricula', '==', c.matricula).get()).docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => b.criadoEm - a.criadoEm)[0];
      ch = ult && d.acao !== 'novo' && ult.encerradoEm > agora() - 24 * 3600e3 ? ult : await chamadoAtual(c, true);
    }
    if (ch.naoLidasCliente) await C.chamados().doc(ch.id).set({ naoLidasCliente: 0 }, { merge: true });
    return { chamado: ch, menu: MENU };
  },
};
export { notificarDono, texto };
