// NEXUM PAY — servidor no Cloudflare Workers.
//   POST /api/<rota>           app do cliente (token da sessão pela matrícula)
//   POST /api/dono/<rota>      Portal do Dono (login do Firebase NEXUM, e-mail autorizado)
//   POST /webhook/asaas        aviso de pagamento do Asaas (cabeçalho asaas-access-token)
//   Cron Trigger "0 * * * *"   de hora em hora: confere o Asaas, sincroniza os clientes e, no horário configurado, gera as mensalidades e roda a cobrança automática.
import { iaSituacao } from './ia.js';
import { ROTAS_DONO_CONF, conferenciaAsaas } from './conferencia.js';
import { resumosSemanais, resumoParaRh } from './resumo-rh.js';
import { acessoParaRh } from './acessos.js';
import { C, db, auth, env, json, erro, CORS, agora, hoje, horaBrt, competencia, addMeses, config, exigirDono, registrar } from './base.js';
import { ROTAS_CLIENTE } from './cliente.js';
import { ROTAS_DONO } from './dono.js';
import { FALHAS_VERSAO } from './falhas.js'; // falhas de pagamento: ganchos nas rotas de pagamento + rotas falhaApp e falhas
import { ROTAS_DONO_DOCS } from './crm-docs.js';
import { ROTAS_CLIENTE_FID, ROTAS_DONO_FID, licencasPendentes } from './fidelidade.js';
import { ROTAS_DONO_CANC, rotaClienteCancelamento, cancelamentoRh, continuarExclusoes } from './cancelamento.js';
import { mensalidadeRh } from './cobranca-rh.js';
import { grupoCnpj } from './cliente.js';
import { exigirCliente, ROTAS_EQUIPE_CRM } from './base.js';
import { ligarSolution, lembreteExtraAtrasadores, SOL_VERSAO } from './solution.js';
import { ligarRst, sincronizarRst, RST_VERSAO } from './terceirizado.js';
import { ligarVendas, coletarVendas, VENDAS_VERSAO } from './vendas-solution.js';
import { ROTAS_CLIENTE_OFERTAS } from './ofertas.js';
import { ROTAS_CLIENTE_PED, ROTAS_DONO_PED, VERSAO_PEDIDOS } from './pedidos.js';
import { ROTAS_DONO_SEG, usarAcessoTemp } from './seguranca.js';
import { ROTAS_CLIENTE_EXTRAS, ROTAS_DONO_EXTRAS, envolverSuporte, contadorMensal, fotografarContratos, EXTRAS_VERSAO } from './extras-app-27dez.js';
Object.assign(ROTAS_CLIENTE, ROTAS_CLIENTE_FID, ROTAS_CLIENTE_OFERTAS, ROTAS_CLIENTE_PED, { cancelamento: rotaClienteCancelamento(exigirCliente, grupoCnpj) }); Object.assign(ROTAS_DONO, ROTAS_DONO_PED, ROTAS_DONO_FID, ROTAS_DONO_CANC, ROTAS_DONO_DOCS, ROTAS_DONO_CONF, ROTAS_DONO_SEG);
// [27/12] Indique e ganhe, pacote do contador, linha do tempo e chat com anexo, horário, fila e visto
Object.assign(ROTAS_CLIENTE, ROTAS_CLIENTE_EXTRAS); Object.assign(ROTAS_DONO, ROTAS_DONO_EXTRAS); envolverSuporte(ROTAS_CLIENTE, ROTAS_DONO);
ligarSolution(ROTAS_DONO, ROTAS_EQUIPE_CRM); // Solution e Portal do Dono: ligações, quem atrasa, serviços extras e histórico (SOL-27-dez)
ligarRst(ROTAS_DONO, ROTAS_EQUIPE_CRM); // recrutamento terceirizado: cada candidato enviado e contratado vira cobrança para o Solution aprovar (RST-27-dez)
ligarVendas(ROTAS_CLIENTE, ROTAS_DONO, ROTAS_EQUIPE_CRM); // vendas do site e do PAY passam pelo SOLUTION para a meta da equipe (VS-29-dez)
import { instalarAppCliente27, rotaPermitida, avisarCartoesVencendo, APP_CLIENTE_VERSAO } from './app-cliente-27dez.js';
instalarAppCliente27(ROTAS_CLIENTE, ROTAS_DONO); // 27/12: cartão sem susto, financeiro, digital/rosto e ajuda na falha de pagamento
import { baixar, conferirAsaas, gerarMes, regua } from './faturas.js';
import { sincronizar, integracaoEntrada } from './integracoes.js';
import { PAGO, formaAsaas, STATUS_NOME } from './asaas.js';
import { webhookNota, conferirNotasPendentes } from './notas.js';
import { webhookPixAuto, pagamentoSemReferencia, debitosAutomaticos } from './pagamentos.js';

function carregarEnv(e) {
  globalThis.process = globalThis.process || { env: {} };
  globalThis.process.env = globalThis.process.env || {};
  for (const [k, v] of Object.entries(e || {})) if (typeof v === 'string') globalThis.process.env[k] = v;
  globalThis.__ligacoes = e || {}; // Service Bindings (ex.: NEXUMCELL → Worker nexumcell-servidor da mesma conta)
}

async function webhookAsaas(req) {
  const tk = env('ASAAS_WEBHOOK_TOKEN');
  if (!tk || req.headers.get('asaas-access-token') !== tk) return json({ erro: 'token inválido' }, 401);
  const corpo = await req.json().catch(() => ({})), { event, payment } = corpo;
  if (/^PIX_AUTOMATIC/.test(String(event || ''))) return json(await webhookPixAuto(event, corpo)); // autorização do Pix Automático
  if (/^INVOICE_/.test(String(event || ''))) return json(await webhookNota(corpo.invoice)); // nota fiscal (NFS-e)
  const ref = String(payment?.externalReference || '');
  if (!ref.startsWith('npay:')) {
    // 1º pagamento do Pix Automático (QR da autorização) não tem a nossa referência
    if (['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'].includes(event) && payment) return json(await pagamentoSemReferencia(payment));
    return json({ ok: true, ignorado: true }); // cobranças dos outros sistemas
  }
  const id = ref.slice(5), fr = C.faturas().doc(id), f = (await fr.get()).data();
  if (!f) return json({ ok: true, semFatura: true });
  if (['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH'].includes(event) || PAGO.includes(payment.status)) {
    await baixar(id, { valorPago: payment.value, forma: formaAsaas(payment), data: payment.paymentDate || payment.clientPaymentDate || hoje(), asaasStatus: payment.status });
  } else if (f.asaas?.id === payment.id) {
    await fr.set({ asaas: { ...f.asaas, status: payment.status, statusNome: STATUS_NOME[payment.status] || payment.status } }, { merge: true });
  }
  return json({ ok: true });
}

async function rotinas(forcar = false) {
  const r = {}, est = (await C.estado().get()).data() || {}, cfg = await config(true);
  r.asaas = await conferirAsaas().catch((e) => ({ erro: e.message }));
  r.notas = await conferirNotasPendentes().catch((e) => ({ erro: e.message }));
  r.exclusoes = await continuarExclusoes().catch((e) => ({ erro: e.message }));
  r.licencasFidelidade = await licencasPendentes().catch((e) => ({ erro: e.message }));
  r.rst = await sincronizarRst().catch((e) => ({ erro: e.message }));
  r.vendas = await coletarVendas({ forcar: true }).catch((e) => ({ erro: e.message }));
  r.resumoSemanal = await resumosSemanais().catch((e) => ({ erro: e.message }));
  r.linhaTempo = await fotografarContratos().catch((e) => ({ erro: e.message }));
  r.contador = await contadorMensal().catch((e) => ({ erro: e.message }));
  if (forcar || agora() - (est.sincronizadoEm || 0) > 55 * 60e3) r.sincronizacao = await sincronizar().catch((e) => ({ erro: e.message }));
  if (forcar || (horaBrt() >= (cfg.regua.hora ?? 9) && est.reguaDia !== hoje())) {
    await C.estado().set({ reguaDia: hoje() }, { merge: true });
    const comp = competencia();
    r.mensalidades = await gerarMes(comp, 'Rotina automática', true).catch((e) => ({ erro: e.message }));
    r.proximoMes = await gerarMes(addMeses(comp, 1), 'Rotina automática', true).catch((e) => ({ erro: e.message }));
    r.regua = await regua().catch((e) => ({ erro: e.message }));
    r.lembreteExtra = await lembreteExtraAtrasadores().catch((e) => ({ erro: e.message }));
    r.debitos = await debitosAutomaticos().catch((e) => ({ erro: e.message }));
    r.cartoesVencendo = await avisarCartoesVencendo().catch((e) => ({ erro: e.message }));
    r.conferencia = await conferenciaAsaas({ dias: 7, avisar: true }).then((c) => ({ diferencas: c.itens?.length || 0 })).catch((e) => ({ erro: e.message }));
    await C.estado().set({ reguaEm: agora(), regua: r.regua }, { merge: true });
  }
  return r;
}

export default {
  async fetch(request, ambiente, ctx) {
    carregarEnv(ambiente);
    const url = new URL(request.url), p = url.pathname.replace(/\/+$/, '');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method === 'GET' && (p === '' || p === '/api' || p === '/saude')) return json({ ok: true, servidor: 'NEXUM PAY', versao: '1.2.5', falhas: FALHAS_VERSAO, cancelamento: 'CN-20-dez', precos: 'P-20-dez', crmDocs: 'DOC-21-dez', notaServico: 'NS-21-dez', fidelidade: 'FID-21-dez', clienteOuro: 'OURO-21-dez', ofertas: 'OF-23-dez', pedidos: VERSAO_PEDIDOS, solution: SOL_VERSAO, rst: RST_VERSAO, vendas: VENDAS_VERSAO, seguranca: 'SEG-27-dez', conferencia: 'CONF-22-dez', resumoRh: 'RES-22-dez', extrasApp: EXTRAS_VERSAO, appCliente: APP_CLIENTE_VERSAO, ia: iaSituacao() });
    if (request.method === 'GET' && p === '/api/status') { const mt = (await config()).manutencao.NEXUM_PAY; return json({ ok: true, manutencao: mt.ativo ? { ativo: true, mensagem: mt.mensagem, previsao: mt.previsao } : { ativo: false } }); }
    try {
      if (p === '/webhook/asaas' && request.method === 'POST') return await webhookAsaas(request);
      if (p === '/integracao' && request.method === 'POST') return json(await integracaoEntrada(request));
      if (request.method !== 'POST') throw erro('Use POST.', 405);
      const d = await request.json().catch(() => ({})) || {};
      let m;
      if ((m = /^\/api\/dono\/(\w+)$/.exec(p))) {
        const fn = m[1] === 'rotinas' ? () => rotinas(true) : ROTAS_DONO[m[1]]; if (!fn) throw erro('Rota não existe.', 404);
        const eu = await exigirDono(request, m[1]);
        // grava o endereço deste servidor em plataforma/publico (o app dos clientes lê dali), pelo próprio servidor
        if (m[1] === 'eu') { const pub = db.collection('plataforma').doc('publico'), atual = (await pub.get()).data() || {}; if (atual.payUrl !== url.origin) await pub.set({ payUrl: url.origin }, { merge: true }); }
        return json(await fn(d, request, eu));
      }
      // NEXUM RH: o administrador da empresa vê a matrícula e a senha de primeiro acesso (login do NEXUM RH)
      // NEXUM RH: link de acesso temporário (uso único, 1 hora) aprovado pela proprietária no Painel do Dono
      if (p === '/api/rh/acessoTemp') return json(await usarAcessoTemp(request, d));
      if (p === '/api/rh/acessoPay') return json(await acessoParaRh((request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), auth));
      // NEXUM RH: aviso da mensalidade na tela inicial (5 dias antes do vencimento) e campanha de pontualidade
      if (p === '/api/rh/mensalidade') return json(await mensalidadeRh((request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), auth));
      // NEXUM RH: o administrador vê a multa e cancela o contrato dentro do RH
      // NEXUM RH: resumo semanal por e-mail (prévia, enviar agora, ligar/desligar e e-mails)
      if (p === '/api/rh/resumoSemanal') return json(await resumoParaRh((request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), auth, d));
      if (p === '/api/rh/cancelamento') return json(await cancelamentoRh((request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), auth, d, request));
      if (p === '/api/status') { const mt = (await config()).manutencao.NEXUM_PAY; return json({ ok: true, manutencao: mt.ativo ? { ativo: true, mensagem: mt.mensagem, previsao: mt.previsao } : { ativo: false } }); }
      if ((m = /^\/api\/(\w+)$/.exec(p)) && (await config()).manutencao.NEXUM_PAY.ativo) { const mt = (await config()).manutencao.NEXUM_PAY; throw erro(mt.mensagem || 'O Nexum Pay está em manutenção. Volte em instantes.', 503, 'manutencao'); }
      if ((m = /^\/api\/(\w+)$/.exec(p))) { const fn = ROTAS_CLIENTE[m[1]]; if (!fn) throw erro('Rota não existe.', 404); if (!(await rotaPermitida(m[1], request))) throw erro('O acesso do financeiro é para ver e pagar as faturas. Para isto, fale com o responsável da empresa.', 403, 'papel'); return json(await fn(d, request)); }
      throw erro('Rota não existe.', 404);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(p, e);
      return json({ erro: status >= 500 && !e.status ? 'Erro interno. Tente de novo.' : e.message, codigo: e.codigo || null, ...(e.ajuda ? { ajuda: e.ajuda, avisado: !!e.avisado } : {}) }, status);
    }
  },
  async scheduled(evento, ambiente, ctx) {
    carregarEnv(ambiente);
    ctx.waitUntil(rotinas().then((r) => console.log('rotinas', JSON.stringify(r))).catch((e) => console.error('rotinas', e)));
  },
};
export { registrar };
