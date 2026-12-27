// Falhas de pagamento (27/12/2026): registra os erros de PIX, cartão e boleto do app dos clientes e avisa o dono
// quando um mesmo tipo de falha atinge muita gente ao mesmo tempo.
//  - O próprio servidor grava quando as rotas de pagamento do cliente dão erro (pagar, pagarCartao, cartaoSalvar,
//    debitoAutomatico, pixAutoAtivar). Erro de sessão e "fatura não encontrada" não contam.
//  - Rota de cliente falhaApp: o app conta um erro que não chegou ao servidor (sem internet, tempo esgotado).
//  - Rota do dono falhas: lista dos últimos dias, alerta atual e o ajuste do aviso ({salvar: {ligado, limite, janelaMin}}).
// Coleção pay_falhas {em, matricula, origem, tipo, categoria, rota, mensagem, status, fatura, onde}.
// Quem quiser gravar uma falha de outro lugar: import { registrarFalha } from './falhas.js'.
import { db, C, agora, texto, exigirCliente, notificarDono, config, limparCacheConfig, registrar } from './base.js';
import { ROTAS_CLIENTE } from './cliente.js';
import { ROTAS_DONO } from './dono.js';

export const FALHAS_VERSAO = 'FP-27-dez';
const COL = () => db.collection('pay_falhas');
const PADRAO = { ligado: true, limite: 5, janelaMin: 60 };
const TIPOS = ['PIX', 'CARTAO', 'BOLETO', 'PIX_BOLETO', 'DEBITO', 'OUTRO'];
const CATEGORIAS = ['RECUSADO', 'SISTEMA', 'CONFIG', 'DADOS', 'REDE'];
const CONTA_NO_AVISO = ['RECUSADO', 'SISTEMA', 'CONFIG', 'REDE'];
const ROTAS_PAG = { pagar: 'PIX_BOLETO', pagarCartao: 'CARTAO', cartaoSalvar: 'CARTAO', debitoAutomatico: 'DEBITO', pixAutoAtivar: 'PIX' };

const cfgFalhas = async () => ({ ...PADRAO, ...((await config()).falhas || {}) });
/** Status do erro → categoria. null = não registra (sessão, não encontrado, sem permissão). */
export function categoriaDe(status, msg = '') {
  if (status === 402 || /recusad|não autorizad|nao autorizad|negad/i.test(msg)) return 'RECUSADO';
  if (status === 409) return 'CONFIG';
  if (!status || status >= 500) return 'SISTEMA';
  if (status === 400 || status === 422) return 'DADOS';
  return null;
}

/** Grava uma falha e confere se ela faz parte de um problema que atinge muita gente. Nunca derruba quem chamou. */
export async function registrarFalha({ matricula = '', origem = '', tipo = 'OUTRO', categoria = 'SISTEMA', rota = '', mensagem = '', status = 0, fatura = '', onde = 'servidor' } = {}) {
  try {
    const f = { em: agora(), matricula: texto(matricula, 20), origem: texto(origem, 20), tipo: TIPOS.includes(tipo) ? tipo : 'OUTRO', categoria: CATEGORIAS.includes(categoria) ? categoria : 'SISTEMA',
      rota: texto(rota, 40), mensagem: texto(mensagem, 240), status: Number(status) || 0, fatura: texto(fatura, 80), onde: onde === 'app' ? 'app' : 'servidor' };
    await COL().add(f);
    if (CONTA_NO_AVISO.includes(f.categoria)) await conferirAviso(f).catch(() => null);
    return f;
  } catch (e) { console.error('registrarFalha', e.message); return null; }
}

/** Situação agora: clientes diferentes com falha do mesmo tipo dentro da janela. */
async function situacaoAgora(cfg, tipoSo) {
  const desde = agora() - cfg.janelaMin * 60e3;
  const lista = (await COL().where('em', '>=', desde).get()).docs.map((d) => d.data()).filter((x) => CONTA_NO_AVISO.includes(x.categoria));
  const porTipo = new Map();
  for (const x of lista) { const k = ['PIX', 'PIX_BOLETO', 'BOLETO'].includes(x.tipo) ? 'PIX_BOLETO' : ['CARTAO', 'DEBITO'].includes(x.tipo) ? 'CARTAO' : x.tipo; const g = porTipo.get(k) || { tipo: k, cli: new Set(), msgs: new Map() }; g.cli.add(x.matricula || x.mensagem); g.msgs.set(x.mensagem, (g.msgs.get(x.mensagem) || 0) + 1); porTipo.set(k, g); }
  const gs = [...porTipo.values()].filter((g) => !tipoSo || g.tipo === tipoSo).sort((a, b) => b.cli.size - a.cli.size);
  const g = gs[0]; if (!g) return null;
  const msg = [...g.msgs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  return { tipo: g.tipo, clientes: g.cli.size, mensagem: msg, janelaMin: cfg.janelaMin, ativo: g.cli.size >= cfg.limite };
}

async function conferirAviso(f) {
  const cfg = await cfgFalhas(); if (cfg.ligado === false) return;
  const k = ['PIX', 'PIX_BOLETO', 'BOLETO'].includes(f.tipo) ? 'PIX_BOLETO' : ['CARTAO', 'DEBITO'].includes(f.tipo) ? 'CARTAO' : f.tipo;
  const s = await situacaoAgora(cfg, k); if (!s?.ativo) return;
  const ref = C.estado(), est = (await ref.get()).data() || {}, ult = est.falhasAviso?.[k] || 0;
  if (agora() - ult < cfg.janelaMin * 60e3) return;
  await ref.set({ falhasAviso: { ...(est.falhasAviso || {}), [k]: agora() } }, { merge: true });
  const nome = { PIX_BOLETO: 'PIX ou boleto', CARTAO: 'cartão' }[k] || 'pagamento';
  await notificarDono('falhas', `Falhas no pagamento por ${nome}: ${s.clientes} clientes em ${cfg.janelaMin} minutos`, `${s.mensagem ? 'Erro mais comum: ' + s.mensagem + '. ' : ''}Veja em Financeiro > Falhas de pagamento.`);
}

// ---------- gancho nas rotas de pagamento do cliente ----------
for (const [rota, tipo] of Object.entries(ROTAS_PAG)) {
  const orig = ROTAS_CLIENTE[rota]; if (typeof orig !== 'function' || orig.__falhas) continue;
  const embrulho = async (d, req) => {
    try { return await orig(d, req); }
    catch (e) {
      const cat = categoriaDe(e.status, e.message);
      if (cat && !['sessao', 'trocarSenha', 'manutencao'].includes(e.codigo) && e.status !== 404) {
        let c = null; try { c = await exigirCliente(req, { soLiberado: false }); } catch (x) { }
        const t = rota === 'debitoAutomatico' ? (String(d?.modo || '').toUpperCase() === 'PIX' ? 'PIX' : 'CARTAO') : tipo;
        await registrarFalha({ matricula: c?.matricula || '', origem: c?.origem || '', tipo: t, categoria: cat, rota, mensagem: e.message, status: e.status || 500, fatura: String(d?.id || ''), onde: 'servidor' });
      }
      throw e;
    }
  };
  embrulho.__falhas = true;
  ROTAS_CLIENTE[rota] = embrulho;
}

/** O app conta um erro que não chegou ao servidor (sem internet, tempo esgotado). Até 20 por cliente por hora. */
ROTAS_CLIENTE.falhaApp = async (d, req) => {
  const c = await exigirCliente(req, { soLiberado: false });
  const desde = agora() - 3600e3, ja = (await COL().where('matricula', '==', c.matricula).get()).docs.filter((x) => x.data().em >= desde && x.data().onde === 'app').length;
  if (ja >= 20) return { ok: true, ignorada: true };
  const tipo = TIPOS.includes(String(d.tipo || '').toUpperCase()) ? String(d.tipo).toUpperCase() : 'OUTRO';
  await registrarFalha({ matricula: c.matricula, origem: c.origem || '', tipo, categoria: CATEGORIAS.includes(d.categoria) ? d.categoria : 'REDE', rota: texto(d.rota, 40), mensagem: d.mensagem, fatura: String(d.fatura || ''), onde: 'app' });
  return { ok: true };
};

/** Portal do Dono: lista, alerta atual e ajuste do aviso. Só leitura, exceto {salvar}. */
ROTAS_DONO.falhas = async (d, req, eu) => {
  if (d.salvar && typeof d.salvar === 'object') {
    const x = d.salvar, atual = await cfgFalhas();
    const novo = { ligado: x.ligado !== false, limite: Math.min(100, Math.max(2, Math.round(Number(x.limite) || atual.limite))), janelaMin: Math.min(1440, Math.max(10, Math.round(Number(x.janelaMin) || atual.janelaMin))) };
    await C.config().set({ falhas: novo }, { merge: true });
    limparCacheConfig(); await registrar('Aviso de falhas alterado', JSON.stringify(novo), eu?.nome || 'Dono');
  }
  const cfg = await cfgFalhas(), dias = Math.min(90, Math.max(1, Number(d.dias) || 7)), desde = agora() - dias * 864e5;
  const itens = (await COL().where('em', '>=', desde).get()).docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => b.em - a.em).slice(0, 2000);
  const s = await situacaoAgora(cfg).catch(() => null), est = (await C.estado().get()).data() || {};
  return { itens, config: cfg, alerta: s ? { ...s, ativo: s.ativo && cfg.ligado !== false, avisadoEm: est.falhasAviso?.[s.tipo] || null } : null, versao: FALHAS_VERSAO };
};
