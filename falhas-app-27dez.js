/* NEXUM PAY · app do cliente · falhas de pagamento sem internet (27/12/2026)
   Quando o PIX, o boleto ou o cartão não chegam ao servidor (sem internet, tempo esgotado), guarda o erro no aparelho e
   conta ao Nexum Pay assim que a conexão voltar, para aparecer no Portal do Dono > Financeiro > Falhas de pagamento.
   Os erros que chegam ao servidor ele mesmo grava. Nada muda no que o cliente vê.
   Para voltar: tirar a linha <script src="falhas-app-27dez.js"> do index.html. */
(function () {
  'use strict';
  if (typeof api !== 'function' || typeof S !== 'object') return;
  const K = 'npay:falhas', ROTAS = { pagar: 'PIX_BOLETO', pagarCartao: 'CARTAO', cartaoSalvar: 'CARTAO', debitoAutomatico: 'DEBITO', pixAutoAtivar: 'PIX' };
  const ler = () => { try { return JSON.parse(localStorage.getItem(K) || '[]'); } catch (e) { return []; } };
  const gravar = (l) => { try { localStorage.setItem(K, JSON.stringify(l.slice(-10))); } catch (e) { } };
  const _api = api;
  let enviando = false;
  async function enviar() {
    if (enviando || !S.token || !navigator.onLine) return; const l = ler(); if (!l.length) return;
    enviando = true;
    try {
      while (l.length) {
        try { await _api('falhaApp', l[0]); } catch (e) { if (!e.status) break; /* servidor antigo (404) ou recusa: descarta */ }
        l.shift(); gravar(l);
      }
    } finally { enviando = false; }
  }
  api = async function (rota, d = {}) {
    try { const r = await _api(rota, d); if (ROTAS[rota]) setTimeout(enviar, 500); return r; }
    catch (e) {
      if (!e.status && ROTAS[rota]) {
        const tipo = rota === 'debitoAutomatico' ? (String(d?.modo || '').toUpperCase() === 'PIX' ? 'PIX' : 'CARTAO') : ROTAS[rota];
        gravar([...ler(), { tipo, rota, categoria: 'REDE', mensagem: (navigator.onLine ? 'Tempo esgotado ou servidor fora do ar' : 'Aparelho sem internet') + ' ao ' + ({ pagar: 'abrir o PIX ou o boleto', pagarCartao: 'pagar no cartão', cartaoSalvar: 'salvar o cartão', debitoAutomatico: 'ligar o débito automático', pixAutoAtivar: 'ativar o Pix Automático' }[rota]), fatura: String(d?.id || ''), em: Date.now() }]);
      }
      throw e;
    }
  };
  window.addEventListener('online', () => setTimeout(enviar, 1500));
  setTimeout(enviar, 4000);
})();
