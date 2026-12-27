/* ============================================================ NEXUM PAY · seções novas do Perfil (27/12/2026)
   Base comum para Indique e ganhe, Pacote do contador e Linha do tempo do contrato: cada um registra a sua seção
   com NPX.secao({ k, nome, ic, desenhar(el) }) e aparece como um botão a mais no menu do Perfil.
   Para voltar: tirar esta linha e as linhas indique-27dez.js, contador-27dez.js e linha-tempo-27dez.js do index.html. */
'use strict';
(function () {
  if (typeof pgPerfil !== 'function' || window.NPX) return;
  const NPX = window.NPX = { secoes: [], teste: () => typeof TOKEN_TESTE !== 'undefined' && S.token === TOKEN_TESTE };
  NPX.svg = (d, w = 18) => `<svg class="ico" viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  NPX.secao = (s) => { if (!NPX.secoes.some((x) => x.k === s.k)) NPX.secoes.push(s); };
  /** Abre uma seção do Perfil (usado pelos atalhos do Início). */
  NPX.abrir = (k) => { S.perfilSec = k; S.aba = 'perfil'; render(); };
  NPX.erroRota = (e) => (e && (e.status === 404 || /Rota não existe/i.test(e.message)) ? 'Esta função ainda não está ligada no servidor do Nexum Pay. A NEXUM está atualizando: tente de novo mais tarde.' : (e && e.message) || 'Não foi possível carregar agora.');
  const st = document.createElement('style');
  st.textContent = `
.npx-card{margin-bottom:14px}.npx-card h3{display:flex;align-items:center;gap:8px}.npx-card h3 .ico{color:var(--azul)}
.npx-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}.npx-kpis div{padding:12px;border-radius:14px;background:var(--sup2,#0C1D48);border:1px solid var(--borda,#1E3570)}
.npx-kpis small{display:block;font-size:12px;color:var(--mut)}.npx-kpis b{font-size:19px}
.npx-lista{display:flex;flex-direction:column;gap:8px;margin-top:10px}.npx-it{display:flex;align-items:center;gap:12px;padding:12px;border-radius:14px;background:var(--sup2,#0C1D48);border:1px solid var(--borda,#1E3570)}
.npx-it .m{flex:1;min-width:0}.npx-it .m b{display:block;font-size:14.5px}.npx-it .m small{color:var(--mut);font-size:12.5px}
.npx-chip{font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:99px;background:#1F7BFF26;color:#8EC2FF;white-space:nowrap}.npx-chip.ok{background:#16A34A26;color:#4ADE80}.npx-chip.warn{background:#F59E0B26;color:#FBBF24}.npx-chip.off{background:#64748B26;color:var(--mut)}
html.pv.claro .npx-chip{color:#1663F0}html.pv.claro .npx-chip.ok{color:#15803D}html.pv.claro .npx-chip.warn{color:#B45309}
.npx-linha{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}.npx-link{flex:1;min-width:200px;padding:12px 14px;border-radius:12px;background:var(--sup3,#0A1A49);border:1px dashed var(--borda2,#2A4A92);font-family:ui-monospace,Menlo,monospace;font-size:13px;word-break:break-all}
.npx-sel{padding:11px 12px;border-radius:12px;background:var(--sup2,#0C1D48);border:1px solid var(--borda,#1E3570);color:var(--txt,#fff);font-size:14px}
.npx-vazio{padding:18px;text-align:center;color:var(--mut);font-size:13.5px}
@media(max-width:560px){.npx-kpis{grid-template-columns:1fr 1fr}.npx-kpis div:last-child{grid-column:1/-1}}`;
  document.head.appendChild(st);

  const _pgPerfil = pgPerfil;
  pgPerfil = function () {
    const sec = S.perfilSec, minha = NPX.secoes.find((x) => x.k === sec);
    const v = _pgPerfil.apply(this, arguments);
    const nav = $('#pg .pv-psec');
    if (!nav || !S.dados?.liberado) return v;
    nav.insertAdjacentHTML('beforeend', NPX.secoes.map((x) => `<button data-npx="${x.k}" class="${sec === x.k ? 'on' : ''}">${x.ic}${esc(x.nome)}</button>`).join(''));
    $$('[data-npx]', nav).forEach((b) => (b.onclick = () => { S.perfilSec = b.dataset.npx; pgPerfil(); }));
    if (minha) {
      $$('[data-ps]', nav).forEach((b) => b.classList.remove('on'));
      const corpo = nav.nextElementSibling; if (!corpo) return v;
      const dica = corpo.querySelector(':scope > p.dica');
      corpo.innerHTML = '<div id="npxSec"></div>'; if (dica) corpo.appendChild(dica);
      try { minha.desenhar($('#npxSec')); } catch (e) { $('#npxSec').innerHTML = `<div class="msg">${esc(e.message)}</div>`; }
    }
    return v;
  };
})();
