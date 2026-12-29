/* ============================================================ NEXUM PAY · Aceitar a proposta no quadro "Ofertas da NEXUM" (29/12/2026)
   Pedido da Wevellen: "não tem a opção de aceitar a proposta nem no app e nem no link da proposta".
   Nas ofertas de upgrade e de proposta (link rh.nexumdp.com.br/proposta.html?t=...), o botão principal passa a ser
   "Aceitar a proposta": abre a proposta já no formulário de aceite (nome, CPF e confirmação). Ao lado fica "Ver a proposta".
   Depois que o cliente aceita, o quadro mostra "Você aceitou em ..." e que a equipe NEXUM está concluindo a mudança
   (quem mandou a oferta conclui no CRM: o plano muda e a venda conta na meta dessa pessoa).
   Lê só a proposta pública (propostasWeb/{código}, a mesma leitura da página da proposta). Nada a colar.
   Para voltar: tirar a linha <script src="ofertas-aceite-29dez.js"> do index.html. */
'use strict';
(function () {
  const FS = 'https://firestore.googleapis.com/v1/projects/nexum-30044/databases/(default)/documents/propostasWeb/', KEY = 'AIzaSyDdcLJdO2qnmiGsR1EsKFu-uJfs4FRNvA4';
  const RX = /^https:\/\/(rh|vendas)\.nexumdp\.com\.br\/proposta\.html\?t=([a-zA-Z0-9]{20,64})/;
  const svg = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { ok: svg('<path d="M20 6 9 17l-5-5"/>'), caneta: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'), olho: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), feito: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>' };
  const st = document.createElement('style');
  st.textContent = `
.of-it .ac .bt.oa29-ok{background:#16A34A;border-color:#16A34A;color:#fff}.of-it .ac .bt.oa29-ok:hover{background:#15803D}
.of-it .oa29-feito{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;background:var(--okBg,#DCFCE7);color:var(--okTx,#14532D);font-size:13.5px;line-height:1.45;width:100%}
.of-it .oa29-feito svg{flex:none;margin-top:1px}.of-it .oa29-feito b{display:block;font-size:14px}
`;
  document.head.appendChild(st);
  const cache = {};
  const val = (f) => (!f ? null : 'stringValue' in f ? f.stringValue : 'mapValue' in f ? Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, v]) => [k, val(v)])) : 'integerValue' in f ? +f.integerValue : 'doubleValue' in f ? f.doubleValue : 'booleanValue' in f ? f.booleanValue : null);
  const ler = (tok) => cache[tok] || (cache[tok] = fetch(FS + tok + '?key=' + KEY).then((r) => (r.ok ? r.json() : null)).then((j) => (j ? Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, val(v)])) : null)).catch(() => null));
  const dt = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); };
  const e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function ajustar(it) {
    if (it.dataset.oa29) return; const a = it.querySelector('.ac a.bt[href]'); if (!a) return;
    const m = RX.exec(a.getAttribute('href') || ''); if (!m) return;
    it.dataset.oa29 = '1';
    const tok = m[2], ver = `https://rh.nexumdp.com.br/proposta.html?t=${tok}`, ac = it.querySelector('.ac');
    const botoes = () => { ac.innerHTML = `<a class="bt oa29-ok" href="${e(ver)}#aceitar" target="_blank" rel="noopener">${IC.caneta} Aceitar a proposta</a><a class="bt sec" href="${e(ver)}" target="_blank" rel="noopener">${IC.olho} Ver a proposta</a>`; };
    botoes();
    ler(tok).then((p) => {
      if (!p) return;
      const v = Date.parse(String(p.validade || '').slice(0, 10) + 'T23:59:59-03:00');
      if (p.aceita && p.aceita.em) ac.innerHTML = `<div class="oa29-feito">${IC.feito}<div><b>Você aceitou em ${e(dt(p.aceita.em))}${p.aceita.nome ? ', por ' + e(p.aceita.nome) : ''}</b>A equipe NEXUM está concluindo a mudança do plano. O valor novo vem na próxima fatura.</div></div><a class="bt sec" href="${e(ver)}" target="_blank" rel="noopener">${IC.olho} Ver a proposta</a>`;
      else if (!isNaN(v) && v < Date.now()) ac.innerHTML = `<span class="sem">Esta oferta venceu em ${e(dt(p.validade.slice(0, 10) + 'T12:00:00-03:00'))}. Fale com a NEXUM pelo suporte para receber uma nova.</span>`;
    });
  }
  const ver = () => document.querySelectorAll('.of-pay .of-it:not([data-oa29])').forEach(ajustar);
  new MutationObserver(ver).observe(document.documentElement, { childList: true, subtree: true });
  ver();
})();
