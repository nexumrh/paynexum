// Rotas do app do cliente (pay.nexumdp.com.br): entrar com a matrícula, faturas, pagar, carnê, recibo e suporte.
import { C, erro, config, agora, hoje, difDias, texto, normMatricula, ehMatricula, soD, hashSenha, igual, sha256, assinarSessao, exigirCliente, SENHA_INICIAL, registrar, notificarDono, emailOk, ORIGENS } from './base.js';
import { gerarBoleto, asaasLigado } from './asaas.js';
import { reciboPdf } from './pdf.js';
import { enviarEmail, htmlEmail } from './mensagens.js';
import { chamadoAtual, mensagemCliente, MENU } from './suporte.js';
import { ROTAS_PAGAMENTO } from './pagamentos.js';
import { reenviarAcesso } from './acessos.js';
import { notaPub, conferirNota, arquivoNota } from './notas.js';

const publico = (m, c) => ({ matricula: m, nome: c.nome, razao: c.razao, doc: c.doc, email: c.email, telefone: c.telefone, responsavel: c.responsavel, origem: c.origem, sistema: ORIGENS[c.origem]?.nome || 'NEXUM', plano: c.plano, valorMensal: c.valorMensal, diaVencimento: c.diaVencimento, situacaoAcesso: c.situacaoAcesso, senhaTrocada: !!c.senhaTrocada, liberadoEm: c.liberadoEm || null });
const faturaPub = (id, f) => ({ id, competencia: f.competencia, descricao: f.descricao, tipo: f.tipo, origem: f.origem, valor: f.valor, vencimento: f.vencimento, situacao: f.situacao, pagoData: f.pagoData || null, valorPago: f.valorPago ?? null, forma: f.forma || '', recibo: f.recibo || '',
  asaas: f.asaas && f.asaas.status !== 'DELETED' ? { status: f.asaas.status, statusNome: f.asaas.statusNome, invoiceUrl: f.asaas.invoiceUrl, bankSlipUrl: f.asaas.bankSlipUrl, linhaDigitavel: f.asaas.linhaDigitavel, codigoBarras: f.asaas.codigoBarras, pixCopiaCola: f.asaas.pixCopiaCola, pixImg: f.asaas.pixImg } : null,
  nfse: f.situacao === 'PAGA' ? notaPub(f) : null, debitoAuto: f.pixAuto?.agendado ? 'PIX' : null, cartaoAuto: f.cartaoAuto ? { tentativas: f.cartaoAuto.tentativas, erro: f.cartaoAuto.erro || '' } : null });
const MAX_FALHAS = 5;
// Entrar com a matrícula (M + 7 números) ou com o CPF/CNPJ cadastrado. Devolve a matrícula ou '' (não revela se existe).
async function acharLogin(v) {
  const m = normMatricula(v);
  if (ehMatricula(m)) return m;
  const x = soD(v);
  if (x.length !== 11 && x.length !== 14) throw erro('Digite a sua matrícula (a letra M e 7 números, ex.: M3799364) ou o seu CPF/CNPJ.');
  const ds = (await C.clientes().where('doc', '==', x).get()).docs.filter((q) => q.data().situacaoAcesso !== 'EXCLUIDO');
  if (ds.length > 1) throw erro('Este CPF/CNPJ tem mais de uma matrícula. Entre com a matrícula que chegou no seu e-mail.');
  return ds[0]?.id || '';
}

export const ROTAS_CLIENTE = {
  async entrar(d) {
    const m = await acharLogin(d.matricula), senha = String(d.senha || '');
    if (!m) throw erro('Matrícula/CPF ou senha incorretos.', 401);
    const ref = C.clientes().doc(m), c = (await ref.get()).data();
    if (!c || c.situacaoAcesso === 'EXCLUIDO') throw erro('Matrícula/CPF ou senha incorretos.', 401);
    if (c.bloqueadoAte > agora()) throw erro(`Muitas tentativas. Tente de novo em ${Math.ceil((c.bloqueadoAte - agora()) / 60e3)} minuto(s) ou use "Esqueci a senha".`, 429);
    const { hash } = await hashSenha(senha, c.senhaSal);
    if (!igual(hash, c.senhaHash)) {
      const falhas = (c.falhas || 0) + 1;
      await ref.set({ falhas: falhas >= MAX_FALHAS ? 0 : falhas, ...(falhas >= MAX_FALHAS ? { bloqueadoAte: agora() + 15 * 60e3 } : {}) }, { merge: true });
      throw erro(falhas >= MAX_FALHAS ? 'Muitas tentativas. Aguarde 15 minutos ou use "Esqueci a senha".' : `Matrícula/CPF ou senha incorretos. ${MAX_FALHAS - falhas} tentativa(s) restante(s).`, 401);
    }
    if (!c.senhaTrocada && !c.provisoriaN && senha === SENHA_INICIAL) {
      // A senha pública 123456 não vale mais: quem está liberado recebe uma senha de primeiro acesso nova no e-mail e no RH.
      if (c.situacaoAcesso !== 'LIBERADO') throw erro('O seu acesso ainda está aguardando liberação. Assim que for liberado, a senha de primeiro acesso chega no seu e-mail.', 403, 'aguardando');
      await reenviarAcesso(m, c, ['email'], 'Sistema (senha 123456 desativada)');
      throw erro('A senha 123456 não vale mais. Mandamos uma senha de primeiro acesso nova para o e-mail cadastrado.', 401, 'senhaNovaEnviada');
    }
    if (!c.senhaTrocada && c.provisoriaN && !(c.provisoriaExpira > agora())) throw erro('A sua senha de primeiro acesso venceu. Use "Esqueci a senha" para criar uma nova.', 401, 'provisoriaVencida');
    await ref.set({ falhas: 0, bloqueadoAte: 0, ultimoAcesso: agora() }, { merge: true });
    const token = await assinarSessao({ tipo: 'cliente', m, v: c.versaoSessao || 0 }, d.lembrar ? 24 * 30 : 12);
    return { token, cliente: publico(m, c), precisaTrocar: !c.senhaTrocada, liberado: c.situacaoAcesso === 'LIBERADO' };
  },

  async trocarSenha(d, req) {
    const c = await exigirCliente(req, { soLiberado: false }), nova = String(d.nova || '');
    if (!/^\S{6,32}$/.test(nova)) throw erro('A nova senha precisa ter de 6 a 32 caracteres, sem espaços.');
    if (nova === SENHA_INICIAL || nova === String(d.atual || '') || /^(\d)\1+$/.test(nova) || nova === '123456789') throw erro('Escolha uma senha diferente da de primeiro acesso e difícil de adivinhar.');
    const atual = await hashSenha(String(d.atual || ''), c.senhaSal);
    if (!igual(atual.hash, c.senhaHash)) throw erro('A senha atual não confere.');
    const s = await hashSenha(nova), v = (c.versaoSessao || 0) + 1;
    await C.clientes().doc(c.matricula).set({ senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: true, senhaTrocadaEm: agora(), versaoSessao: v }, { merge: true });
    await registrar('Senha trocada pelo cliente', c.matricula, c.nome, c.matricula);
    return { token: await assinarSessao({ tipo: 'cliente', m: c.matricula, v }), ok: true };
  },

  async esqueci(d) {
    const m = await acharLogin(d.matricula);
    if (!m) return { ok: true, oculto: true }; // não revela se existe
    const ref = C.clientes().doc(m), c = (await ref.get()).data();
    if (!c || !emailOk(c.email)) return { ok: true, oculto: true }; // não revela se existe
    if (c.codigoEm > agora() - 60e3) throw erro('Aguarde 1 minuto para pedir outro código.');
    const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
    await ref.set({ codigoHash: await sha256(m + '|' + codigo), codigoEm: agora(), codigoTentativas: 0 }, { merge: true });
    await enviarEmail(c.email, 'Código para criar uma nova senha · Nexum Pay', htmlEmail({ titulo: 'Criar uma nova senha', destaque: [['Código', codigo], ['Matrícula', m]], corpo: `Olá!\n\nUse o código acima para criar uma nova senha no Nexum Pay. Ele vale por 15 minutos.\n\nSe não foi você que pediu, ignore este e-mail.` }));
    const [u, dom] = c.email.split('@');
    return { ok: true, email: `${u.slice(0, 2)}***@${dom}` };
  },

  async redefinir(d) {
    const m = await acharLogin(d.matricula);
    if (!m) throw erro('Código vencido. Peça um novo.');
    const ref = C.clientes().doc(m), c = (await ref.get()).data(), nova = String(d.nova || '');
    if (!c?.codigoHash || c.codigoEm < agora() - 15 * 60e3) throw erro('Código vencido. Peça um novo.');
    if ((c.codigoTentativas || 0) >= 5) throw erro('Muitas tentativas. Peça um novo código.');
    if (!igual(await sha256(m + '|' + String(d.codigo || '').trim()), c.codigoHash)) { await ref.set({ codigoTentativas: (c.codigoTentativas || 0) + 1 }, { merge: true }); throw erro('Código incorreto.'); }
    if (!/^\S{6,32}$/.test(nova) || nova === SENHA_INICIAL) throw erro('A nova senha precisa ter de 6 a 32 caracteres e ser diferente da inicial.');
    const s = await hashSenha(nova), v = (c.versaoSessao || 0) + 1;
    await ref.set({ senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: true, codigoHash: '', versaoSessao: v, falhas: 0, bloqueadoAte: 0 }, { merge: true });
    return { ok: true };
  },

  async eu(d, req) {
    const c = await exigirCliente(req, { soLiberado: false }), cfg = await config();
    const ch = await chamadoAtual(c, false);
    const base = { cliente: publico(c.matricula, c), precisaTrocar: !c.senhaTrocada, liberado: c.situacaoAcesso === 'LIBERADO', suporte: { naoLidas: ch?.naoLidasCliente || 0, status: ch?.status || null },
      empresa: { nome: cfg.empresa.nome, telefone: cfg.empresa.telefone, email: cfg.empresa.email }, asaas: asaasLigado() };
    if (!base.liberado || !c.senhaTrocada) return base;
    const fs = (await C.faturas().where('matricula', '==', c.matricula).get()).docs.map((x) => faturaPub(x.id, x.data())).filter((f) => f.situacao !== 'CANCELADA').sort((a, b) => b.vencimento.localeCompare(a.vencimento));
    const ab = fs.filter((f) => f.situacao === 'ABERTA'), hj = hoje();
    return { ...base, faturas: fs, resumo: { aberto: ab.reduce((s, f) => s + f.valor, 0), atrasadas: ab.filter((f) => f.vencimento < hj).length, pagoAno: fs.filter((f) => f.situacao === 'PAGA' && String(f.pagoData).slice(0, 4) === hj.slice(0, 4)).reduce((s, f) => s + (f.valorPago || f.valor), 0),
      proxima: ab.slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] || null, diasProxima: ab.length ? difDias(ab.slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0].vencimento, hj) : null } };
  },

  async pagar(d, req) {
    const c = await exigirCliente(req), ref = C.faturas().doc(String(d.id || '')), f = (await ref.get()).data();
    if (!f || f.matricula !== c.matricula) throw erro('Fatura não encontrada.', 404);
    if (f.situacao !== 'ABERTA') return { fatura: faturaPub(ref.id, f) };
    if (!asaasLigado()) throw erro('O pagamento online está indisponível no momento. Fale com o suporte.', 503);
    const a = await gerarBoleto(ref.id, 'Cliente (app)');
    return { fatura: faturaPub(ref.id, { ...f, asaas: a }) };
  },

  async carne(d, req) {
    const c = await exigirCliente(req), cfg = await config();
    const ab = (await C.faturas().where('matricula', '==', c.matricula).get()).docs.filter((x) => x.data().situacao === 'ABERTA').sort((a, b) => a.data().vencimento.localeCompare(b.data().vencimento)).slice(0, cfg.cobranca.mesesCarne || 12);
    const out = [];
    for (const x of ab) {
      let f = x.data();
      if (asaasLigado() && (!f.asaas?.linhaDigitavel && !f.asaas?.pixCopiaCola || f.asaas?.status === 'DELETED')) { try { f = { ...f, asaas: await gerarBoleto(x.id, 'Cliente (carnê)') }; } catch { } }
      out.push(faturaPub(x.id, f));
    }
    return { parcelas: out, cliente: publico(c.matricula, c), empresa: cfg.empresa };
  },

  async recibo(d, req) {
    const c = await exigirCliente(req), id = String(d.id || ''), f = (await C.faturas().doc(id).get()).data(), cfg = await config();
    if (!f || f.matricula !== c.matricula || f.situacao !== 'PAGA') throw erro('Recibo disponível só para faturas pagas.', 404);
    return { nome: `Recibo-${f.recibo || id}.pdf`, base64: await reciboPdf({ id, f, cli: c, emp: cfg.empresa, numero: f.recibo || id }) };
  },

  async nota(d, req) {
    const c = await exigirCliente(req), id = String(d.id || ''), ref = C.faturas().doc(id); let f = (await ref.get()).data();
    if (!f || f.matricula !== c.matricula || f.situacao !== 'PAGA') throw erro('A nota fiscal fica disponível depois que a fatura é paga.', 404);
    if (!f.nfse) throw erro('Esta parcela ainda não tem nota fiscal.', 404);
    try { const nf = await conferirNota(id, f, 5 * 60e3); if (nf) f = { ...f, nfse: nf }; } catch { }
    const a = await arquivoNota(id, f);
    return { ...a, nota: notaPub(f) };
  },

  // cartão salvo, pagar no cartão, débito automático (cartão ou Pix Automático) — ver pagamentos.js
  ...Object.fromEntries(Object.keys(ROTAS_PAGAMENTO).map((k) => [k, async (d, req) => ROTAS_PAGAMENTO[k](d, req, await exigirCliente(req))])),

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
