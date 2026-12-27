// Solution e Portal do Dono do NEXUM PAY (27/12/2026, marca SOL-27-dez)
//  1. Ligações de cobrança do dia (Portal da Equipe e Portal do Dono): vence hoje e não pagou, de 1 a 3 dias de atraso
//     e cartão recusado duas vezes. Cada uma com o texto pronto para o WhatsApp (quem envia é a pessoa da equipe)
//     e o botão "Já falei", que grava quem ligou e quando (coleção pay_ligacoes).
//  2. Quem costuma atrasar: clientes com atraso em pelo menos N das últimas faturas vencidas (ou marcados à mão) recebem
//     um lembrete extra X dias antes do vencimento, pela mesma régua de e-mail e WhatsApp (tipo lembrete_extra).
//  3. Catálogo de serviços extras com preço fixo (implantação, treinamento extra, recrutamento terceirizado por candidato
//     e por contratado). Cobrar cria uma fatura avulsa (com boleto e PIX do Asaas, como as outras); paga, ela tem o
//     recibo em PDF e o demonstrativo de serviço (a nota fiscal oficial continua sendo anexada à mão ou pelo Asaas,
//     que segue desligado).
//  4. Histórico das ações do Solution: baixas manuais, descontos, acordos, mudanças de plano, troca de vencimento e de
//     dados e ligações, com quem fez e quando (coleção pay_acoes + registros antigos do pay_log e do logEquipe).
// Ligado no index.js por ligarSolution(ROTAS_DONO, ROTAS_EQUIPE_CRM) e na rotina diária por lembreteExtraAtrasadores().
import { db, C, erro, config, limparCacheConfig, agora, hoje, addDias, difDias, r2, brl, dataBr, nomeComp, texto, primeiro, soD, telWa, normMatricula, registrar, ORIGENS, APP_URL } from './base.js';
import { criarFatura, lembrar } from './faturas.js';
import { preencher } from './mensagens.js';
import { notaPub } from './notas.js';

export const SOL_VERSAO = 'SOL-27-dez';
const LIG = () => db.collection('pay_ligacoes');
const ACOES = () => db.collection('pay_acoes');
const todos = async (col) => (await col.get()).docs.map((d) => ({ id: d.id, ...d.data() }));

// ---------------------------------------------------------------- configuração (pay_config/geral.solution)
export const SOL_PADRAO = {
  ligacoes: {
    textos: {
      hoje: 'Olá, {nome}! Aqui é {atendente}, da NEXUM. A mensalidade do {sistema} de {competencia} ({valor}) vence hoje. Se ainda não pagou, dá para pagar agora pelo Nexum Pay com PIX, boleto ou cartão: {link} Se já pagou, pode desconsiderar esta mensagem.',
      atraso: 'Olá, {nome}! Aqui é {atendente}, da NEXUM. Não encontramos o pagamento da mensalidade do {sistema} que venceu em {vencimento} ({valor}). Consegue pagar hoje pelo Nexum Pay? {link} Se já pagou, me manda o comprovante por aqui que eu confiro.',
      cartao: 'Olá, {nome}! Aqui é {atendente}, da NEXUM. O cartão cadastrado no Nexum Pay foi recusado duas vezes na mensalidade do {sistema} de {competencia} ({valor}). Você pode trocar o cartão no app ou pagar com PIX ou boleto: {link}',
    },
  },
  atrasadores: { ligado: true, minAtrasos: 2, ultimas: 6, toleranciaDias: 0, diasAntes: 3, email: true, whatsapp: true },
  servicos: [
    { id: 'implantacao', nome: 'Implantação', unidade: 'servico', preco: 0, ativo: true, descricao: 'Implantação do sistema: configuração inicial, cadastro das lojas e dos funcionários e acompanhamento do começo do uso.' },
    { id: 'treinamento', nome: 'Treinamento extra', unidade: 'hora', preco: 0, ativo: true, descricao: 'Treinamento extra da equipe do cliente, além do treinamento incluído no plano.' },
    { id: 'rs_candidato', nome: 'Recrutamento terceirizado por candidato', unidade: 'candidato', preco: 200, ativo: true, descricao: 'Seleção terceirizada: candidato triado, entrevistado e apresentado à empresa.' },
    { id: 'rs_contratado', nome: 'Recrutamento terceirizado por contratado', unidade: 'contratado', preco: 400, ativo: true, descricao: 'Seleção terceirizada: candidato apresentado pela NEXUM e contratado pela empresa.' },
  ],
};
export const UNIDADES = { servico: ['serviço', 'serviços'], hora: ['hora', 'horas'], candidato: ['candidato', 'candidatos'], contratado: ['contratado', 'contratados'], pessoa: ['pessoa', 'pessoas'], mes: ['mês', 'meses'] };
export async function solCfg() {
  const s = (await config()).solution || {};
  return {
    ligacoes: { textos: { ...SOL_PADRAO.ligacoes.textos, ...(s.ligacoes?.textos || {}) } },
    atrasadores: { ...SOL_PADRAO.atrasadores, ...(s.atrasadores || {}) },
    servicos: Array.isArray(s.servicos) ? s.servicos : SOL_PADRAO.servicos,
  };
}
async function salvarSol(parte, valor) {
  const atual = (await C.config().get()).data() || {};
  await C.config().set({ ...atual, solution: { ...(atual.solution || {}), [parte]: valor } });
  limparCacheConfig();
}

// ---------------------------------------------------------------- quem pode
const PODE_LIGAR = ['DONO', 'EQUIPE', 'FINANCEIRO', 'CRM_FINANCEIRO', 'CRM_COORDENADOR'];
const exigeLigar = (eu) => { if (!PODE_LIGAR.includes(String(eu?.papel || ''))) throw erro('As ligações de cobrança são do Financeiro, do Coordenador e da proprietária.', 403, 'semAcesso'); };
const exigeDono = (eu) => { if (String(eu?.papel || '').startsWith('CRM_')) throw erro('Só a proprietária pode fazer isso.', 403, 'semAcesso'); };

// ---------------------------------------------------------------- histórico das ações
export const TIPOS_ACAO = { baixa: 'Baixa manual', desconto: 'Desconto', acordo: 'Acordo', plano: 'Mudança de plano ou valor', vencimento: 'Troca de vencimento', dados: 'Troca de dados', ligacao: 'Ligação de cobrança', fatura: 'Fatura alterada ou excluída', servico: 'Serviço extra cobrado' };
/** Grava uma ação feita por gente (Solution ou proprietária). Outros módulos podem chamar: acaoSolution({ tipos: ['acordo'], ... }). */
export async function acaoSolution({ tipos, eu, matricula = '', nome = '', fatura = '', resumo = '', antes = null, depois = null, valor = null, alvo = '', rota = '' }) {
  const t = (Array.isArray(tipos) ? tipos : [tipos]).filter((x) => TIPOS_ACAO[x]); if (!t.length) return null;
  const d = { em: agora(), tipos: t, por: texto(eu?.nome || 'Sistema', 80), porEmail: String(eu?.email || '').toLowerCase().slice(0, 120), papel: String(eu?.papel || ''), matricula, nome: texto(nome, 120), fatura: String(fatura || ''),
    resumo: texto(resumo, 300), antes: antes ?? null, depois: depois ?? null, valor: valor == null ? null : r2(valor), alvo: String(alvo || fatura || matricula || ''), rota };
  await ACOES().add(d).catch(() => null);
  return d;
}
const refFatura = (f) => (f?.competencia ? `mensalidade de ${nomeComp(f.competencia)}` : f?.descricao || 'fatura');
const CAMPOS_DADOS = { nome: 'nome', razao: 'razão social', responsavel: 'responsável', email: 'e-mail', telefone: 'telefone', doc: 'CPF/CNPJ' };

/** Embrulha as rotas que mexem em cobrança para gravar o histórico com o antes e o depois. */
export function ligarSolution(ROTAS_DONO, ROTAS_EQUIPE_CRM) {
  for (const r of ['ligacoesDia', 'ligacaoFeita']) if (Array.isArray(ROTAS_EQUIPE_CRM) && !ROTAS_EQUIPE_CRM.includes(r)) ROTAS_EQUIPE_CRM.push(r);
  Object.assign(ROTAS_DONO, ROTAS_DONO_SOL);
  const fa = ROTAS_DONO.faturaAcao;
  if (fa && !fa.__sol) {
    ROTAS_DONO.faturaAcao = Object.assign(async function (d, req, eu) {
      const id = String(d?.id || ''), antes = id ? (await C.faturas().doc(id).get()).data() : null;
      const r = await fa.apply(this, arguments);
      if (antes && ['baixa', 'editar', 'excluir'].includes(d.acao)) {
        try {
          const cli = (await C.clientes().doc(antes.matricula).get()).data() || {}, base = { eu, matricula: antes.matricula, nome: cli.nome || antes.clienteNome || '', fatura: id, rota: 'faturaAcao' };
          if (d.acao === 'baixa' && !r?.ja) {
            const v = r2(d.valor ?? antes.valor), desc = r2(antes.valor - v);
            await acaoSolution({ ...base, tipos: desc > 0 ? ['baixa', 'desconto'] : ['baixa'], valor: v, antes: { valor: antes.valor }, depois: { valorPago: v, forma: texto(d.forma, 40) || 'Manual', data: d.data || hoje() },
              resumo: `Baixa manual da ${refFatura(antes)}: ${brl(v)} por ${texto(d.forma, 40) || 'Manual'}${desc > 0 ? ` (desconto de ${brl(desc)} sobre ${brl(antes.valor)})` : ''}` });
          } else if (d.acao === 'editar') {
            const t = [], partes = [], a = {}, p = {};
            if (d.valor !== undefined && r2(d.valor) !== r2(antes.valor)) { a.valor = antes.valor; p.valor = r2(d.valor); t.push(r2(d.valor) < r2(antes.valor) ? 'desconto' : 'fatura'); partes.push(`valor de ${brl(antes.valor)} para ${brl(d.valor)}`); }
            if (/^\d{4}-\d{2}-\d{2}$/.test(d.vencimento || '') && d.vencimento !== antes.vencimento) { a.vencimento = antes.vencimento; p.vencimento = d.vencimento; t.push('vencimento'); partes.push(`vencimento de ${dataBr(antes.vencimento)} para ${dataBr(d.vencimento)}`); }
            if (d.descricao && texto(d.descricao, 160) !== antes.descricao) { t.push('fatura'); partes.push('descrição'); }
            if (t.length) await acaoSolution({ ...base, tipos: t, antes: a, depois: p, valor: p.valor ?? null, resumo: `Fatura alterada (${refFatura(antes)}): ${partes.join(', ')}` });
          } else if (d.acao === 'excluir') {
            await acaoSolution({ ...base, tipos: ['fatura'], valor: antes.valor, resumo: `Fatura excluída (${refFatura(antes)}, ${brl(antes.valor)})${d.motivo ? ': ' + texto(d.motivo, 160) : ''}` });
          }
        } catch { /* o histórico nunca impede a ação */ }
      }
      return r;
    }, { __sol: true });
  }
  const sc = ROTAS_DONO.salvarCliente;
  if (sc && !sc.__sol) {
    ROTAS_DONO.salvarCliente = Object.assign(async function (d, req, eu) {
      const m = d?.matricula ? normMatricula(d.matricula) : '', antes = m ? (await C.clientes().doc(m).get()).data() : null;
      const r = await sc.apply(this, arguments);
      if (antes) {
        try {
          const base = { eu, matricula: m, nome: antes.nome || '', rota: 'salvarCliente' };
          if (d.valorMensal !== undefined && r2(d.valorMensal) !== r2(antes.valorMensal)) await acaoSolution({ ...base, tipos: ['plano'], antes: { valorMensal: antes.valorMensal ?? null }, depois: { valorMensal: r2(d.valorMensal) }, valor: r2(d.valorMensal), resumo: `Mensalidade de ${brl(antes.valorMensal || 0)} para ${brl(d.valorMensal)}` });
          if (d.plano !== undefined && texto(d.plano, 160) !== (antes.plano || '')) await acaoSolution({ ...base, tipos: ['plano'], antes: { plano: antes.plano || '' }, depois: { plano: texto(d.plano, 160) }, resumo: `Plano de "${antes.plano || 'sem plano'}" para "${texto(d.plano, 160)}"` });
          if (d.diaVencimento !== undefined) { const nd = Math.min(28, Math.max(1, Number(d.diaVencimento) || 10)); if (nd !== (antes.diaVencimento || 0)) await acaoSolution({ ...base, tipos: ['vencimento'], antes: { diaVencimento: antes.diaVencimento || null }, depois: { diaVencimento: nd }, resumo: `Dia do vencimento de ${antes.diaVencimento || 'padrão'} para ${nd}` }); }
          const mud = Object.keys(CAMPOS_DADOS).filter((k) => d[k] !== undefined && String(k === 'telefone' || k === 'doc' ? soD(d[k]) : k === 'email' ? String(d[k]).trim().toLowerCase() : texto(d[k], 160)) !== String(antes[k] || ''));
          if (mud.length) await acaoSolution({ ...base, tipos: ['dados'], antes: Object.fromEntries(mud.map((k) => [k, antes[k] || ''])), depois: Object.fromEntries(mud.map((k) => [k, k === 'telefone' || k === 'doc' ? soD(d[k]) : String(d[k]).trim()])), resumo: `Dados alterados: ${mud.map((k) => CAMPOS_DADOS[k]).join(', ')}` });
        } catch { /* o histórico nunca impede a ação */ }
      }
      return r;
    }, { __sol: true });
  }
  return ROTAS_DONO;
}

// pay_log e logEquipe (registros que não passaram pelo embrulho: rotas antigas e de outros módulos)
const POR_SISTEMA = /^(sistema|asaas|rotina|cobran[çc]a autom|d[ée]bito autom|pix autom|lembrete extra|webhook|integra)/i;
function tipoDoLog(acao) {
  const a = String(acao || '').toLowerCase();
  if (/acordo/.test(a)) return 'acordo';
  if (/vencimento/.test(a)) return 'vencimento';
  if (/(mudan[çc]a|troca|mudou|alterou).*plano|plano.*(alterad|mudad|trocad)|upgrade|downgrade/.test(a)) return 'plano';
  if (/desconto/.test(a)) return 'desconto';
  if (/dados de cobran|respons[áa]vel financeiro|e-mail de cobran/.test(a) || a === 'cliente alterado') return 'dados';
  if (a === 'fatura paga' || /baixa manual|recebeu por fora/.test(a)) return 'baixa';
  if (a === 'fatura alterada' || a === 'fatura exclu\u00edda') return 'fatura';
  if (/liga[çc][ãa]o de cobran/.test(a)) return 'ligacao';
  return null;
}

// ---------------------------------------------------------------- 1. ligações de cobrança do dia
const MOTIVOS = { cartao: 'Cartão recusado duas vezes', atraso: 'De 1 a 3 dias de atraso', hoje: 'Vence hoje e não pagou' };
function itemLigacao(motivo, f, fid, cli, hj, textos, eu, outras) {
  const dias = difDias(hj, f.vencimento), link = `${APP_URL()}/?f=${encodeURIComponent(fid)}`;
  const v = { nome: primeiro(cli.responsavel || cli.nome) || cli.nome || '', empresa: cli.nome || '', sistema: ORIGENS[f.origem]?.nome || 'NEXUM', competencia: f.competencia ? nomeComp(f.competencia) : f.descricao || '', valor: brl(f.valor), vencimento: dataBr(f.vencimento),
    link, matricula: f.matricula, dias: String(Math.max(0, dias)), atendente: primeiro(eu?.nome) || 'a equipe' };
  return { id: `${hj}_${f.matricula}_${motivo}`, motivo, motivoNome: MOTIVOS[motivo], matricula: f.matricula, nome: cli.nome || f.clienteNome || '', responsavel: cli.responsavel || '', telefone: soD(cli.telefone), whatsapp: telWa(cli.telefone), email: cli.email || '',
    origem: f.origem || cli.origem || 'AVULSO', sistema: v.sistema, fatura: fid, valor: r2(f.valor), vencimento: f.vencimento, dias: Math.max(0, dias), referencia: v.competencia, link, outras,
    tentativasCartao: f.cartaoAuto?.tentativas || 0, erroCartao: f.cartaoAuto?.erro ? texto(f.cartaoAuto.erro, 140) : '', texto: preencher(textos[motivo], v) };
}
export async function ligacoesDia(d, req, eu) {
  exigeLigar(eu);
  const hj = hoje(), sol = await solCfg();
  const [cls, abertas, feitas] = await Promise.all([todos(C.clientes()), C.faturas().where('situacao', '==', 'ABERTA').get(), LIG().where('dia', '==', hj).get()]);
  const cli = new Map(cls.map((c) => [c.id, c])), porCli = new Map();
  for (const x of abertas.docs) {
    const f = x.data(); if (f.tipo === 'MULTA') continue;
    const c = cli.get(f.matricula); if (!c || c.situacaoAcesso === 'EXCLUIDO' || c.cancelamento?.em) continue;
    const dias = difDias(hj, f.vencimento), ca = f.cartaoAuto || {};
    const motivo = (ca.tentativas || 0) >= 2 && ca.erro ? 'cartao' : dias >= 1 && dias <= 3 ? 'atraso' : dias === 0 ? 'hoje' : null;
    const l = porCli.get(f.matricula) || []; l.push({ f, id: x.id, motivo, dias }); porCli.set(f.matricula, l);
  }
  const feito = new Map(feitas.docs.map((x) => [x.id, x.data()])), grupos = { cartao: [], atraso: [], hoje: [] };
  for (const [m, l] of porCli) {
    const ordem = ['cartao', 'atraso', 'hoje'], esc = l.filter((x) => x.motivo).sort((a, b) => ordem.indexOf(a.motivo) - ordem.indexOf(b.motivo) || a.f.vencimento.localeCompare(b.f.vencimento))[0];
    if (!esc) continue;
    const outras = l.filter((x) => x !== esc && x.dias >= 0).length, it = itemLigacao(esc.motivo, esc.f, esc.id, cli.get(m), hj, sol.ligacoes.textos, eu, outras);
    const fx = feito.get(it.id); it.feito = fx ? { por: fx.por, em: fx.em, nota: fx.nota || '' } : null;
    grupos[esc.motivo].push(it);
  }
  grupos.atraso.sort((a, b) => b.dias - a.dias || b.valor - a.valor); grupos.cartao.sort((a, b) => b.dias - a.dias); grupos.hoje.sort((a, b) => b.valor - a.valor);
  const total = grupos.cartao.length + grupos.atraso.length + grupos.hoje.length, feitosN = [...grupos.cartao, ...grupos.atraso, ...grupos.hoje].filter((x) => x.feito).length;
  return { dia: hj, grupos, motivos: MOTIVOS, total, feitos: feitosN, faltam: total - feitosN, versao: SOL_VERSAO };
}
export async function ligacaoFeita(d, req, eu) {
  exigeLigar(eu);
  const id = String(d.id || ''), mt = /^(\d{4}-\d{2}-\d{2})_(M\d{7})_(cartao|atraso|hoje)$/.exec(id); if (!mt) throw erro('Ligação inválida.');
  if (mt[1] !== hoje()) throw erro('Só dá para marcar as ligações de hoje.');
  const ref = LIG().doc(id), c = (await C.clientes().doc(mt[2]).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
  if (d.desfazer) {
    const x = (await ref.get()).data(); if (!x) return { ok: true };
    if (String(x.porEmail || '') !== String(eu.email || '').toLowerCase() && !['DONO', 'CRM_COORDENADOR'].includes(eu.papel)) throw erro('Só quem marcou (ou a coordenação) pode desfazer.', 403);
    await ref.delete(); for (const y of (await ACOES().where('alvo', '==', id).get()).docs) await y.ref.delete();
    await registrar('Ligação de cobrança desmarcada', `${mt[2]} · ${MOTIVOS[mt[3]]}`, eu.nome, mt[2]); return { ok: true, desfeito: true };
  }
  const nota = texto(d.nota, 300), x = { dia: mt[1], matricula: mt[2], motivo: mt[3], fatura: texto(d.fatura, 80), por: texto(eu.nome, 80), porEmail: String(eu.email || '').toLowerCase(), papel: eu.papel, em: agora(), nota };
  await ref.set(x);
  await registrar('Ligação de cobrança feita', `${mt[2]} · ${MOTIVOS[mt[3]]}${nota ? ' · ' + nota : ''}`, eu.nome, mt[2]);
  await acaoSolution({ tipos: ['ligacao'], eu, matricula: mt[2], nome: c.nome || '', fatura: x.fatura, alvo: id, rota: 'ligacaoFeita', resumo: `${MOTIVOS[mt[3]]}: "Já falei"${nota ? ' · ' + nota : ''}` });
  return { ok: true, feito: { por: x.por, em: x.em, nota } };
}

// ---------------------------------------------------------------- 2. quem costuma atrasar
function analiseAtraso(fs, hj, a) {
  const vencidas = fs.filter((f) => f.situacao !== 'CANCELADA' && f.tipo !== 'MULTA' && f.vencimento < hj).sort((x, y) => y.vencimento.localeCompare(x.vencimento)).slice(0, Math.max(1, Number(a.ultimas) || 6));
  const at = vencidas.map((f) => ({ f, dias: difDias(f.situacao === 'PAGA' ? String(f.pagoData || f.vencimento).slice(0, 10) : hj, f.vencimento) })).filter((x) => x.dias > (Number(a.toleranciaDias) || 0));
  return { analisadas: vencidas.length, atrasos: at.length, mediaDias: at.length ? Math.round(at.reduce((s, x) => s + x.dias, 0) / at.length) : 0, maiorAtraso: at.length ? Math.max(...at.map((x) => x.dias)) : 0, ultimoAtraso: at[0]?.f.vencimento || null, emAbertoAtrasadas: vencidas.filter((f) => f.situacao === 'ABERTA').length };
}
const ehAtrasador = (c, an, a) => c.solAtrasador === 'sim' || (c.solAtrasador !== 'nao' && an.atrasos >= Math.max(1, Number(a.minAtrasos) || 2));
async function mapaAtrasadores() {
  const hj = hoje(), sol = await solCfg(), a = sol.atrasadores, [cls, fs] = await Promise.all([todos(C.clientes()), todos(C.faturas())]);
  const porM = new Map(); for (const f of fs) porM.set(f.matricula, [...(porM.get(f.matricula) || []), f]);
  const out = [];
  for (const c of cls) {
    if (c.situacaoAcesso === 'EXCLUIDO') continue;
    const l = porM.get(c.id) || [], an = analiseAtraso(l, hj, a), marcado = ehAtrasador(c, an, a);
    const prox = l.filter((f) => f.situacao === 'ABERTA' && f.vencimento >= hj && f.tipo !== 'MULTA').sort((x, y) => x.vencimento.localeCompare(y.vencimento))[0] || null;
    out.push({ c, an, marcado, prox, l });
  }
  return { hj, sol, a, out };
}
export async function lembreteExtraAtrasadores() {
  const cfg = await config(); if (!cfg.regua.ligada) return { desligada: 'régua' };
  const { hj, a, out } = await mapaAtrasadores(); if (!a.ligado) return { desligado: true };
  const dias = Math.max(1, Math.min(15, Number(a.diasAntes) || 3)), canais = [a.email && 'email', a.whatsapp && 'whatsapp'].filter(Boolean);
  if (!canais.length) return { semCanal: true };
  let enviados = 0, mesmoDia = 0;
  for (const x of out) {
    if (!x.marcado || x.c.lembretes === false || x.c.cancelamento?.em) continue;
    for (const f of x.l.filter((y) => y.situacao === 'ABERTA' && y.tipo !== 'MULTA' && difDias(y.vencimento, hj) === dias)) {
      if (f.lembretes?.[`lembrete_extra_${hj}`]) continue;
      if ((cfg.regua.antes || []).includes(dias) || f.lembretes?.[`lembrete_${hj}`]) { mesmoDia++; continue; } // a régua normal já avisa neste dia
      await lembrar(f.id, { tipo: 'lembrete_extra', canais, por: 'Lembrete extra (quem costuma atrasar)' }).catch(() => null); enviados++;
    }
  }
  return { enviados, mesmoDia, marcados: out.filter((x) => x.marcado).length };
}
export const ROTAS_DONO_SOL = {
  ligacoesDia, ligacaoFeita,
  /** Textos das ligações (só a proprietária muda). */
  async ligacoesTextos(d, req, eu) {
    if (d.salvar) { exigeDono(eu); const t = {}; for (const k of Object.keys(MOTIVOS)) if (typeof d.salvar[k] === 'string') t[k] = texto(d.salvar[k], 900) || SOL_PADRAO.ligacoes.textos[k]; await salvarSol('ligacoes', { textos: { ...(await solCfg()).ligacoes.textos, ...t } }); await registrar('Textos das ligações de cobrança alterados', Object.keys(t).join(', '), eu.nome); }
    return { textos: (await solCfg()).ligacoes.textos, padrao: SOL_PADRAO.ligacoes.textos, variaveis: ['nome', 'empresa', 'sistema', 'competencia', 'valor', 'vencimento', 'link', 'atendente', 'dias'] };
  },
  /** Quem costuma atrasar: lista, regras do lembrete extra e marcação à mão. */
  async atrasadores(d, req, eu) {
    exigeDono(eu);
    if (d.salvar) {
      const s = d.salvar, atual = (await solCfg()).atrasadores, n = (v, min, max, pad) => { const x = Number(v); return Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : pad; };
      const novo = { ligado: s.ligado === undefined ? atual.ligado : !!s.ligado, minAtrasos: n(s.minAtrasos, 1, 12, atual.minAtrasos), ultimas: n(s.ultimas, 2, 24, atual.ultimas), toleranciaDias: n(s.toleranciaDias, 0, 15, atual.toleranciaDias), diasAntes: n(s.diasAntes, 1, 15, atual.diasAntes), email: s.email === undefined ? atual.email : !!s.email, whatsapp: s.whatsapp === undefined ? atual.whatsapp : !!s.whatsapp };
      if (novo.minAtrasos > novo.ultimas) novo.minAtrasos = novo.ultimas;
      await salvarSol('atrasadores', novo);
      if (typeof s.texto === 'string') { const atualCfg = (await C.config().get()).data() || {}; await C.config().set({ ...atualCfg, textos: { ...(atualCfg.textos || {}), lembrete_extra: texto(s.texto, 900) } }); limparCacheConfig(); }
      await registrar('Lembrete extra de quem costuma atrasar alterado', `${novo.ligado ? 'ligado' : 'desligado'} · ${novo.minAtrasos} de ${novo.ultimas} · ${novo.diasAntes} dia(s) antes`, eu.nome);
    }
    if (d.marcar) {
      const m = normMatricula(d.marcar.matricula), v = ['sim', 'nao'].includes(d.marcar.valor) ? d.marcar.valor : null, c = (await C.clientes().doc(m).get()).data(); if (!c) throw erro('Cliente não encontrado.', 404);
      await C.clientes().doc(m).set({ solAtrasador: v, solAtrasadorPor: eu.nome, solAtrasadorEm: agora() }, { merge: true });
      await registrar(v === 'sim' ? 'Marcado como quem costuma atrasar' : v === 'nao' ? 'Tirado da lista de quem costuma atrasar' : 'Volta à regra automática de quem costuma atrasar', `${m} · ${c.nome || ''}`, eu.nome, m);
    }
    const { hj, a, out } = await mapaAtrasadores(), cfg = await config();
    const itens = out.filter((x) => x.marcado || x.an.atrasos > 0 || x.c.solAtrasador).map((x) => ({
      matricula: x.c.id, nome: x.c.nome || '', origem: x.c.origem || 'AVULSO', telefone: soD(x.c.telefone), email: x.c.email || '', ...x.an, marcado: x.marcado, manual: x.c.solAtrasador || null, lembretes: x.c.lembretes !== false,
      proximoVenc: x.prox?.vencimento || null, proximoValor: x.prox ? r2(x.prox.valor) : null, lembreteExtraEm: x.marcado && x.prox && addDias(x.prox.vencimento, -a.diasAntes) >= hj ? addDias(x.prox.vencimento, -a.diasAntes) : null, semTempo: !!(x.marcado && x.prox && addDias(x.prox.vencimento, -a.diasAntes) < hj),
      ultimoExtra: x.l.flatMap((f) => Object.keys(f.lembretes || {}).filter((k) => k.startsWith('lembrete_extra_')).map((k) => k.slice(15))).sort().pop() || null,
    })).sort((p, q) => Number(q.marcado) - Number(p.marcado) || q.atrasos - p.atrasos || q.mediaDias - p.mediaDias);
    return { config: a, texto: cfg.textos.lembrete_extra || '', textoPadrao: cfg.textos.lembrete, reguaAntes: cfg.regua.antes || [], reguaLigada: cfg.regua.ligada !== false, hoje: hj, itens };
  },

  // ---------------------------------------------------------------- 3. catálogo de serviços extras
  async servicos(d, req, eu) {
    exigeDono(eu);
    if (Array.isArray(d.salvar)) {
      const vistos = new Set(), l = d.salvar.slice(0, 40).map((s) => {
        let id = String(s.id || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30) || ('sv' + Math.random().toString(36).slice(2, 8)); while (vistos.has(id)) id += 'x'; vistos.add(id);
        return { id, nome: texto(s.nome, 80), unidade: UNIDADES[s.unidade] ? s.unidade : 'servico', preco: Math.max(0, r2(s.preco)), ativo: s.ativo !== false, descricao: texto(s.descricao, 300) };
      }).filter((s) => s.nome);
      await salvarSol('servicos', l); await registrar('Catálogo de serviços extras alterado', l.map((s) => `${s.nome} ${brl(s.preco)}`).join(' · '), eu.nome);
    }
    const sol = await solCfg(), fs = (await C.faturas().where('tipo', '==', 'AVULSA').get()).docs.map((x) => ({ id: x.id, ...x.data() })).filter((f) => f.servico);
    const cobrancas = fs.sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0)).slice(0, 200).map((f) => ({ id: f.id, matricula: f.matricula, nome: f.clienteNome, origem: f.origem, descricao: f.descricao, valor: f.valor, vencimento: f.vencimento, situacao: f.situacao, pagoData: f.pagoData || null, valorPago: f.valorPago ?? null, recibo: f.recibo || '',
      servico: f.servico, criadoPor: f.criadoPor || '', criadoEm: f.criadoEm || null, link: f.asaas?.invoiceUrl || `${APP_URL()}/?f=${encodeURIComponent(f.id)}`, boleto: !!f.asaas?.id, nota: f.situacao === 'PAGA' ? notaPub(f, true) : null }));
    return { servicos: sol.servicos, unidades: UNIDADES, padrao: SOL_PADRAO.servicos, cobrancas };
  },
  /** Cobra um serviço do catálogo: cria uma fatura avulsa (com boleto e PIX se o Asaas estiver ligado). */
  async cobrarServico(d, req, eu) {
    exigeDono(eu);
    const sol = await solCfg(), s = sol.servicos.find((x) => x.id === String(d.servico || '')); if (!s) throw erro('Serviço não encontrado no catálogo.');
    if (s.ativo === false) throw erro('Este serviço está desativado no catálogo.');
    if (!(Number(s.preco) > 0)) throw erro(`Defina o preço de "${s.nome}" no catálogo antes de cobrar.`);
    const m = normMatricula(d.matricula), c = (await C.clientes().doc(m).get()).data(); if (!c || c.situacaoAcesso === 'EXCLUIDO') throw erro('Cliente não encontrado.', 404);
    const qtd = Math.max(1, Math.min(500, Math.round(Number(d.quantidade) || 1))), valor = r2(s.preco * qtd), un = UNIDADES[s.unidade] || UNIDADES.servico;
    const venc = /^\d{4}-\d{2}-\d{2}$/.test(d.vencimento || '') ? d.vencimento : addDias(hoje(), 5); if (venc < hoje()) throw erro('O vencimento não pode ser antes de hoje.');
    const obs = texto(d.obs, 120), descricao = texto(`${s.nome}${s.unidade === 'servico' && qtd === 1 ? '' : ` · ${qtd} ${qtd === 1 ? un[0] : un[1]} x ${brl(s.preco)}`}${obs ? ' · ' + obs : ''}`, 160);
    const f = await criarFatura({ matricula: m, valor, vencimento: venc, descricao, tipo: 'AVULSA', por: eu.nome, boleto: d.boleto !== false });
    const servico = { id: s.id, nome: s.nome, unidade: s.unidade, quantidade: qtd, preco: r2(s.preco), obs, descricaoServico: s.descricao || '' };
    await C.faturas().doc(f.id).set({ servico }, { merge: true });
    await registrar('Serviço extra cobrado', `${m} · ${descricao} · ${brl(valor)}`, eu.nome, f.id);
    await acaoSolution({ tipos: ['servico'], eu, matricula: m, nome: c.nome || '', fatura: f.id, valor, rota: 'cobrarServico', resumo: `${descricao}: ${brl(valor)}, vence em ${dataBr(venc)}` });
    return { id: f.id, valor, vencimento: venc, descricao, boleto: !!f.asaas?.id, link: f.asaas?.invoiceUrl || `${APP_URL()}/?f=${encodeURIComponent(f.id)}`, erroBoleto: f.asaas ? '' : (await C.faturas().doc(f.id).get()).data()?.erroBoleto || '' };
  },

  // ---------------------------------------------------------------- 4. histórico das ações do Solution
  async historicoSolution(d, req, eu) {
    exigeDono(eu);
    const de = /^\d{4}-\d{2}-\d{2}$/.test(d.de || '') ? d.de : addDias(hoje(), -30), ate = /^\d{4}-\d{2}-\d{2}$/.test(d.ate || '') ? d.ate : hoje();
    const ini = new Date(de + 'T03:00:00Z').getTime(), fim = new Date(addDias(ate, 1) + 'T03:00:00Z').getTime(), dentro = (t) => t >= ini && t < fim;
    const [acs, lg, le, cls] = await Promise.all([
      ACOES().orderBy('em', 'desc').limit(3000).get().then((s) => s.docs.map((x) => ({ id: x.id, ...x.data() }))).catch(() => []),
      C.log().orderBy('em', 'desc').limit(3000).get().then((s) => s.docs.map((x) => x.data())).catch(() => []),
      db.collection('logEquipe').where('acao', 'in', ['asaas', 'empresa', 'pedido-resp']).get().then((s) => s.docs.map((x) => x.data())).catch(() => []),
      todos(C.clientes()),
    ]);
    const nome = new Map(cls.map((c) => [c.id, c.nome || ''])), itens = [];
    const estruturadas = acs.filter((x) => dentro(x.em));
    for (const x of estruturadas) itens.push({ em: x.em, tipos: x.tipos || [], por: x.por, porEmail: x.porEmail || '', papel: x.papel || '', matricula: x.matricula || '', nome: x.nome || nome.get(x.matricula) || '', fatura: x.fatura || '', resumo: x.resumo || '', antes: x.antes || null, depois: x.depois || null, valor: x.valor ?? null, origem: String(x.papel || '').startsWith('CRM_') ? 'Portal da Equipe' : 'NEXUM PAY' });
    const jaTem = (alvo, em) => acs.some((x) => x.alvo && x.alvo === alvo && Math.abs((x.em || 0) - em) < 20000);
    for (const x of lg) {
      if (!dentro(x.em) || POR_SISTEMA.test(String(x.por || ''))) continue;
      const t = tipoDoLog(x.acao); if (!t || t === 'ligacao') continue;
      if (x.alvo && jaTem(x.alvo, x.em)) continue;
      const mat = /^M\d{7}/.exec(String(x.alvo || x.det || ''))?.[0] || '';
      itens.push({ em: x.em, tipos: [t], por: x.por || '', porEmail: '', papel: '', matricula: mat, nome: nome.get(mat) || '', fatura: /_/.test(String(x.alvo || '')) || !/^M\d{7}$/.test(String(x.alvo || '')) ? String(x.alvo || '') : '', resumo: `${x.acao}${x.det ? ': ' + texto(x.det, 220) : ''}`, antes: null, depois: null, valor: null, origem: 'NEXUM PAY' });
    }
    for (const x of le) {
      const em = Date.parse(x.em) || Number(x.em) || 0; if (!dentro(em)) continue;
      const tx = String(x.txt || ''), t = /recebeu por fora/i.test(tx) ? 'baixa' : /acordo/i.test(tx) ? 'acordo' : /vencimento/i.test(tx) ? 'vencimento' : /plano|upgrade|downgrade/i.test(tx) ? 'plano' : /desconto/i.test(tx) ? 'desconto' : x.acao === 'empresa' && /cnpj|e-?mail|telefone|endere|respons/i.test(tx) ? 'dados' : null;
      if (!t) continue;
      itens.push({ em, tipos: [t], por: x.nome || x.email || '', porEmail: String(x.email || '').toLowerCase(), papel: x.papel || '', matricula: '', nome: '', fatura: '', resumo: texto(tx, 260), antes: null, depois: null, valor: null, origem: 'Portal da Equipe (NEXUM RH)' });
    }
    itens.sort((a, b) => b.em - a.em);
    let l = itens;
    if (d.tipo && TIPOS_ACAO[d.tipo]) l = l.filter((x) => x.tipos.includes(d.tipo));
    if (d.pessoa) l = l.filter((x) => (x.porEmail || x.por) === d.pessoa || x.por === d.pessoa);
    if (d.busca) { const b = String(d.busca).toLowerCase(); l = l.filter((x) => `${x.nome} ${x.matricula} ${x.resumo}`.toLowerCase().includes(b)); }
    const pessoas = [...new Map(itens.map((x) => [x.porEmail || x.por, x.por || x.porEmail])).entries()].filter(([k]) => k).map(([k, n]) => ({ id: k, nome: n, qtd: itens.filter((y) => (y.porEmail || y.por) === k).length })).sort((a, b) => b.qtd - a.qtd);
    const contagem = Object.fromEntries(Object.keys(TIPOS_ACAO).map((k) => [k, itens.filter((x) => x.tipos.includes(k)).length]));
    return { de, ate, tipos: TIPOS_ACAO, contagem, pessoas, total: itens.length, itens: l.slice(0, 1500) };
  },
};
