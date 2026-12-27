/* ============================================================ NEXUM PAY · visual do quadro "Ofertas da NEXUM" (27/12/2026)
   Pedido da Wevellen: o quadro ficou com fundo azul-marinho e o título escuro, quase invisível, destoando do Início claro.
   Agora o quadro usa as cores do tema do app (claro ou escuro): cartão branco, título e nome da oferta bem visíveis,
   preço, desconto e validade em etiquetas, mensagem com "Ler tudo", botão "Abrir a oferta" e o X de esconder.
   Só aparência: o que a oferta faz, os valores e quando ela aparece continuam no ofertas-app-23dez.js.
   Para voltar: tirar a linha <script src="ofertas-visual-27dez.js"> do index.html. */
'use strict';
(function () {
  const svg = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    tag: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12.6V5a1.5 1.5 0 0 1 1.5-1.5h7.6a1.5 1.5 0 0 1 1 .44l7 7a1.5 1.5 0 0 1 0 2.12l-7.6 7.6a1.5 1.5 0 0 1-2.12 0l-7-7a1.5 1.5 0 0 1-.38-1.06z"/><circle cx="8.3" cy="8.3" r="1.4"/></svg>',
    preco: svg('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v5M18 9.5v5"/>'),
    desc: svg('<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.2"/><circle cx="17" cy="17" r="2.2"/>'),
    val: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    meses: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')
  };
  const st = document.createElement('style');
  st.textContent = `
html.pv .of-pay{margin:18px 0;padding:20px 22px;border-radius:var(--r,20px);background:var(--sup);border:1px solid var(--borda);box-shadow:var(--sombraP);color:var(--txt)}
html.pv .of-pay .of-h{display:flex;align-items:center;gap:12px;margin-bottom:14px}
html.pv .of-pay .of-h .ofv-ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--azulSu);color:var(--azul);flex:none}
html.pv .of-pay .of-h h3{margin:0;font-size:16.5px;font-weight:700;color:var(--txt);letter-spacing:-.005em}
html.pv .of-pay .of-h small{color:var(--mut);font-size:12.5px;margin-top:2px}
html.pv .of-pay .of-h .n{background:var(--azulSu);color:var(--azulTx)}
html.pv .of-it{grid-template-columns:48px 1fr;gap:14px;padding:16px 18px 16px 20px;border-radius:16px;background:var(--sup2);border:1px solid var(--borda);overflow:hidden}
html.pv .of-it::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--azul)}
html.pv .of-it.upgrade::before{background:#10B981}html.pv .of-it.fidelidade::before{background:#F59E0B}
html.pv .of-it+.of-it{margin-top:12px}
html.pv .of-it .ic{width:48px;height:48px;border-radius:14px;box-shadow:0 6px 16px #0B153024}
html.pv .of-it .tp{color:var(--azulTx);font-size:11.5px;letter-spacing:.06em}
html.pv .of-it.upgrade .tp{color:#059669}html.pv .of-it.fidelidade .tp{color:#B45309}
html.pv:not(.claro) .of-it.upgrade .tp{color:#6EE7B7}html.pv:not(.claro) .of-it.fidelidade .tp{color:#FCD34D}
html.pv .of-it .tp .novo{background:var(--okBg);color:var(--okTx);font-size:11px;padding:2px 8px;vertical-align:1px}
html.pv .of-it h4{margin:4px 40px 2px 0;font-size:17px;line-height:1.3;font-weight:700;color:var(--txt)}
html.pv .of-it .emp{color:var(--mut)}
html.pv .of-it .vl{gap:8px;margin:12px 0;font-size:13px;color:var(--mut)}
html.pv .of-it .vl span{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:99px;background:var(--sup);border:1px solid var(--borda);line-height:1.2}
html.pv .of-it .vl span svg{flex:none;color:var(--mut2)}
html.pv .of-it .vl b{color:var(--txt);font-size:14.5px}
html.pv .of-it .vl s{color:var(--mut2);font-size:12.5px}
html.pv .of-it .vl .ofv-desc{background:var(--okBg);border-color:transparent;color:var(--okTx);font-weight:600}
html.pv .of-it .vl .ofv-desc svg{color:var(--okTx)}
html.pv .of-it .tx{color:var(--mut);font-size:13.5px;line-height:1.55;max-height:4.65em}
html.pv .of-it .tx.ofv-corta:not(.aberto){-webkit-mask-image:linear-gradient(#000 55%,transparent);mask-image:linear-gradient(#000 55%,transparent)}
html.pv .of-it .tx.aberto{max-height:none}
html.pv .of-it .mais{color:var(--azulTx);font-weight:600;font-size:13px;padding:6px 0 0;cursor:pointer}
html.pv .of-it .ac{margin-top:14px}
html.pv .of-it .ac .bt{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;font-size:14px}
html.pv .of-it .x{top:12px;right:12px;width:32px;height:32px;color:var(--mut2);cursor:pointer}
html.pv .of-it .x:hover{background:var(--sup3);color:var(--txt)}
html.pv .of-it .sem{color:var(--mut)}
@media(max-width:560px){
  html.pv .of-pay{padding:16px;margin:14px 0}
  html.pv .of-pay .of-h .ofv-ic{width:36px;height:36px}
  html.pv .of-it{grid-template-columns:1fr;gap:10px;padding:14px 14px 14px 16px}
  html.pv .of-it .ic{width:40px;height:40px;border-radius:12px}
  html.pv .of-it h4{font-size:16px;margin-right:30px}
  html.pv .of-it .ac .bt{flex:1;justify-content:center}
}
`;
  document.head.appendChild(st);

  function enfeitar(box) {
    if (box.dataset.ofv) return; box.dataset.ofv = '1';
    const h = box.querySelector('.of-h');
    if (h && !h.querySelector('.ofv-ic')) h.insertAdjacentHTML('afterbegin', `<span class="ofv-ic">${IC.tag}</span>`);
    box.querySelectorAll('.of-it').forEach((it) => {
      it.querySelectorAll('.vl span').forEach((sp) => {
        const t = sp.textContent.toLowerCase();
        const k = /desconto/.test(t) ? 'desc' : /vale até/.test(t) ? 'val' : /mensalidade/.test(t) ? 'preco' : /meses/.test(t) ? 'meses' : '';
        if (k) { sp.classList.add('ofv-' + k); sp.insertAdjacentHTML('afterbegin', IC[k]); }
      });
      const tx = it.querySelector('.tx'); if (tx && tx.nextElementSibling && tx.nextElementSibling.matches('.mais')) tx.classList.add('ofv-corta');
    });
  }
  const ver = () => document.querySelectorAll('.of-pay:not([data-ofv])').forEach(enfeitar);
  new MutationObserver(ver).observe(document.documentElement, { childList: true, subtree: true });
  ver();
})();
