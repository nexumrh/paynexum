/* ============================================================ NEXUM PAY · carnê com visual profissional (21/12/2026)
   Só muda a aparência do carnê na tela (Faturas > Carnê) e na impressão.
   A linha digitável, o código de barras e o QR Code do PIX continuam vindo do mesmo lugar e saem iguais:
   ldFmt(), barrasSvg() e a imagem do PIX do Asaas, sem recalcular nada.
   Para voltar como era: tirar a linha <script src="carne-pro-21dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof pgCarne !== 'function' || typeof imprimirCarne !== 'function' || typeof barrasSvg !== 'function' || typeof ldFmt !== 'function') return;

  /* ---------- ícones (sem emojis) ---------- */
  const ic = (d, w = 1.8) => `<svg class="cp-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    tesoura: ic('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>'),
    copiar: ic('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
    pix: ic('<path d="m12 3 4.5 4.5L12 12 7.5 7.5z"/><path d="m12 12 4.5 4.5L12 21l-4.5-4.5z"/><path d="M3 12l4.5-4.5L12 12l-4.5 4.5zM21 12l-4.5-4.5L12 12l4.5 4.5z"/>'),
    cal: ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    soma: ic('<path d="M4 7h16M4 12h16M4 17h10"/>'),
    lista: ic('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M7 4v16"/>'),
    relogio: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    alerta: ic('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
    ok: ic('<path d="M20 6 9 17l-5-5"/>'),
  };

  /* ---------- estilo da tela e da impressão ---------- */
  const st = document.createElement('style');
  st.id = 'carne-pro-21dez';
  st.textContent = `
.cp-ic{width:16px;height:16px;flex:none;vertical-align:-3px}
.cp-resumo{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:4px 0 16px}
.cp-resumo .card{display:flex;align-items:center;gap:12px;padding:14px 16px;margin:0}
.cp-resumo .card>span:first-child{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:#12306E;color:#8EC2FF;flex:none}
.cp-resumo .card>span:first-child .cp-ic{width:19px;height:19px}
.cp-resumo small{display:block;color:var(--mut);font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:.05em}
.cp-resumo b{display:block;font:700 17px Poppins,Inter,sans-serif}
html.claro .cp-resumo .card>span:first-child{background:#E5EEFF;color:#1663F0}
.cp-lam{display:grid;grid-template-columns:200px 22px minmax(0,1fr);background:#fff;color:#0F172A;border-radius:16px;overflow:hidden;margin:0 0 16px;box-shadow:0 10px 30px #00000038;border:1px solid #E2E8F0;position:relative}
.cp-lam::before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:linear-gradient(90deg,#0B2A6B,#1663F0 55%,#4FB2FF)}
.cp-lam .cp-canh{background:#F6F8FC;padding:18px 16px 14px;display:flex;flex-direction:column;gap:9px;font-size:12px}
.cp-lam .cp-corte{position:relative;background:linear-gradient(90deg,#F6F8FC 50%,#fff 50%)}
.cp-lam .cp-corte::before{content:"";position:absolute;top:12px;bottom:12px;left:50%;border-left:2px dashed #CBD5E1}
.cp-lam .cp-corte .cp-ic{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(90deg);color:#94A3B8;background:#fff;width:18px;height:18px;padding:1px 0}
.cp-l{display:block;font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#64748B;margin-bottom:1px}
.cp-v{font-weight:700;font-size:13.5px;color:#0F172A;overflow-wrap:anywhere}
.cp-v.g{font:700 18px Poppins,Inter,sans-serif}
.cp-canh .cp-tit{border-bottom:1px solid #E2E8F0;padding-bottom:8px}.cp-canh .cp-tit b{display:block}
.cp-canh .cp-tit b{font:700 15px Poppins,Inter,sans-serif}
.cp-st{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;align-self:flex-start}
.cp-st .cp-ic{width:13px;height:13px}
.cp-st.ok{background:#E7F0FF;color:#1E4FB8}.cp-st.hj{background:#FEF3C7;color:#92400E}.cp-st.at{background:#FEE2E2;color:#B91C1C}
.cp-aut{margin-top:auto;border-top:1px solid #CBD5E1;padding-top:4px;font-size:9px;color:#94A3B8;text-transform:uppercase;letter-spacing:.05em}
.cp-ficha{padding:16px 18px 14px 6px;min-width:0}
.cp-cab{display:flex;align-items:center;gap:12px;padding-bottom:10px;border-bottom:2px solid #0F172A}
.cp-marca{display:flex;align-items:center;gap:6px;flex:none;padding-right:12px;border-right:2px solid #0F172A}
.cp-marca img{height:20px;filter:brightness(0)}
.cp-marca b{font:700 13px Poppins,Inter,sans-serif;letter-spacing:.22em;color:#1663F0}
.cp-ld{flex:1;min-width:0;text-align:right;font:700 15px ui-monospace,Consolas,'Courier New',monospace;letter-spacing:.02em;color:#0F172A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-sem{flex:1;text-align:right;color:#B45309;font-weight:700;font-size:12.5px}
.cp-corpo{display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:0 14px}
.cp-instr{font-size:11.5px;color:#475569;margin-top:6px}.cp-instr b{color:#0F172A}
.cp-grade{display:grid;grid-template-columns:1.3fr 1fr .7fr 1fr;border-left:1px solid #CBD5E1}
.cp-grade>div{border-right:1px solid #CBD5E1;border-bottom:1px solid #CBD5E1;padding:6px 8px;min-width:0}
.cp-grade .s2{grid-column:span 2}.cp-grade .s3{grid-column:span 3}.cp-grade .s4{grid-column:span 4}
.cp-grade .dir{text-align:right;background:#F8FAFC}
.cp-grade .cp-v{font-size:12.5px}.cp-grade .dir .cp-v{font-size:14px}
.cp-grade .n{font-weight:500;font-size:12px;color:#334155;line-height:1.4}
.cp-pix{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px 0 4px;text-align:center}
.cp-pix img{width:132px;height:132px;display:block;border:1px solid #E2E8F0;border-radius:8px;padding:4px;background:#fff}
.cp-pix .t{display:flex;align-items:center;gap:5px;font-weight:700;font-size:12px;color:#0F766E}
.cp-pix .t .cp-ic{color:#14B8A6}
.cp-pix small{font-size:10.5px;color:#64748B;line-height:1.35}
.cp-cod{display:flex;align-items:flex-end;gap:14px;margin-top:12px}
.cp-barras{background:#fff;padding:0 16px;flex:1;min-width:0;max-width:470px}
.cp-barras svg{display:block;width:100%;height:56px;shape-rendering:crispEdges}
.cp-cod .cp-rot{font-size:9.5px;color:#64748B;text-transform:uppercase;letter-spacing:.05em;text-align:right;margin-left:auto;line-height:1.5}
.cp-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.cp-bt{display:inline-flex;align-items:center;gap:6px;border:1px solid #CBD5E1;background:#fff;color:#0F172A;border-radius:10px;padding:7px 12px;font-size:12.5px;font-weight:600;cursor:pointer}
.cp-bt:hover{border-color:#1663F0;color:#1663F0}
@media (max-width:900px){
  .cp-resumo{grid-template-columns:1fr;gap:8px}.cp-resumo .card{padding:11px 14px}
  .cp-lam{grid-template-columns:1fr}.cp-lam .cp-canh,.cp-lam .cp-corte{display:none}
  .cp-ficha{padding:16px 14px 14px}
  .cp-cab{flex-direction:column;align-items:flex-start;gap:8px}.cp-marca{border-right:0;padding-right:0}
  .cp-ld{text-align:left;white-space:normal;font-size:14px;line-height:1.5}.cp-sem{text-align:left}
  .cp-corpo{grid-template-columns:1fr}
  .cp-grade{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:row dense}.cp-grade .s3,.cp-grade .s4{grid-column:span 2}.cp-grade .s2{grid-column:span 2}
  .cp-grade .dir{text-align:left}
  .cp-pix{flex-direction:row;justify-content:flex-start;text-align:left;padding:12px 0 0}.cp-pix img{width:112px;height:112px}
  .cp-cod{flex-direction:column;align-items:stretch;gap:4px}.cp-barras{padding:0 10px;max-width:none}.cp-barras svg{height:52px}.cp-cod .cp-rot{text-align:left;margin-left:0}
  .cp-bt{flex:1;justify-content:center;white-space:nowrap;font-size:12px;padding:8px 10px}
}
}`;
  document.head.appendChild(st);

  /* estilo da impressão: vai num documento separado (moldura invisível), longe do visual do app */
  const CSS_IMP = `  @page{size:A4;margin:10mm}
  body.cpi{margin:0;font:9pt/1.3 Arial,Helvetica,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .cpi *{box-sizing:border-box}
  .cpi .cpi-ic{width:3.6mm;height:3.6mm;vertical-align:-0.7mm}
  .cpi-topo{border:0.3mm solid #000;border-radius:2mm;padding:2.5mm 4mm;margin-bottom:4mm;page-break-inside:avoid}
  .cpi-topo .a{display:flex;justify-content:space-between;align-items:center;gap:4mm;border-bottom:0.3mm solid #000;padding-bottom:2.5mm;margin-bottom:2.5mm}
  .cpi-topo .a .m{display:flex;align-items:center;gap:2mm}.cpi-topo .a .m img{height:5mm}.cpi-topo .a .m b{font:700 10pt Arial,Helvetica,sans-serif;letter-spacing:.2em}
  .cpi-topo .a h1{font:700 12pt Arial,Helvetica,sans-serif;margin:0;text-align:right}
  .cpi-topo .b{display:flex;gap:2mm 6mm;flex-wrap:wrap}.cpi-topo .b>div{white-space:nowrap}.cpi-topo .b>div:first-child{white-space:normal;flex:1 1 40mm;min-width:0}
  .cpi-topo .b>div{font-size:7.5pt}
  .cpi-topo .c{font-size:7pt;color:#333;margin-top:1.6mm}
  .cpi-l{display:block;font-size:5.8pt;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#444;line-height:1.2}
  .cpi-v{font-weight:700;font-size:8.5pt;overflow-wrap:anywhere}
  .cpi-lam{display:grid;grid-template-columns:46mm 5mm 1fr;height:72mm;border:0.3mm solid #000;page-break-inside:avoid;break-inside:avoid;overflow:hidden}
  .cpi-lam.quebra{page-break-after:always;break-after:page}
  .cpi-canh{padding:2.5mm 3mm;display:flex;flex-direction:column;gap:1.6mm}
  .cpi-canh .t{border-bottom:0.3mm solid #000;padding-bottom:1.2mm}.cpi-canh .t b{display:block}
  .cpi-canh .t b{font:700 9pt Arial,Helvetica,sans-serif}
  .cpi-canh .aut{margin-top:auto;border-top:0.2mm solid #000;padding-top:1mm;font-size:5.8pt;text-transform:uppercase;color:#444}
  .cpi-corte{position:relative}
  .cpi-corte::before{content:"";position:absolute;top:2mm;bottom:2mm;left:50%;border-left:0.3mm dashed #000}
  .cpi-corte .cpi-ic{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(90deg);background:#fff;width:3.6mm;height:3.6mm}
  .cpi-ficha{padding:2.5mm 3mm 2mm 1mm;display:flex;flex-direction:column;min-width:0}
  .cpi-cab{display:flex;align-items:center;gap:3mm;border-bottom:0.5mm solid #000;padding-bottom:1.6mm}
  .cpi-cab .m{display:flex;align-items:center;gap:1.2mm;padding-right:3mm;border-right:0.5mm solid #000;flex:none}
  .cpi-cab .m img{height:4.6mm}.cpi-cab .m b{font:700 7.5pt Arial,Helvetica,sans-serif;letter-spacing:.18em}
  .cpi-cab .ld{flex:1;text-align:right;font:700 8.6pt "Courier New",Courier,monospace;letter-spacing:0;white-space:nowrap}
  .cpi-cab .sem{flex:1;text-align:right;font-weight:700;font-size:8pt}
  .cpi-corpo{display:grid;grid-template-columns:1fr 30mm;gap:0 2.5mm}
  .cpi-grade{display:grid;grid-template-columns:1fr 1.2fr .5fr 1.25fr;border-left:0.2mm solid #000}
  .cpi-grade>div{border-right:0.2mm solid #000;border-bottom:0.2mm solid #000;padding:0.7mm 1.4mm;min-width:0;overflow-wrap:anywhere}
  .cpi-ficha .ins{font-size:6.2pt;margin-top:0.8mm;line-height:1.25}
  .cpi-grade .s2{grid-column:span 2}.cpi-grade .s3{grid-column:span 3}.cpi-grade .s4{grid-column:span 4}
  .cpi-grade .dir{text-align:right}
  .cpi-grade .cpi-v{font-size:7.8pt}.cpi-grade .dir .cpi-v{font-size:9pt}
  .cpi-grade .n{font-size:7pt;line-height:1.3}
  .cpi-pix{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:0.8mm}
  .cpi-pix img{width:27mm;height:27mm;display:block}
  .cpi-pix b{font-size:7pt;display:flex;align-items:center;gap:1mm}.cpi-pix small{font-size:5.8pt;color:#333;line-height:1.25}
  .cpi-cod{display:flex;align-items:flex-end;margin-top:auto;padding-top:1.5mm}
  .cpi-barras{padding:0 5mm 0 4mm;flex:none;background:#fff}
  .cpi-barras svg{display:block;width:103mm;height:13mm}
  .cpi-cod .r{margin-left:auto;text-align:right;font-size:5.8pt;text-transform:uppercase;color:#444;line-height:1.4}
  .cpi-sep{display:flex;align-items:center;gap:2mm;height:6mm;font-size:6pt;color:#444;text-transform:uppercase;letter-spacing:.06em;page-break-inside:avoid}
  .cpi-sep::before,.cpi-sep::after{content:"";flex:1;border-top:0.3mm dashed #000}
  .cpi-sep .cpi-ic{width:3.6mm;height:3.6mm}
`;

  /* ---------- textos ---------- */
  const mesRef = (p) => (p.competencia ? nomeComp(p.competencia) : p.descricao || '');
  const ref = (p) => (p.competencia ? 'Mensalidade ' + nomeComp(p.competencia) : p.descricao || 'Mensalidade');
  const benef = (e) => e.razao || e.nome || 'NEXUM';
  const situ = (p) => {
    const d = dias(p.vencimento, hoje());
    if (d < 0) return ['at', IC.alerta, `Vencida há ${-d} dia${d === -1 ? '' : 's'}`];
    if (d === 0) return ['hj', IC.relogio, 'Vence hoje'];
    return ['ok', IC.cal, `Vence em ${d} dia${d === 1 ? '' : 's'}`];
  };
  const LOCAL = 'Em qualquer banco ou app de banco, ou pelo PIX.';
  const INSTR = 'Após o vencimento, multa e juros conforme o contrato. Pagamento processado pelo Asaas.';

  /* ---------- carnê na tela ---------- */
  function laminaTela(p, i, n, c, e) {
    const a = p.asaas || {}, [cl, sic, stx] = situ(p);
    return `<article class="cp-lam" data-i="${i}">
  <aside class="cp-canh">
    <div class="cp-tit"><span class="cp-l">Recibo do pagador</span><b>Parcela ${i + 1}/${n}</b></div>
    <span class="cp-st ${cl}">${sic}${stx}</span>
    <div><span class="cp-l">Vencimento</span><div class="cp-v g">${dataBr(p.vencimento)}</div></div>
    <div><span class="cp-l">Valor do documento</span><div class="cp-v g">${brl(p.valor)}</div></div>
    <div><span class="cp-l">Referência</span><div class="cp-v">${esc(ref(p))}</div></div>
    <div><span class="cp-l">Matrícula</span><div class="cp-v">${esc(c.matricula)}</div></div>
    <div class="cp-aut">Autenticação mecânica</div>
  </aside>
  <div class="cp-corte">${IC.tesoura}</div>
  <section class="cp-ficha">
    <div class="cp-cab"><div class="cp-marca"><img src="${LOGO_P}" alt="NEXUM"><b>PAY</b></div>
      ${a.linhaDigitavel ? `<div class="cp-ld" data-ld title="Linha digitável">${esc(ldFmt(a.linhaDigitavel))}</div>` : '<div class="cp-sem">Boleto ainda não disponível para esta parcela. Use o PIX ou fale com o suporte.</div>'}</div>
    <div class="cp-corpo">
      <div><div class="cp-grade">
        <div class="s3"><span class="cp-l">Local de pagamento</span><div class="n">${LOCAL}</div></div>
        <div class="dir"><span class="cp-l">Vencimento</span><div class="cp-v">${dataBr(p.vencimento)}</div></div>
        <div class="s3"><span class="cp-l">Beneficiário</span><div class="cp-v">${esc(benef(e))}${e.cnpj ? ` <span class="n">· CNPJ ${esc(docFmt(e.cnpj))}</span>` : ''}</div></div>
        <div class="dir"><span class="cp-l">Valor do documento</span><div class="cp-v">${brl(p.valor)}</div></div>
        <div><span class="cp-l">${p.competencia ? 'Mensalidade' : 'Referência'}</span><div class="cp-v">${esc(mesRef(p))}</div></div>
        <div><span class="cp-l">Sistema</span><div class="cp-v">${esc(c.sistema || '')}</div></div>
        <div><span class="cp-l">Parcela</span><div class="cp-v">${i + 1} de ${n}</div></div>
        <div class="dir"><span class="cp-l">Nº do documento</span><div class="cp-v">${esc(String(p.id || '').slice(-12))}</div></div>
        <div class="s4"><span class="cp-l">Pagador</span><div class="cp-v">${esc(c.razao || c.nome)} <span class="n">· ${esc(docFmt(c.doc))} · matrícula ${esc(c.matricula)}</span></div></div>
      </div>
      <div class="cp-instr"><b>Instruções:</b> ${INSTR}</div></div>
      <div class="cp-pix">${a.pixImg ? `<img alt="QR Code PIX da parcela ${i + 1}" src="data:image/png;base64,${a.pixImg}"><div><div class="t">${IC.pix}Pague com PIX</div><small>Abra o app do banco, escolha PIX e leia o código.</small></div>` : ''}</div>
    </div>
    ${a.codigoBarras ? `<div class="cp-cod"><div class="cp-barras">${barrasSvg(a.codigoBarras)}</div><div class="cp-rot">Ficha de compensação<br>Autenticação mecânica</div></div>` : ''}
    ${a.linhaDigitavel || a.pixCopiaCola ? `<div class="cp-acoes">${a.linhaDigitavel ? `<button class="cp-bt" data-cpl="${i}">${IC.copiar}Copiar linha digitável</button>` : ''}${a.pixCopiaCola ? `<button class="cp-bt" data-cpp="${i}">${IC.pix}Copiar código PIX</button>` : ''}</div>` : ''}
  </section>
</article>`;
  }
  function resumoTela(r) {
    const ps = r.parcelas, total = ps.reduce((t, p) => t + (Number(p.valor) || 0), 0), prox = ps.slice().sort((x, y) => String(x.vencimento).localeCompare(String(y.vencimento)))[0];
    return `<div class="cp-resumo"><div class="card"><span>${IC.lista}</span><div><small>Parcelas no carnê</small><b>${ps.length}</b></div></div><div class="card"><span>${IC.soma}</span><div><small>Total em aberto</small><b>${brl(total)}</b></div></div><div class="card"><span>${IC.cal}</span><div><small>Próximo vencimento</small><b>${prox ? dataBr(prox.vencimento) : ''}</b></div></div></div>`;
  }
  function desenharTela(r) {
    const cn = $('#cn'); if (!cn || !r || !r.parcelas || !r.parcelas.length) return;
    const c = r.cliente || {}, e = r.empresa || {}, n = r.parcelas.length;
    cn.innerHTML = resumoTela(r) + r.parcelas.map((p, i) => laminaTela(p, i, n, c, e)).join('');
    cn.querySelectorAll('[data-cpl]').forEach((b) => (b.onclick = () => copiar(String(r.parcelas[+b.dataset.cpl].asaas.linhaDigitavel).replace(/\D/g, ''), 'Linha digitável copiada!')));
    cn.querySelectorAll('[data-cpp]').forEach((b) => (b.onclick = () => copiar(r.parcelas[+b.dataset.cpp].asaas.pixCopiaCola, 'Código PIX copiado!')));
  }

  /* guarda a resposta da rota do carnê para desenhar a tela nova com os mesmos dados */
  let ultimo = null;
  const _api = api;
  api = async function (rota, d) { const r = await _api.apply(this, arguments); if (rota === 'carne') ultimo = r; return r; };
  const _pgCarne = pgCarne;
  pgCarne = async function () {
    ultimo = null;
    const v = await _pgCarne.apply(this, arguments);
    if (ultimo && $('#cn') && $('#cn .lamina')) desenharTela(ultimo);
    return v;
  };

  /* ---------- carnê impresso (A4, 3 parcelas por folha, linha de corte) ---------- */
  const icp = (s) => s.replace('class="cp-ic"', 'class="cpi-ic"');
  const LOGO_P = new URL('logo-preto.png', location.href).href; // logo preta pronta, sem filtro na impressão

  /* Imprime numa moldura invisível só com o carnê (sem o fundo, os desfoques e as fontes do app),
     o que evita a página do app travar ao imprimir. Se a moldura não puder imprimir, abre o carnê numa aba. */
  function imprimirDoc(html) {
    const velho = document.getElementById('cp-moldura'); if (velho) velho.remove();
    const fr = document.createElement('iframe');
    fr.id = 'cp-moldura'; fr.title = 'Carnê para imprimir'; fr.setAttribute('aria-hidden', 'true');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(fr);
    const w = fr.contentWindow, doc = w.document;
    doc.open(); doc.write(html); doc.close();
    const aba = () => { try { const u = URL.createObjectURL(new Blob([html.replace('</body>', '<script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body>')], { type: 'text/html' })); if (!window.open(u, '_blank')) toast('Permita abrir uma nova aba para imprimir o carnê.'); } catch { toast('Não foi possível abrir a impressão.'); } };
    const imgs = [...doc.images].filter((im) => !im.complete);
    Promise.all(imgs.map((im) => new Promise((ok) => { im.onload = im.onerror = ok; setTimeout(ok, 4000); }))).then(() => setTimeout(() => {
      try { w.focus(); w.print(); } catch { fr.remove(); aba(); return; }
      setTimeout(() => fr.remove(), 60000);
    }, 200));
  }
  imprimirCarne = function (r) {
    const c = r.cliente || {}, e = r.empresa || {}, ps = r.parcelas || [], n = ps.length;
    const total = ps.reduce((t, p) => t + (Number(p.valor) || 0), 0), venc = ps.map((p) => p.vencimento).filter(Boolean).sort();
    const topo = `<div class="cpi-topo"><div class="a"><div class="m"><img src="${LOGO_P}" alt="NEXUM"><b>PAY</b></div><h1>Carnê de pagamento</h1></div>
  <div class="b"><div><span class="cpi-l">Pagador</span><div class="cpi-v">${esc(c.razao || c.nome)}</div></div>
    <div><span class="cpi-l">CPF/CNPJ</span><div class="cpi-v">${esc(docFmt(c.doc))}</div></div>
    <div><span class="cpi-l">Matrícula</span><div class="cpi-v">${esc(c.matricula)}</div></div>
    <div><span class="cpi-l">Sistema</span><div class="cpi-v">${esc(c.sistema || '')}</div></div>
    <div><span class="cpi-l">Parcelas</span><div class="cpi-v">${n}</div></div>
    <div><span class="cpi-l">Total</span><div class="cpi-v">${brl(total)}</div></div>
    <div><span class="cpi-l">Vencimentos</span><div class="cpi-v">${venc.length ? dataBr(venc[0]) + (venc.length > 1 ? ' a ' + dataBr(venc[venc.length - 1]) : '') : ''}</div></div></div>
  <div class="c">Beneficiário: ${esc(benef(e))}${e.cnpj ? ' · CNPJ ' + esc(docFmt(e.cnpj)) : ''}. Destaque cada parcela na linha pontilhada e pague pelo código de barras ou pelo QR Code do PIX.</div></div>`;
    const lam = (p, i) => {
      const a = p.asaas || {}, fimFolha = (i + 1) % 3 === 0 && i < n - 1;
      return `<div class="cpi-lam${fimFolha ? ' quebra' : ''}">
  <div class="cpi-canh"><div class="t"><span class="cpi-l">Recibo do pagador</span><b>Parcela ${i + 1}/${n}</b></div>
    <div><span class="cpi-l">Vencimento</span><div class="cpi-v" style="font-size:10pt">${dataBr(p.vencimento)}</div></div>
    <div><span class="cpi-l">Valor do documento</span><div class="cpi-v" style="font-size:10pt">${brl(p.valor)}</div></div>
    <div><span class="cpi-l">Referência</span><div class="cpi-v">${esc(ref(p))}</div></div>
    <div><span class="cpi-l">Nº do documento</span><div class="cpi-v">${esc(String(p.id || '').slice(-12))}</div></div>
    <div><span class="cpi-l">Pagador</span><div class="cpi-v" style="font-size:7pt">${esc(c.razao || c.nome)}</div></div>
    <div><span class="cpi-l">Matrícula</span><div class="cpi-v">${esc(c.matricula)}</div></div>
    <div class="aut">Autenticação mecânica</div></div>
  <div class="cpi-corte">${icp(IC.tesoura)}</div>
  <div class="cpi-ficha"><div class="cpi-cab"><div class="m"><img src="${LOGO_P}" alt="NEXUM"><b>PAY</b></div>${a.linhaDigitavel ? `<div class="ld">${esc(ldFmt(a.linhaDigitavel))}</div>` : '<div class="sem">BOLETO INDISPONÍVEL · PAGUE COM PIX</div>'}</div>
    <div class="cpi-corpo"><div><div class="cpi-grade">
      <div class="s3"><span class="cpi-l">Local de pagamento</span><div class="n">${LOCAL}</div></div>
      <div class="dir"><span class="cpi-l">Vencimento</span><div class="cpi-v">${dataBr(p.vencimento)}</div></div>
      <div class="s3"><span class="cpi-l">Beneficiário</span><div class="cpi-v">${esc(benef(e))}${e.cnpj ? ' · CNPJ ' + esc(docFmt(e.cnpj)) : ''}</div></div>
      <div class="dir"><span class="cpi-l">Valor do documento</span><div class="cpi-v">${brl(p.valor)}</div></div>
      <div><span class="cpi-l">${p.competencia ? 'Mensalidade' : 'Referência'}</span><div class="cpi-v">${esc(mesRef(p))}</div></div>
      <div><span class="cpi-l">Sistema</span><div class="cpi-v">${esc(c.sistema || '')}</div></div>
      <div><span class="cpi-l">Parcela</span><div class="cpi-v">${i + 1} de ${n}</div></div>
      <div class="dir"><span class="cpi-l">Nº do documento</span><div class="cpi-v">${esc(String(p.id || '').slice(-12))}</div></div>
      <div class="s4"><span class="cpi-l">Pagador</span><div class="cpi-v">${esc(c.razao || c.nome)} · ${esc(docFmt(c.doc))} · matrícula ${esc(c.matricula)}</div></div>
    </div><div class="ins"><b>Instruções:</b> ${INSTR}</div>    </div><div class="cpi-pix">${a.pixImg ? `<img alt="PIX" src="data:image/png;base64,${a.pixImg}"><b>${icp(IC.pix)}Pague com PIX</b><small>Leia o QR Code no app do banco</small>` : ''}</div></div>
    <div class="cpi-cod">${a.codigoBarras ? `<div class="cpi-barras">${barrasSvg(a.codigoBarras)}</div>` : ''}<div class="r">Ficha de<br>compensação</div></div>
  </div></div>${i < n - 1 && !fimFolha ? `<div class="cpi-sep">${icp(IC.tesoura)}Corte aqui</div>` : ''}`;
    };
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Carnê NEXUM PAY · ${esc(c.razao || c.nome || '')}</title><style>${CSS_IMP}</style></head><body class="cpi">${topo}${ps.map(lam).join('')}</body></html>`;
    imprimirDoc(html);
  };
})();
