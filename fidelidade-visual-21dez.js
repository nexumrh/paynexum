/* ============================================================ NEXUM PAY · assinatura do Plano Fidelidade com visual de alto padrão (21/12/2026)
   Só muda a aparência da tela de adesão: o contrato fica numa folha grande e legível, com leitura em tela cheia,
   indicador de leitura e impressão; os dados de quem assina e a assinatura ficam em etapas numeradas.
   Não muda preços, textos do contrato, validações nem a chamada ao servidor (abrirFidelidade continua o mesmo).
   Para voltar como era: tirar a linha <script src="fidelidade-visual-21dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof abrirFidelidade !== 'function') return;
  const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    expandir: ic('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
    imprimir: ic('<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>'),
    doc: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 12.5h7M8.5 16h7M8.5 9h3"/>'),
    cadeado: ic('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    fechar: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
    check: ic('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  };
  const st = document.createElement('style');
  st.id = 'fidelidade-visual-21dez';
  st.textContent = `
.fundo-m .folha.fv{max-width:760px;width:100%}
.fv .fid-t{display:flex;align-items:center;gap:10px;font-size:15px;margin:22px 0 10px;letter-spacing:.01em}
.fv .fid-t .n{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font:700 12.5px Poppins,Inter,sans-serif;background:#1663F0;color:#fff;flex:none}
.fv-doc{border-radius:16px;overflow:hidden;border:1px solid #2A4A92;box-shadow:0 18px 50px #00000059;background:#fff}
.fv-doc-cab{display:flex;align-items:center;gap:12px;padding:12px 14px;background:linear-gradient(135deg,#061A4A,#0B2A6F);color:#fff}
.fv-doc-cab img{height:20px;display:block}
.fv-doc-cab .t{flex:1;min-width:0}.fv-doc-cab .t b{display:block;font-size:13.5px;letter-spacing:.02em}.fv-doc-cab .t small{display:block;color:#AFC4EE;font-size:11.5px}
.fv-doc-cab button{display:inline-flex;align-items:center;gap:6px;background:#ffffff14;border:1px solid #ffffff2e;color:#fff;border-radius:10px;padding:7px 10px;font:600 12.5px Inter,sans-serif;cursor:pointer}
.fv-doc-cab button:hover{background:#ffffff26}.fv-doc-cab button svg{width:15px;height:15px}
.fv-papel{background:#EEF1F6;padding:16px}
.fv .contrato.fv-folha{max-height:min(460px,56vh);background:#fff;border-radius:6px;box-shadow:0 1px 3px #0F172A1f,0 8px 24px #0F172A14;padding:28px 30px;font:14px/1.7 Georgia,'Times New Roman',serif;color:#111827}
.fv .contrato.fv-folha h2{font:700 15px Arial,Helvetica,sans-serif;letter-spacing:.03em}
.fv .contrato.fv-folha p{margin:0 0 10px;text-align:justify}
.fv-ler{display:flex;align-items:center;gap:10px;padding:10px 16px;background:#fff;border-top:1px solid #E2E8F0;color:#475569;font-size:12.5px}
.fv-ler .barra{flex:1;height:6px;border-radius:99px;background:#E2E8F0;overflow:hidden}.fv-ler .barra i{display:block;height:100%;width:0;background:linear-gradient(90deg,#1663F0,#22C55E);transition:width .2s}
.fv-ler b{color:#0F172A;font-weight:700;white-space:nowrap}.fv-ler.ok b{color:#15803D}
.fv-card{background:#071435;border:1px solid #1D3A80;border-radius:16px;padding:16px}
.fv-card .campo{margin-bottom:10px}
.fv .assin{border:1.5px dashed #94A3B8;border-radius:14px}.fv .assin canvas{height:170px}
.fv-garantia{display:flex;gap:10px;align-items:flex-start;margin-top:12px;color:#B9CBEA;font-size:12.5px;line-height:1.5}.fv-garantia svg{width:18px;height:18px;flex:none;color:#86EFAC;margin-top:1px}
.fv #fAss{margin-top:4px;font-size:15.5px;padding:15px}
html.pv .fv-card{background:var(--sup2);border-color:var(--borda)}
html.pv .fv-garantia{color:var(--mut)}
/* leitura em tela cheia */
.fv-tela{position:fixed;inset:0;z-index:120;background:#0B1220E6;backdrop-filter:blur(6px);display:flex;flex-direction:column}
.fv-tela .fv-bar{display:flex;align-items:center;gap:12px;padding:12px 18px;background:linear-gradient(135deg,#061A4A,#0B2A6F);color:#fff}
.fv-tela .fv-bar{flex-wrap:nowrap}.fv-tela .fv-bar img{height:22px;flex:none}.fv-tela .fv-bar b{flex:1;min-width:0;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fv-tela .fv-bar button,.fv-doc-cab button{flex:none;width:auto;margin:0}
.fv-tela .pag .ct{text-align:center;color:#64748B;font:12px/1.4 Arial,Helvetica,sans-serif;margin:0 0 14px}
.fv-tela .fv-bar button{display:inline-flex;align-items:center;gap:6px;background:#ffffff14;border:1px solid #ffffff2e;color:#fff;border-radius:10px;padding:8px 12px;font:600 13px Inter,sans-serif;cursor:pointer}.fv-tela .fv-bar button svg{width:16px;height:16px}
.fv-tela .rolo{flex:1;overflow:auto;padding:28px 16px}
.fv-tela .pag{max-width:780px;margin:0 auto;background:#fff;color:#111827;border-radius:6px;box-shadow:0 20px 60px #0008;padding:56px 64px;font:15px/1.75 Georgia,'Times New Roman',serif}
.fv-tela .pag h2{font:700 16px Arial,Helvetica,sans-serif;text-align:center;letter-spacing:.03em}.fv-tela .pag p{text-align:justify}
@media (max-width:640px){.fv .contrato.fv-folha{padding:18px 16px;font-size:13.5px}.fv-papel{padding:10px}.fv-doc-cab .t small{display:none}.fv-doc-cab button span{display:none}.fv-tela .pag{padding:28px 20px;font-size:14px}.fv-tela .fv-bar b{display:none}.fv-tela .fv-bar{justify-content:space-between}}
`;
  document.head.appendChild(st);

  const logo = () => new URL('email-logo.png', location.href).href;
  function imprimir(html) {
    const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'; document.body.appendChild(fr);
    const d = fr.contentWindow.document;
    d.open(); d.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Contrato do Plano Fidelidade</title><style>@page{size:A4;margin:18mm 18mm}body{font:11.5pt/1.6 Georgia,'Times New Roman',serif;color:#000;margin:0}h2{font:700 12.5pt Arial,Helvetica,sans-serif;text-align:center}p{text-align:justify}.ct{text-align:center;color:#444;font-size:9.5pt}</style></head><body>${html}</body></html>`); d.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast('Não foi possível abrir a impressão.'); } setTimeout(() => fr.remove(), 60000); }, 300);
  }
  function telaCheia(m) {
    const ct = m.querySelector('#fidCt'); if (!ct) return;
    const t = document.createElement('div'); t.className = 'fv-tela'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Contrato do Plano Fidelidade');
    t.innerHTML = `<div class="fv-bar"><img src="${logo()}" alt="NEXUM"><b>Contrato de adesão ao Plano Fidelidade</b><button data-im>${IC.imprimir}<span>Imprimir</span></button><button data-fe>${IC.check}<span>Voltar e assinar</span></button></div><div class="rolo"><div class="pag">${ct.innerHTML}</div></div>`;
    document.body.appendChild(t);
    t.querySelector('[data-fe]').onclick = () => t.remove();
    t.querySelector('[data-im]').onclick = () => imprimir(ct.innerHTML);
    const rolo = t.querySelector('.rolo'); rolo.onscroll = () => { if (rolo.scrollTop + rolo.clientHeight >= rolo.scrollHeight - 40) marcarLido(m, 100); };
  }
  function marcarLido(m, pct) {
    const l = m.querySelector('.fv-ler'); if (!l) return;
    const ant = +l.dataset.p || 0, p = Math.max(ant, Math.min(100, Math.round(pct))); l.dataset.p = p;
    l.querySelector('i').style.width = p + '%'; l.classList.toggle('ok', p >= 98);
    l.querySelector('b').textContent = p >= 98 ? 'Contrato lido até o fim' : `Você leu ${p}% do contrato`;
  }

  function melhorar(m) {
    if (!m || m.querySelector('.fv-doc')) return;
    const ct = m.querySelector('#fidCt'); if (!ct) return;
    m.querySelector('.folha')?.classList.add('fv');
    // etapas numeradas
    const ts = [...m.querySelectorAll('h4.fid-t')];
    ts.forEach((h, i) => { h.innerHTML = `<span class="n">${i + 1}</span>${i === 0 ? 'Leia o contrato' : i === 1 ? 'Quem assina pela empresa' : h.textContent}`; });
    // contrato como documento
    ct.classList.add('fv-folha');
    const doc = document.createElement('div'); doc.className = 'fv-doc';
    doc.innerHTML = `<div class="fv-doc-cab"><img src="${logo()}" alt="NEXUM"><div class="t"><b>Contrato de adesão · Plano Fidelidade</b><small>Termo aditivo ao contrato de uso, com a sua mensalidade com desconto</small></div><button type="button" data-cheia>${IC.expandir}<span>Tela cheia</span></button><button type="button" data-imp>${IC.imprimir}<span>Imprimir</span></button></div><div class="fv-papel"></div><div class="fv-ler"><span class="barra"><i></i></span><b>Você leu 0% do contrato</b></div>`;
    ct.parentNode.insertBefore(doc, ct); doc.querySelector('.fv-papel').appendChild(ct);
    doc.querySelector('[data-cheia]').onclick = () => telaCheia(m);
    doc.querySelector('[data-imp]').onclick = () => imprimir(ct.innerHTML);
    const ler = () => { const max = ct.scrollHeight - ct.clientHeight; marcarLido(m, max <= 4 ? 100 : (ct.scrollTop / max) * 100); };
    ct.addEventListener('scroll', ler, { passive: true }); requestAnimationFrame(ler);
    // dados e assinatura num cartão
    const nome = m.querySelector('#fNome')?.closest('.campo'), btn = m.querySelector('#fAss');
    if (nome && btn) {
      const card = document.createElement('div'); card.className = 'fv-card';
      nome.parentNode.insertBefore(card, nome);
      let el = nome; const mover = [];
      while (el && el !== btn) { if (el.matches('h4.fid-t')) { const h = el; el = el.nextElementSibling; card.insertAdjacentElement('beforebegin', h); continue; } mover.push(el); el = el.nextElementSibling; }
      mover.forEach((x) => card.appendChild(x));
      // a assinatura vira a etapa 3, dentro do cartão
      const assin = card.querySelector('.assin');
      if (assin) assin.insertAdjacentHTML('beforebegin', '<h4 class="fid-t" style="margin-top:14px"><span class="n">3</span>Assine no quadro</h4>');
      card.appendChild(btn);
      btn.insertAdjacentHTML('afterend', `<div class="fv-garantia">${IC.cadeado}<span>Assinatura eletrônica com data, hora, IP e aparelho registrados, válida nos termos da MP 2.200-2/2001.</span></div>`);
    }
    // o contrato muda quando troca o plano: volta o indicador para o começo
    new MutationObserver(() => { const l = m.querySelector('.fv-ler'); if (l) { l.dataset.p = 0; } ct.scrollTop = 0; requestAnimationFrame(ler); }).observe(ct, { childList: true });
  }

  const _abrir = abrirFidelidade;
  abrirFidelidade = async function () {
    const v = await _abrir.apply(this, arguments);
    const m = [...document.querySelectorAll('.fundo-m')].reverse().find((x) => x.querySelector('#fidCt'));
    melhorar(m);
    return v;
  };
})();
