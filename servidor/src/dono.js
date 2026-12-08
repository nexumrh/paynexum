// Rotas do Portal do Dono do Nexum Pay.
import { db, C, env, erro, config, limparCacheConfig, CONFIG_PADRAO, agora, hoje, addDias, difDias, competencia, addMeses, vencimentoDe, r2, brl, texto, soD, emailOk, novaMatricula, hashSenha, SENHA_INICIAL, normMatricula, ehMatricula, registrar, exigirDono, ORIGENS, APP_URL, nomeComp } from './base.js';
import { asaasLigado, asaasSandbox, saldoAsaas, gerarBoleto, cancelarBoleto, asaas } from './asaas.js';
import { criarFatura, gerarMes, gerarCarne, baixar, lembrar, regua, conferirAsaas } from './faturas.js';
import { enviarEmail, htmlEmail, enviarWhatsapp, preencher, statusWhatsapp, emailLigado, registrarDisparo } from './mensagens.js';
import { respostaDono } from './suporte.js';
import { sincronizar, testarOrigem, mudarModo, chamarOrigem } from './integracoes.js';

const todos = async (col) => (await col.get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const semSegredo = ({ senhaHash, senhaSal, codigoHash, cartao, pixAuto, ...c }) => ({ ...c,
  cartao: cartao?.token ? { bandeira: cartao.bandeira, ultimos4: cartao.ultimos4, validade: cartao.validade, titular: cartao.titular } : null,   // o token do cartão nunca sai do servidor
  pixAuto: pixAuto ? { status: pixAuto.status, ativadoEm: pixAuto.ativadoEm || null, criadoEm: pixAuto.criadoEm } : null });

/** Situação de cobrança de cada cliente (em dia, atrasado, vence em breve) a partir das faturas. */
function situacaoCliente(c, fs, hj) {
  const ab = fs.filter((f) => f.situacao === 'ABERTA'), atras = ab.filter((f) => f.vencimento < hj);
  const prox = ab.filter((f) => f.vencimento >= hj).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  const diasAtraso = atras.length ? Math.max(...atras.map((f) => difDias(hj, f.vencimento))) : 0;
  const cob = atras.length ? 'ATRASADO' : prox && difDias(prox.vencimento, hj) <= 5 ? 'PROXIMO' : 'EM_DIA';
  return { cobranca: cob, diasAtraso, emAtraso: r2(atras.reduce((s, f) => s + f.valor, 0)), emAberto: r2(ab.reduce((s, f) => s + f.valor, 0)), proximoVenc: prox?.vencimento || null, proximoValor: prox?.valor || null, ultimoPagamento: fs.filter((f) => f.situacao === 'PAGA').map((f) => f.pagoData).sort().pop() || null };
}

async function enviarAcesso(c, m, canais = ['email']) {
  const cfg = await config(), v = { nome: (c.responsavel || c.nome || '').split(' ')[0], matricula: m, link: APP_URL() }, out = {};
  if (canais.includes('email')) out.email = await enviarEmail(c.email, 'Seu acesso ao Nexum Pay foi liberado', htmlEmail({ titulo: 'Acesso liberado', destaque: [['Matrícula', m], ['Senha inicial', SENHA_INICIAL]],
    corpo: `Olá, ${v.nome}!\n\nO acesso da ${c.nome} ao Nexum Pay foi liberado. No Nexum Pay você acompanha e paga as mensalidades do ${ORIGENS[c.origem]?.nome || 'seu sistema NEXUM'} com PIX, boleto ou cartão, imprime o carnê e baixa os recibos.\n\nEntre com a matrícula e a senha inicial acima. No primeiro acesso, o app pede para você criar a sua senha.`, link: APP_URL(), botao: 'Entrar no Nexum Pay' }));
  if (canais.includes('whatsapp') && c.telefone) out.whatsapp = await enviarWhatsapp(c.telefone, preencher(cfg.textos.acesso, v), { nome: c.responsavel || c.nome, empresa: c.nome }).catch((e) => ({ ok: false, motivo: e.message }));
  for (const [canal, r] of Object.entries(out)) await registrarDisparo({ matricula: m, tipo: 'acesso', canal, ok: !!r?.ok, motivo: r?.motivo || r?.canal || '' });
  return out;
}

export const ROTAS_DONO = {
  async eu(d, req, eu) { const cfg = await config(); return { ...eu, empresa: cfg.empresa.nome }; },

  async painel(d) {
    const hj = hoje(), comp = /^\d{4}-\d{2}$/.test(d.mes || '') ? d.mes : competencia(hj);
    const [cls, fs, notif, chs, est] = await Promise.all([todos(C.clientes()), todos(C.faturas()), C.notif().where('lida', '==', false).get(), C.chamados().where('status', 'in', ['FILA', 'ATENDIMENTO']).get(), C.estado().get()]);
    const validas = fs.filter((f) => f.situacao !== 'CANCELADA');
    const porMat = new Map(); for (const f of validas) porMat.set(f.matricula, [...(porMat.get(f.matricula) || []), f]);
    const origens = Object.keys(ORIGENS).map((o) => {
      const cs = cls.filter((c) => (c.origem || 'AVULSO') === o && c.situacaoAcesso !== 'EXCLUIDO'), sit = cs.map((c) => situacaoCliente(c, porMat.get(c.id) || [], hj));
      const doMes = validas.filter((f) => f.origem === o && f.vencimento.slice(0, 7) === comp);
      return { origem: o, nome: ORIGENS[o].nome, cor: ORIGENS[o].cor, clientes: cs.length, emDia: sit.filter((s) => s.cobranca === 'EM_DIA').length, atrasados: sit.filter((s) => s.cobranca === 'ATRASADO').length, proximos: sit.filter((s) => s.cobranca === 'PROXIMO').length,
        pendentes: cs.filter((c) => c.situacaoAcesso === 'PENDENTE').length, esperado: r2(doMes.reduce((s, f) => s + f.valor, 0)), recebido: r2(doMes.filter((f) => f.situacao === 'PAGA').reduce((s, f) => s + (f.valorPago || f.valor), 0)), emAtraso: r2(sit.reduce((s, x) => s + x.emAtraso, 0)) };
    });
    const serie = Array.from({ length: 6 }, (_, i) => addMeses(comp, i - 5)).map((m) => { const x = validas.filter((f) => f.vencimento.slice(0, 7) === m); return { mes: m, esperado: r2(x.reduce((s, f) => s + f.valor, 0)), recebido: r2(x.filter((f) => f.situacao === 'PAGA').reduce((s, f) => s + (f.valorPago || f.valor), 0)) }; });
    const recebidoNoMes = r2(validas.filter((f) => f.situacao === 'PAGA' && String(f.pagoData).slice(0, 7) === comp).reduce((s, f) => s + (f.valorPago || f.valor), 0));
    const nome = new Map(cls.map((c) => [c.id, c.nome]));
    return {
      mes: comp, origens, serie, recebidoNoMes,
      total: { esperado: r2(origens.reduce((s, o) => s + o.esperado, 0)), recebido: r2(origens.reduce((s, o) => s + o.recebido, 0)), emAtraso: r2(origens.reduce((s, o) => s + o.emAtraso, 0)), clientes: origens.reduce((s, o) => s + o.clientes, 0), atrasados: origens.reduce((s, o) => s + o.atrasados, 0), proximos: origens.reduce((s, o) => s + o.proximos, 0), emDia: origens.reduce((s, o) => s + o.emDia, 0), pendentes: origens.reduce((s, o) => s + o.pendentes, 0) },
      ultimosPagamentos: validas.filter((f) => f.situacao === 'PAGA').sort((a, b) => (b.pagoEm || 0) - (a.pagoEm || 0)).slice(0, 8).map((f) => ({ id: f.id, matricula: f.matricula, nome: nome.get(f.matricula) || f.clienteNome, origem: f.origem, valor: f.valorPago || f.valor, forma: f.forma, em: f.pagoEm, comp: f.competencia })),
      proximosVenc: validas.filter((f) => f.situacao === 'ABERTA' && f.vencimento >= hj && difDias(f.vencimento, hj) <= 7).sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 10).map((f) => ({ id: f.id, matricula: f.matricula, nome: nome.get(f.matricula) || f.clienteNome, origem: f.origem, valor: f.valor, vencimento: f.vencimento })),
      notificacoes: notif.size, suporteFila: chs.size, sincronizadoEm: est.data()?.sincronizadoEm || null, reguaEm: est.data()?.reguaEm || null,
    };
  },

  async clientes() {
    const hj = hoje(), [cls, fs] = await Promise.all([todos(C.clientes()), todos(C.faturas())]);
    const porMat = new Map(); for (const f of fs) if (f.situacao !== 'CANCELADA') porMat.set(f.matricula, [...(porMat.get(f.matricula) || []), f]);
    return { itens: cls.filter((c) => c.situacaoAcesso !== 'EXCLUIDO').map((c) => ({ ...semSegredo(c), matricula: c.id, ...situacaoCliente(c, porMat.get(c.id) || [], hj) })).sort((a, b) => String(a.nome).localeCompare(String(b.nome))) };
  },

  async cliente(d) {
    const m = normMatricula(d.matricula), c = (await C.clientes().doc(m).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
    const [fs, disp, chs] = await Promise.all([C.faturas().where('matricula', '==', m).get(), C.disparos().where('matricula', '==', m).get(), C.chamados().where('matricula', '==', m).get()]);
    const faturas = fs.docs.map((x) => ({ id: x.id, ...x.data(), asaas: x.data().asaas ? { ...x.data().asaas, pixImg: undefined } : null })).sort((a, b) => b.vencimento.localeCompare(a.vencimento));
    return { cliente: { ...semSegredo(c), matricula: m, senhaInicial: !c.senhaTrocada }, ...situacaoCliente(c, faturas.filter((f) => f.situacao !== 'CANCELADA'), hoje()), faturas,
      disparos: disp.docs.map((x) => x.data()).sort((a, b) => b.em - a.em).slice(0, 40), chamados: chs.docs.map((x) => ({ id: x.id, protocolo: x.data().protocolo, status: x.data().status, criadoEm: x.data().criadoEm, ultimaMsg: x.data().ultimaMsg })).sort((a, b) => b.criadoEm - a.criadoEm) };
  },

  async salvarCliente(d, req, eu) {
    const novo = !d.matricula, m = novo ? await novaMatricula() : normMatricula(d.matricula), ref = C.clientes().doc(m), atual = (await ref.get()).data();
    if (!novo && !atual) throw erro('Cliente não encontrado.', 404);
    const upd = {};
    for (const k of ['nome', 'razao', 'responsavel', 'plano']) if (d[k] !== undefined) upd[k] = texto(d[k], 160);
    if (d.email !== undefined) { if (d.email && !emailOk(d.email)) throw erro('E-mail inválido.'); upd.email = texto(d.email, 120).toLowerCase(); }
    if (d.telefone !== undefined) upd.telefone = soD(d.telefone);
    if (d.doc !== undefined) { const x = soD(d.doc); if (x && x.length !== 11 && x.length !== 14) throw erro('CPF/CNPJ inválido.'); upd.doc = x; }
    if (d.valorMensal !== undefined) { upd.valorMensal = r2(d.valorMensal); upd.valorManual = true; }
    if (d.diaVencimento !== undefined) { upd.diaVencimento = Math.min(28, Math.max(1, Number(d.diaVencimento) || 10)); upd.diaManual = true; }
    for (const k of ['cobrar', 'lembretes']) if (d[k] !== undefined) upd[k] = !!d[k];
    if (d.inicioCobranca !== undefined) upd.inicioCobranca = /^\d{4}-\d{2}$/.test(d.inicioCobranca) ? d.inicioCobranca : '';
    if (novo) {
      if (!upd.nome) throw erro('Informe o nome da empresa.');
      const s = await hashSenha(SENHA_INICIAL);
      Object.assign(upd, { matricula: m, origem: ORIGENS[d.origem] ? d.origem : 'AVULSO', origemId: '', senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: false, situacaoAcesso: d.liberar ? 'LIBERADO' : 'PENDENTE', cobrar: d.cobrar !== false, criadoEm: agora(), criadoPor: eu.nome, versaoSessao: 0, ativoOrigem: true, ...(d.liberar ? { liberadoEm: agora(), liberadoPor: eu.nome } : {}) });
    }
    await ref.set(upd, { merge: true });
    await registrar(novo ? 'Cliente cadastrado' : 'Cliente alterado', `${m} · ${upd.nome || atual?.nome || ''}`, eu.nome, m);
    if (novo && d.liberar) await enviarAcesso({ ...upd }, m, ['email', 'whatsapp']);
    return { matricula: m };
  },

  async acesso(d, req, eu) {
    if (String(eu.papel).startsWith('CRM_') && !['liberar', 'reenviar', 'resetar'].includes(d.acao)) throw erro('Só o dono pode fazer isso.', 403);
    const lista = (Array.isArray(d.matriculas) ? d.matriculas : [d.matricula]).map(normMatricula).filter(ehMatricula).slice(0, 200), out = [];
    for (const m of lista) {
      const ref = C.clientes().doc(m), c = (await ref.get()).data(); if (!c) continue;
      if (d.acao === 'liberar') { await ref.set({ situacaoAcesso: 'LIBERADO', liberadoEm: agora(), liberadoPor: eu.nome }, { merge: true }); out.push({ m, envio: d.enviar === false ? null : await enviarAcesso(c, m, d.canais || ['email', 'whatsapp']) }); }
      else if (d.acao === 'bloquear') { await ref.set({ situacaoAcesso: 'BLOQUEADO', bloqueadoEm: agora(), bloqueadoPor: eu.nome, motivoBloqueio: texto(d.motivo, 200), versaoSessao: (c.versaoSessao || 0) + 1 }, { merge: true }); out.push({ m }); }
      else if (d.acao === 'resetar') { const s = await hashSenha(SENHA_INICIAL); await ref.set({ senhaHash: s.hash, senhaSal: s.sal, senhaTrocada: false, versaoSessao: (c.versaoSessao || 0) + 1, falhas: 0, bloqueadoAte: 0 }, { merge: true }); out.push({ m, envio: d.enviar === false ? null : await enviarAcesso(c, m, d.canais || ['email']) }); }
      else if (d.acao === 'reenviar') out.push({ m, envio: await enviarAcesso(c, m, d.canais || ['email', 'whatsapp']) });
      else if (d.acao === 'excluir') { await ref.set({ situacaoAcesso: 'EXCLUIDO', cobrar: false, excluidoEm: agora(), excluidoPor: eu.nome, versaoSessao: (c.versaoSessao || 0) + 1 }, { merge: true }); out.push({ m }); }
      else throw erro('Ação inválida.');
      await registrar({ liberar: 'Acesso liberado', bloquear: 'Acesso bloqueado', resetar: 'Senha voltou para 123456', reenviar: 'Acesso reenviado', excluir: 'Cliente excluído' }[d.acao], `${m} · ${c.nome}`, eu.nome, m);
    }
    return { ok: true, itens: out };
  },

  async faturas(d) {
    let fs = await todos(C.faturas());
    if (d.situacao) fs = fs.filter((f) => f.situacao === d.situacao);
    if (/^\d{4}-\d{2}$/.test(d.mes || '')) fs = fs.filter((f) => f.vencimento.slice(0, 7) === d.mes);
    if (d.origem) fs = fs.filter((f) => f.origem === d.origem);
    return { itens: fs.map((f) => ({ ...f, asaas: f.asaas ? { ...f.asaas, pixImg: undefined } : null })).sort((a, b) => b.vencimento.localeCompare(a.vencimento)).slice(0, 1500) };
  },

  async criarFatura(d, req, eu) {
    const m = normMatricula(d.matricula);
    return criarFatura({ matricula: m, competencia: /^\d{4}-\d{2}$/.test(d.competencia || '') ? d.competencia : '', valor: d.valor, vencimento: d.vencimento, descricao: d.descricao, tipo: d.competencia ? 'MENSALIDADE' : 'AVULSA', por: eu.nome, boleto: d.boleto !== false });
  },
  async gerarMes(d, req, eu) { return gerarMes(/^\d{4}-\d{2}$/.test(d.competencia || '') ? d.competencia : competencia(), eu.nome); },
  async gerarCarne(d, req, eu) { const r = await gerarCarne(normMatricula(d.matricula), d.meses, eu.nome); return { geradas: r.filter((x) => !x.ja).length, total: r.length }; },

  async faturaAcao(d, req, eu) {
    const id = String(d.id || ''), ref = C.faturas().doc(id), f = (await ref.get()).data(); if (!f) throw erro('Fatura não encontrada.', 404);
    switch (d.acao) {
      case 'boleto': return { asaas: await gerarBoleto(id, eu.nome) };
      case 'cancelarBoleto': await cancelarBoleto(id, eu.nome); return { ok: true };
      case 'excluir': {
        if (f.situacao === 'PAGA') throw erro('Fatura paga não pode ser excluída.');
        if (f.asaas?.id && f.asaas.status !== 'DELETED') await cancelarBoleto(id, eu.nome);
        await ref.set({ situacao: 'CANCELADA', canceladaEm: agora(), canceladaPor: eu.nome, motivo: texto(d.motivo, 200) }, { merge: true });
        await registrar('Fatura excluída', `${f.matricula} · ${id}`, eu.nome, id); return { ok: true };
      }
      case 'baixa': if (f.asaas?.id && !['DELETED', 'RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(f.asaas.status)) await cancelarBoleto(id, eu.nome).catch(() => null); // não deixa o boleto aberto para pagar duas vezes
        return baixar(id, { valorPago: d.valor ?? f.valor, forma: texto(d.forma, 40) || 'Manual', data: d.data, por: eu.nome });
      case 'lembrar': return lembrar(id, { canais: d.canais, por: eu.nome });
      case 'editar': {
        if (f.situacao !== 'ABERTA') throw erro('Só dá para editar faturas em aberto.');
        const upd = {}; if (d.valor !== undefined) upd.valor = r2(d.valor); if (/^\d{4}-\d{2}-\d{2}$/.test(d.vencimento || '')) upd.vencimento = d.vencimento; if (d.descricao) upd.descricao = texto(d.descricao, 160);
        if (f.asaas?.id && f.asaas.status !== 'DELETED' && (upd.valor !== undefined || upd.vencimento)) { await cancelarBoleto(id, eu.nome); upd.asaas = null; }
        await ref.set(upd, { merge: true }); if (upd.asaas === null && asaasLigado()) await gerarBoleto(id, eu.nome).catch(() => null);
        await registrar('Fatura alterada', `${f.matricula} · ${id}`, eu.nome, id); return { ok: true };
      }
      default: throw erro('Ação inválida.');
    }
  },

  async esperados(d) {
    const comp = /^\d{4}-\d{2}$/.test(d.mes || '') ? d.mes : competencia(), [cls, fs] = await Promise.all([todos(C.clientes()), todos(C.faturas())]);
    const nome = new Map(cls.map((c) => [c.id, c])), doMes = fs.filter((f) => f.situacao !== 'CANCELADA' && f.vencimento.slice(0, 7) === comp);
    const itens = doMes.map((f) => ({ id: f.id, matricula: f.matricula, nome: nome.get(f.matricula)?.nome || f.clienteNome, origem: f.origem, descricao: f.descricao, vencimento: f.vencimento, esperado: f.valor, recebido: f.situacao === 'PAGA' ? f.valorPago || f.valor : 0, situacao: f.situacao, pagoData: f.pagoData || null, forma: f.forma || '', atrasada: f.situacao === 'ABERTA' && f.vencimento < hoje() })).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    return { mes: comp, itens };
  },

  async notificacoes(d) {
    if (d.lerTodas) { const s = await C.notif().where('lida', '==', false).get(); const b = db.batch(); s.docs.forEach((x) => b.update(x.ref, { lida: true })); if (s.size) await b.commit(); }
    const s = await C.notif().orderBy('em', 'desc').limit(80).get();
    return { itens: s.docs.map((x) => ({ id: x.id, ...x.data() })) };
  },

  async chamados() {
    const s = await todos(C.chamados());
    return { itens: s.map(({ msgs, ...c }) => ({ ...c, qtd: (msgs || []).length })).sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0)).slice(0, 300) };
  },
  async chamado(d) { const ref = C.chamados().doc(String(d.id || '')), c = (await ref.get()).data(); if (!c) throw erro('Atendimento não encontrado.', 404); if (c.naoLidasDono) await ref.set({ naoLidasDono: 0 }, { merge: true }); const cli = (await C.clientes().doc(c.matricula).get()).data() || {}; return { chamado: { id: ref.id, ...c }, cliente: { ...semSegredo(cli), matricula: c.matricula } }; },
  async responder(d, req, eu) { return respostaDono(String(d.id || ''), d.texto, eu, !!d.encerrar); },

  async config(d, req, eu) {
    if (d.salvar) {
      const atual = (await C.config().get()).data() || {}, x = d.salvar, novo = { ...atual };
      for (const k of ['empresa', 'cobranca', 'regua', 'textos', 'nfse', 'suporte', 'ia', 'origens']) if (x[k] && typeof x[k] === 'object') novo[k] = { ...(atual[k] || {}), ...x[k] };
      // origens e manutenção: junta campo a campo de cada sistema (salvar o endereço não pode apagar o "cobrar")
      for (const k of ['origens', 'manutencao']) if (x[k] && typeof x[k] === 'object') novo[k] = Object.fromEntries([...new Set([...Object.keys(atual[k] || {}), ...Object.keys(x[k])])].map((o) => [o, { ...((atual[k] || {})[o] || {}), ...(x[k][o] || {}) }]));
      if (Array.isArray(x.equipe)) novo.equipe = x.equipe.filter((e) => emailOk(e.email)).slice(0, 30).map((e) => ({ email: String(e.email).toLowerCase(), nome: texto(e.nome, 60), papel: ['EQUIPE', 'FINANCEIRO', 'SUPORTE'].includes(e.papel) ? e.papel : 'EQUIPE', ativo: e.ativo !== false }));
      if (novo.regua) { for (const k of ['antes', 'depois']) if (novo.regua[k]) novo.regua[k] = [...new Set((Array.isArray(novo.regua[k]) ? novo.regua[k] : String(novo.regua[k]).split(',')).map(Number).filter((n) => n >= 0 && n <= 90))].sort((a, b) => a - b); }
      await C.config().set(novo); limparCacheConfig(); await registrar('Configurações alteradas', Object.keys(x).join(', '), eu.nome);
    }
    return { config: await config(true), padrao: CONFIG_PADRAO };
  },

  async disparos() { const s = await C.disparos().orderBy('em', 'desc').limit(250).get(); const cls = new Map((await todos(C.clientes())).map((c) => [c.id, c.nome])); return { itens: s.docs.map((x) => ({ ...x.data(), nome: cls.get(x.data().matricula) || '' })) }; },
  async log() { const s = await C.log().orderBy('em', 'desc').limit(200).get(); return { itens: s.docs.map((x) => x.data()) }; },
  async rodarRegua(d, req, eu) { const r = await regua(); await C.estado().set({ reguaEm: agora(), regua: r }, { merge: true }); await registrar('Cobrança automática rodada à mão', JSON.stringify(r), eu.nome); return r; },
  async conferir() { return conferirAsaas(200); },
  async sincronizar(d, req, eu) { return sincronizar(Array.isArray(d.origens) && d.origens.length ? d.origens : undefined, eu.nome); },

  async integracoes() {
    const cfg = await config(), out = { asaas: { ligado: asaasLigado(), sandbox: asaasSandbox(), webhook: !!env('ASAAS_WEBHOOK_TOKEN') }, email: { ligado: emailLigado(), remetente: env('BREVO_REMETENTE') }, ia: { ligada: !!env('GROQ_API_KEY') }, integracao: { segredo: env('NEXUM_PAY_SEGREDO').length >= 32 }, origens: {} };
    if (out.asaas.ligado) { try { const s = await saldoAsaas(); out.asaas.saldo = s.balance; } catch (e) { out.asaas.erro = e.message; } }
    try { out.whatsapp = await statusWhatsapp(); } catch (e) { out.whatsapp = { erro: e.message }; }
    for (const o of ['NEXUMCELL', 'NEXUM_RH', 'DATACON']) { try { out.origens[o] = await testarOrigem(o); } catch (e) { out.origens[o] = { ok: false, erro: e.message }; } out.origens[o].cobrar = !!cfg.origens[o]?.cobrar; }
    const est = (await C.estado().get()).data() || {};
    return { ...out, sincronizacao: est.sincronizacao || null, sincronizadoEm: est.sincronizadoEm || null, reguaEm: est.reguaEm || null, regua: est.regua || null };
  },
  async modoOrigem(d, req, eu) {
    const o = d.origem; if (!['NEXUMCELL', 'NEXUM_RH', 'DATACON'].includes(o)) throw erro('Sistema inválido.');
    const r = await mudarModo(o, !!d.cobrar);
    const atual = (await C.config().get()).data() || {};
    await C.config().set({ ...atual, origens: { ...(atual.origens || {}), [o]: { ...(atual.origens?.[o] || {}), cobrar: !!d.cobrar } } }); limparCacheConfig();
    await registrar(d.cobrar ? 'Cobrança passou para o Nexum Pay' : 'Cobrança devolvida ao sistema', ORIGENS[o].nome, eu.nome);
    return { ok: true, ...r };
  },
  /** Liga/desliga a manutenção de um sistema: Nexum Pay (app dos clientes), NEXUM RH (sistema e Portal do Colaborador) e DATACON (portais e caixa). */
  async manutencao(d, req, eu) {
    const cfg = await config();
    if (d.sistema) {
      const sis = d.sistema; if (!['NEXUM_PAY', 'NEXUM_RH', 'DATACON'].includes(sis)) throw erro('Sistema inválido.');
      const m = { ativo: !!d.ativo, mensagem: texto(d.mensagem, 400), previsao: texto(d.previsao, 40), em: agora(), por: eu.nome };
      if (sis === 'NEXUM_RH') await db.collection('plataforma').doc('publico').set({ manutencao: m }, { merge: true });
      if (sis === 'DATACON') await chamarOrigem('DATACON', { acao: 'manutencao', ...m });
      const atual = (await C.config().get()).data() || {};
      await C.config().set({ ...atual, manutencao: { ...(atual.manutencao || {}), [sis]: m } }); limparCacheConfig();
      await registrar(m.ativo ? 'Manutenção ligada' : 'Manutenção desligada', `${{ NEXUM_PAY: 'Nexum Pay', NEXUM_RH: 'NEXUM RH', DATACON: 'DATACON' }[sis]}${m.mensagem ? ' · ' + m.mensagem : ''}`, eu.nome);
      return { ok: true, manutencao: (await config(true)).manutencao };
    }
    return { manutencao: cfg.manutencao };
  },
  async testarMensagem(d, req, eu) {
    const out = {};
    if (d.email) out.email = await enviarEmail(d.email, 'Teste do Nexum Pay', htmlEmail({ titulo: 'Teste de e-mail', corpo: `Olá!\n\nEste é um teste do envio de e-mails do Nexum Pay, feito por ${eu.nome}. Se chegou, está tudo certo.` }));
    if (d.telefone) out.whatsapp = await enviarWhatsapp(d.telefone, `Teste do Nexum Pay: as mensagens automáticas de cobrança estão funcionando. (${eu.nome})`).catch((e) => ({ ok: false, motivo: e.message }));
    return out;
  },
};
export { exigirDono, nomeComp, brl, vencimentoDe, addDias };
