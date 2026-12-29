// Suporte do Nexum Pay (mesmo modelo da NexumCell): assistente com menu e IA responde primeiro;
// o atendente entra só quando a assistente não entende ou depois de 3 pedidos (20/12/2026), e o dono responde pelo portal.
import { notaPub } from './notas.js';
import { iaResponder } from './ia.js';
import { fraseChamar, acoesPara, detectarPedido, abrirPedido } from './suporte-extras-27dez.js';
import { C, env, erro, config, agora, hoje, difDias, texto, primeiro, brl, dataBr, nomeComp, proximoNumero, notificarDono, ORIGENS, APP_URL } from './base.js';

export const MENU = [
  { id: 'pagar', rotulo: 'Pagar uma fatura (PIX ou boleto)' },
  { id: 'abertas', rotulo: 'Minhas faturas em aberto' },
  { id: 'carne', rotulo: 'Carnê para imprimir' },
  { id: 'recibo', rotulo: 'Recibo de pagamento' },
  { id: 'nota', rotulo: 'Nota fiscal' },
  { id: 'acesso', rotulo: 'Liberação do meu acesso' },
  { id: 'senha', rotulo: 'Trocar ou recuperar a senha' },
];
const ROTULO_HUMANO = 'Falar com um atendente';
const PEDIDOS_ATENDENTE = 3;
const TAG_ATENDENTE = /^\s*\[ATENDENTE\]\s*/i;
const MAX_MSGS = 300;
const nova = (de, t, extra = {}) => ({ id: crypto.randomUUID().slice(0, 8), de, t: texto(t, 2000), em: agora(), ...extra });

async function faturasDe(m) { return (await C.faturas().where('matricula', '==', m).get()).docs.map((d) => ({ id: d.id, ...d.data() })); }

/** Resposta da assistente a uma opção do menu (sem IA). */
async function respostaMenu(op, cli) {
  const fs = cli.situacaoAcesso === 'LIBERADO' ? await faturasDe(cli.matricula) : [], ab = fs.filter((f) => f.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  switch (op) {
    case 'pagar': case 'abertas':
      if (cli.situacaoAcesso !== 'LIBERADO') return 'Assim que o seu acesso for liberado, as suas faturas aparecem aqui. Escolha "Liberação do meu acesso" para pedir.';
      if (!ab.length) return 'Você não tem nenhuma fatura em aberto. Tudo em dia.';
      return `Você tem ${ab.length} fatura(s) em aberto:\n${ab.slice(0, 6).map((f) => `• ${f.competencia ? nomeComp(f.competencia) : f.descricao} — ${brl(f.valor)} — vence ${dataBr(f.vencimento)}${difDias(f.vencimento, hoje()) < 0 ? ' (em atraso)' : ''}`).join('\n')}\n\nPara pagar, toque na fatura em "Faturas" e escolha PIX (cai na hora), boleto ou cartão.`;
    case 'nota': {
      if (cli.situacaoAcesso !== 'LIBERADO') return 'As notas fiscais aparecem aqui depois da liberação do acesso.';
      const pg = fs.filter((f) => f.situacao === 'PAGA').sort((a, b) => String(b.pagoData).localeCompare(String(a.pagoData))).slice(0, 4);
      if (!pg.length) return 'Você ainda não tem parcelas pagas. A nota fiscal aparece em Faturas → Pagas assim que a parcela é paga e a nota é emitida.';
      const st = (f) => { const n = notaPub(f); return !n ? 'sem nota ainda' : n.situacao === 'AUTORIZADA' ? `nota ${n.numero ? 'nº ' + n.numero : 'emitida'}` : 'nota em emissão'; };
      return `Suas últimas parcelas pagas:\n${pg.map((f) => `- ${f.competencia ? nomeComp(f.competencia) : f.descricao}: ${st(f)}`).join('\n')}\n\nPara ver ou baixar, abra Faturas → Pagas e toque na parcela. Quando a nota é emitida, avisamos também por e-mail.`;
    }
    case 'carne': return cli.situacaoAcesso !== 'LIBERADO' ? 'O carnê fica disponível depois da liberação do acesso.' : 'Abra "Carnê" no menu: cada parcela vem com o código de barras do boleto e o QR Code do PIX. Toque em "Imprimir carnê" para imprimir ou salvar em PDF.';
    case 'recibo': return 'Os recibos ficam em Faturas → Pagas → "Baixar recibo". O recibo em PDF também é enviado para o seu e-mail assim que o pagamento é confirmado.';
    case 'acesso': return cli.situacaoAcesso === 'LIBERADO' ? 'O seu acesso já está liberado.' : cli.situacaoAcesso === 'BLOQUEADO' ? 'O seu acesso está bloqueado. Vou chamar um atendente para verificar com você.' : 'Recebi o seu pedido de liberação. A equipe NEXUM confere o cadastro e libera o acesso; você recebe a confirmação por e-mail. Se quiser, escreva aqui o CNPJ e o nome do responsável para agilizar.';
    case 'senha': return 'Para trocar a senha: Perfil → "Trocar senha". Esqueceu? Na tela de entrada toque em "Esqueci a senha": mandamos um código para o e-mail cadastrado. Se o e-mail mudou, escreva aqui que um atendente volta a sua senha para a inicial.';
    default: return null;
  }
}

/** IA (Groq, com reservas Gemini e Cloudflare) com o contexto do cliente. Sem chave ou com erro: devolve null (o chat oferece o menu e o atendente). */
async function respostaIA(cli, historico, pergunta) {
  const cfg = await config();
  if (!cfg.suporte.ia) return null;
  const fs = cli.situacaoAcesso === 'LIBERADO' ? await faturasDe(cli.matricula) : [];
  const ctx = [`Cliente: ${cli.nome} · matrícula ${cli.matricula} · sistema ${ORIGENS[cli.origem]?.nome || 'NEXUM'} · acesso ${cli.situacaoAcesso}`,
    `Mensalidade: ${brl(cli.valorMensal)} · vence todo dia ${cli.diaVencimento}`,
    ...fs.slice(-12).map((f) => `Fatura ${f.competencia || f.descricao}: ${brl(f.valor)} vence ${dataBr(f.vencimento)} · ${f.situacao}${f.situacao === 'PAGA' ? ' em ' + dataBr(f.pagoData) : ''}`)].join('\n');
  const sistema = `Você é a BIA, assistente virtual do NEXUM PAY, o app onde as empresas clientes da NEXUM (NexumCell, NEXUM RH e DATACON) pagam as mensalidades. Responda em português do Brasil, curto (até 4 frases), educado e objetivo. Seu nome é BIA: quando se apresentar ou perguntarem quem você é, diga que é a BIA, assistente do NEXUM PAY. Use só os dados abaixo; nunca invente valores, datas ou prazos. Pagamento: PIX (compensa na hora), boleto (até 2 dias úteis) ou cartão, tudo pelo app em Faturas. Carnê em "Carnê". Recibo em Faturas → Pagas e por e-mail. Liberação de acesso e desbloqueio são feitos pela equipe NEXUM. Não existe botão para falar com atendente: quem chama a equipe é você. Quando não entender a pergunta, não souber responder com segurança ou o problema só puder ser resolvido por uma pessoa da equipe, comece a resposta exatamente com [ATENDENTE] e escreva uma frase curta dizendo que vai chamar a equipe NEXUM. Fora disso, nunca escreva [ATENDENTE].\n\n${ctx}`;
  const msgs = [{ role: 'system', content: sistema }, ...historico.slice(-8).map((m) => ({ role: m.de === 'cliente' ? 'user' : 'assistant', content: m.t })), { role: 'user', content: pergunta }];
  const r = await iaResponder(msgs, { modelo: cfg.ia.modelo, max: 400, temp: 0.3 });
  return r ? r.texto : null;
}
function respostaLocal(p) {
  const t = p.toLowerCase();
  if (/pix|boleto|pagar|segunda via|2.? via|c[oó]digo de barras/.test(t)) return 'pagar';
  if (/carn[eê]/.test(t)) return 'carne';
  if (/nota fiscal|nfs|nf-e|\bnf\b/.test(t)) return 'nota';
  if (/recibo|nota|comprovante/.test(t)) return 'recibo';
  if (/libera|acesso|bloque|entrar|login/.test(t)) return 'acesso';
  if (/senha/.test(t)) return 'senha';
  if (/atraso|aberto|devendo|d[ée]bito|fatura/.test(t)) return 'abertas';
  if (/atendente|humano|pessoa|falar com/.test(t)) return 'humano';
  return null;
}

/** Chamado aberto do cliente (ou cria um novo, com a saudação e o menu). */
export async function chamadoAtual(cli, criar = true) {
  const s = (await C.chamados().where('matricula', '==', cli.matricula).get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.status !== 'ENCERRADO').sort((a, b) => b.criadoEm - a.criadoEm)[0];
  if (s || !criar) return s || null;
  const cfg = await config(), protocolo = await proximoNumero('protocolo', '');
  const ch = { matricula: cli.matricula, nome: cli.nome, origem: cli.origem || 'AVULSO', acesso: cli.situacaoAcesso, protocolo, status: 'BOT', criadoEm: agora(), atualizadoEm: agora(), naoLidasDono: 0, naoLidasCliente: 0,
    msgs: [nova('bot', cfg.suporte.saudacao.replace('Sou a assistente do Nexum Pay', 'Sou a BIA, assistente do NEXUM PAY').replace('{nome}', primeiro(cli.responsavel || cli.nome) || 'tudo bem')), nova('bot', `Protocolo do atendimento: ${protocolo}`, { menu: true })] };
  const ref = C.chamados().doc(); await ref.set(ch);
  return { id: ref.id, ...ch };
}

/** Mensagem do cliente (texto livre ou opção do menu). */
export async function mensagemCliente(cli, { texto: t, opcao, anexo }) {
  const ch = await chamadoAtual(cli), ref = C.chamados().doc(ch.id), cfg = await config();
  const rotulo = opcao ? (opcao === 'humano' ? ROTULO_HUMANO : MENU.find((m) => m.id === opcao)?.rotulo) : null;
  const pergunta = texto(rotulo || t || (anexo ? (anexo.tipo === 'application/pdf' ? 'Enviei um arquivo PDF.' : 'Enviei uma foto.') : ''), 2000); if (!pergunta) throw erro('Escreva a sua mensagem.');
  const msgs = [...ch.msgs, nova('cliente', pergunta, anexo ? { anexo } : {})]; let status = ch.status, filaEm = null;
  if (status === 'BOT' && cfg.suporte.robo) {
    const op = opcao || respostaLocal(pergunta);
    const chamar = async (antes) => {
      status = 'FILA'; filaEm = agora();
      if (antes) msgs.push(nova('bot', antes));
      msgs.push(nova('bot', fraseChamar(cfg, ch.protocolo, cfg.suporte.prazoHoras), { fila: true }));
      await notificarDono('SUPORTE', `Atendimento: ${cli.nome}`, pergunta, { chamado: ch.id, matricula: cli.matricula });
    };
    const ped = !opcao && !anexo ? detectarPedido(pergunta) : null;
    if (anexo) {
      // a assistente não lê fotos: a equipe confere (comprovante, boleto, print do erro)
      const pc = detectarPedido(pergunta)?.tipo === 'comprovante' || ch.msgs.slice(-3).some((m) => m.de === 'bot' && /comprovante/i.test(m.t)) ? await abrirPedido(cli, 'comprovante', pergunta, ch.id) : null;
      await chamar(pc ? `Recebi o arquivo e abri o pedido de conferência para a equipe NEXUM${pc.numero ? ' (nº ' + pc.numero + ')' : ''}.` : 'Recebi o arquivo. Como eu não consigo ler fotos, passei para a equipe NEXUM conferir.');
    } else if (ped && ped.tipo === 'comprovante') {
      msgs.push(nova('bot', 'Para a equipe conferir o pagamento, mande a foto ou o print do comprovante tocando no clipe, ao lado da caixa de mensagem. A equipe confere e dá a baixa na fatura.'));
    } else if (ped && cli.situacaoAcesso === 'LIBERADO') {
      const p = await abrirPedido(cli, ped.tipo, pergunta, ch.id);
      if (p) msgs.push(nova('bot', `Abri o seu pedido de ${ped.nome}${p.numero ? ' (nº ' + p.numero + ')' : ''} para a equipe NEXUM. Você acompanha a resposta em Pedidos e por aqui.`));
      else await chamar(`O pedido de ${ped.nome} é feito pela equipe NEXUM. Vou passar para ela.`);
    } else if (op === 'acesso' && cli.situacaoAcesso === 'BLOQUEADO') await chamar();
    else if (op === 'humano') {
      // pedido de atendente: só na 3ª vez no mesmo atendimento
      const n = msgs.filter((m) => m.de === 'cliente' && (m.t === ROTULO_HUMANO || respostaLocal(m.t) === 'humano')).length;
      if (n >= PEDIDOS_ATENDENTE) await chamar();
      else msgs.push(nova('bot', n === 1
        ? 'Eu consigo resolver quase tudo por aqui, na hora: faturas, PIX, boleto, carnê, recibo, nota fiscal e senha. Me conte o que você precisa ou escolha uma opção abaixo.'
        : 'Ainda quero tentar te ajudar. Escreva a sua dúvida com um pouco mais de detalhe. Se mesmo assim preferir falar com uma pessoa, escreva "atendente" mais uma vez.', { menu: true }));
    } else {
      let r = op && opcao ? await respostaMenu(op, cli) : null;
      if (!r) r = await respostaIA(cli, ch.msgs, pergunta);
      if (!r && op) r = await respostaMenu(op, cli);
      if (op === 'acesso' && cli.situacaoAcesso === 'PENDENTE') await notificarDono('ACESSO', `Pedido de liberação: ${cli.nome}`, `Matrícula ${cli.matricula} pediu a liberação do acesso pelo suporte.`, { chamado: ch.id, matricula: cli.matricula });
      // a assistente não entendeu: chama a equipe
      if (!r) await chamar('Não entendi bem a sua pergunta, então vou chamar uma pessoa da equipe NEXUM.');
      else if (TAG_ATENDENTE.test(r)) await chamar(r.replace(TAG_ATENDENTE, '').trim() || null);
      else {
        const ac = ['pagar', 'abertas', 'recibo', 'nota', 'carne'].includes(op) && cli.situacaoAcesso === 'LIBERADO' ? acoesPara(op, await faturasDe(cli.matricula)) : [];
        msgs.push(nova('bot', r, { menu: !!opcao, ...(ac.length ? { acoes: ac } : {}) }));
      }
    }
  } else if (status !== 'BOT') {
    if (status === 'ENCERRADO') status = 'FILA';
    await notificarDono('SUPORTE', `Nova mensagem: ${cli.nome}`, pergunta, { chamado: ch.id, matricula: cli.matricula });
  } else { status = 'FILA'; msgs.push(nova('bot', 'Sua mensagem foi enviada para a equipe NEXUM. Responderemos por aqui.')); }
  await ref.set({ msgs: msgs.slice(-MAX_MSGS), status, ...(filaEm || (status === 'FILA' && ch.status !== 'FILA') ? { filaEm: filaEm || agora() } : {}), atualizadoEm: agora(), naoLidasDono: status === 'BOT' ? 0 : (ch.naoLidasDono || 0) + 1, ultimaMsg: pergunta.slice(0, 140), ultimaDe: 'cliente', acesso: cli.situacaoAcesso }, { merge: true });
  return { id: ch.id, ...ch, msgs: msgs.slice(-MAX_MSGS), status, ...(filaEm ? { filaEm } : {}) };
}

/** Resposta do dono/equipe. */
export async function respostaDono(id, t, quem, encerrar = false) {
  const ref = C.chamados().doc(id), ch = (await ref.get()).data(); if (!ch) throw erro('Atendimento não encontrado.', 404);
  const cfg = await config(), msgs = [...(ch.msgs || [])];
  if (texto(t)) msgs.push(nova('equipe', t, { por: primeiro(quem.nome) }));
  if (encerrar) msgs.push(nova('bot', cfg.suporte.encerrar, { avaliar: true }));
  await ref.set({ msgs: msgs.slice(-MAX_MSGS), status: encerrar ? 'ENCERRADO' : 'ATENDIMENTO', atendente: quem.nome, lidoEquipeEm: agora(), atualizadoEm: agora(), naoLidasDono: 0, naoLidasCliente: (ch.naoLidasCliente || 0) + 1, ultimaMsg: texto(t || 'Atendimento encerrado', 140), ultimaDe: 'equipe', ...(encerrar ? { encerradoEm: agora(), encerradoPor: quem.nome } : {}) }, { merge: true });
  return { ok: true };
}
export { APP_URL };
