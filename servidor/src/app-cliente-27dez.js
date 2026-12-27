// NEXUM PAY — novidades do app do cliente de 27/12/2026 (liga tudo num lugar só).
//   · cartão sem susto (cartao-aviso.js): rota avisosPagamento + aviso por e-mail na rotina diária;
//   · acesso do financeiro (financeiro.js): login pelo e-mail, rota financeiros, lista ROTAS_FINANCEIRO;
//   · digital ou rosto (passkey.js): rotas wa*;
//   · falha no pagamento vira ajuda (falha-ajuda.js): pagar/pagarCartao/cartaoSalvar devolvem o código de ajuda e avisam a equipe
//     (o registro em pay_falhas e o Portal do Dono são do falhas.js).
import { exigirCliente } from './base.js';
import { grupoCnpj } from './cliente.js';
import { avisosPagamento, avisarCartoesVencendo, situacaoCartao } from './cartao-aviso.js';
import { instalarFinanceiro, rotaPermitida, ROTAS_FINANCEIRO } from './financeiro.js';
import { ROTAS_PASSKEY } from './passkey.js';
import { comAjuda } from './falha-ajuda.js';

export const APP_CLIENTE_VERSAO = 'APP-27-dez';

export function instalarAppCliente27(ROTAS_CLIENTE, ROTAS_DONO) {
  instalarFinanceiro(ROTAS_CLIENTE);
  Object.assign(ROTAS_CLIENTE, ROTAS_PASSKEY);
  ROTAS_CLIENTE.avisosPagamento = async (d, req) => { const c = await exigirCliente(req); return avisosPagamento((await grupoCnpj(c)).map((x, i) => (i === 0 ? { ...x, _login: true } : x))); };
  // "Pagamento": junta a situação da validade do cartão salvo
  const pag = ROTAS_CLIENTE.pagamentos;
  if (pag) ROTAS_CLIENTE.pagamentos = async (d, req) => { const r = await pag(d, req); return r?.cartao ? { ...r, cartaoValidade: situacaoCartao({ ...r.cartao, token: 'x' }) } : r; };
  // falhas de pagamento: PIX/boleto (pagar), cartão (pagarCartao) e validação do cartão no Asaas (cartaoSalvar)
  if (ROTAS_CLIENTE.pagar) ROTAS_CLIENTE.pagar = comAjuda(ROTAS_CLIENTE.pagar, 'PIX');
  if (ROTAS_CLIENTE.pagarCartao) ROTAS_CLIENTE.pagarCartao = comAjuda(ROTAS_CLIENTE.pagarCartao, 'CARTAO');
  if (ROTAS_CLIENTE.cartaoSalvar) ROTAS_CLIENTE.cartaoSalvar = comAjuda(ROTAS_CLIENTE.cartaoSalvar, 'CARTAO');
}
export { rotaPermitida, avisarCartoesVencendo, ROTAS_FINANCEIRO };
