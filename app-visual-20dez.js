/* ============================================================ NEXUM PAY · visual novo do app (20/12/2026)
   Briefing "NEXUM Pay · Redesign do app de pagamentos". Só muda telas e navegação: as rotas do servidor,
   o login por CNPJ, o Plano Fidelidade, as notas e a liberação continuam iguais.
   Para voltar como era: tirar a linha <script src="app-visual-20dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof render !== 'function' || typeof S !== 'object') return;
  const raizHtml = document.documentElement; raizHtml.classList.add('pv');

  /* ---------- aparência: escuro (padrão), claro ou automático ---------- */
  const TEMA_K = 'npay:tema';
  const temaEscolhido = () => localStorage.getItem(TEMA_K) || 'escuro';
  function aplicarTema() {
    const t = temaEscolhido(), claro = t === 'claro' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
    raizHtml.classList.toggle('claro', claro);
    const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = claro && S.dados ? '#F4F7FD' : '#050E26';
  }
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', aplicarTema);

  /* ---------- ícones novos ---------- */
  const svg = (d, w = 1.8) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  Object.assign(I, {
    zap: svg('<path d="M20.5 3.5A11 11 0 0 0 3.6 17.2L2.5 21.5l4.4-1.1A11 11 0 0 0 20.5 3.5z"/><path d="M8.6 7.8c.3-.6.6-.6.9-.6h.6c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .6l-.6.8c-.1.2-.2.3 0 .6.5.9 1.6 2 2.6 2.5.3.2.4.1.6-.1l.7-.9c.2-.2.4-.2.6-.1l1.9.9c.3.1.4.3.4.5 0 .9-.6 1.7-1.5 1.9-1 .2-2.4.1-4.4-1.1-2-1.3-3.3-3.2-3.7-4.1-.5-1-.4-2 .1-3.3z"/>', 1.6),
    email: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>'),
    filtro: svg('<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>'),
    cal: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    partilha: svg('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>'),
    sol: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
    lua: svg('<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>'),
    auto: svg('<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 17v3.5"/>'),
    grupo: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c1.8.7 3 2.6 3.5 5.4"/>'),
    voltar: svg('<path d="M15 5l-7 7 7 7"/>', 2.2),
    grafico: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    ok2: svg('<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.6 2.6L16.5 9"/>'),
    alerta: svg('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>'),
  });

  /* ---------- estilo ---------- */
  const css = `
html.pv{--fundo:#050D24;--sup:#0B1736;--sup2:#0E1C42;--sup3:#12234F;--borda:#1A2E63;--borda2:#223B7A;--txt:#EEF3FF;--mut:#93A5CC;--mut2:#6F82AE;--azul:#2F7BFF;--azul2:#1663F0;--azulSu:#16306A;--azulTx:#9CC3FF;--ciano:#5AB8FF;
  --okBg:#0D3322;--okTx:#86EFAC;--badBg:#43141D;--badTx:#FCA5A5;--warnBg:#3F2E0B;--warnTx:#FDE68A;--sombra:0 10px 30px #0006;--sombraP:0 2px 10px #0004;--r:20px}
html.pv.claro{--fundo:#F4F7FD;--sup:#FFFFFF;--sup2:#F6F8FD;--sup3:#EDF2FC;--borda:#E2E8F4;--borda2:#CCD7EC;--txt:#0B1530;--mut:#5B6B8C;--mut2:#7C8BA8;--azul:#1663F0;--azul2:#1663F0;--azulSu:#E7EFFF;--azulTx:#1554D6;--ciano:#1663F0;
  --okBg:#DCFCE7;--okTx:#166534;--badBg:#FEE2E2;--badTx:#991B1B;--warnBg:#FEF3C7;--warnTx:#92400E;--sombra:0 10px 30px #0B153014;--sombraP:0 1px 3px #0B15300F}
html.pv body{background:var(--fundo);color:var(--txt)}
html.pv .app{background:var(--fundo)}
html.pv.claro body{background:var(--fundo)}
html.pv .lado{background:var(--sup);border-right:1px solid var(--borda);padding:22px 14px}
html.pv.claro .lado .marca b{color:#1663F0}
html.pv .lado .marca img{filter:none}
html.pv.claro .lado .marca img{filter:brightness(0) saturate(100%) invert(12%) sepia(43%) saturate(2600%) hue-rotate(214deg) brightness(92%)}
html.pv .nav{color:var(--mut);border-radius:12px;padding:11px 14px}
html.pv .nav:hover{background:var(--sup2);color:var(--txt)}
html.pv .nav.on{background:var(--azulSu);color:var(--txt);box-shadow:inset 3px 0 0 var(--azul)}
html.pv .nav.on svg{color:var(--azul)}
html.pv .lado .quem{border-top:1px solid var(--borda);color:var(--mut)}
html.pv .lado .quem b{color:var(--txt)}
html.pv main{max-width:1120px;padding:30px 36px 110px}
html.pv .topo h1{font-size:26px;letter-spacing:-.01em}
html.pv .topo p{color:var(--mut)}
html.pv .card{background:var(--sup);border:1px solid var(--borda);box-shadow:var(--sombraP);border-radius:var(--r)}
html.pv .card h3{font-size:16.5px}
html.pv .chip{background:var(--azulSu);color:var(--azulTx)}
html.pv .chip.ok{background:var(--okBg);color:var(--okTx)}html.pv .chip.bad{background:var(--badBg);color:var(--badTx)}html.pv .chip.warn{background:var(--warnBg);color:var(--warnTx)}
html.pv .bt.sec{background:var(--sup2);border:1px solid var(--borda2);color:var(--txt)}
html.pv .bt.sec:hover{border-color:var(--azul)}
html.pv .bt.txt{color:var(--azulTx)}
html.pv .msg{background:var(--badBg);border:1px solid transparent;color:var(--badTx)}html.pv .msg.ok{background:var(--okBg);color:var(--okTx)}
html.pv .dica{color:var(--mut)}
html.pv .vazio{color:var(--mut)}
html.pv .kpi small{color:var(--mut)}html.pv .kpi .s{color:var(--mut)}
html.pv .emp{background:var(--sup);border:1px solid var(--borda)}
html.pv .emp .ic,html.pv .atalho span,html.pv .topico>span:first-child,html.pv .hist-it>span:first-child,html.pv .nf-box .ic{background:var(--azulSu);color:var(--azulTx)}
html.pv .tag-sis{background:var(--azulSu);color:var(--azulTx)}
html.pv .fat{border-bottom:1px solid var(--borda);border-radius:12px;padding:13px 10px}
html.pv .fat:hover{background:var(--sup2)}
html.pv .dt{background:var(--sup2);border:1px solid var(--borda)}
html.pv .dt.r{background:var(--badBg);border-color:transparent;color:var(--badTx)}html.pv .dt.p{background:var(--okBg);border-color:transparent;color:var(--okTx)}
html.pv .dt.r small,html.pv .dt.p small{color:inherit;opacity:.8}
html.pv .seg{background:var(--sup2);border:1px solid var(--borda)}
html.pv .seg button{color:var(--mut)}html.pv .seg button.on{background:var(--azul2);color:#fff}
html.pv .atalho{background:var(--sup);border:1px solid var(--borda);color:var(--txt);box-shadow:var(--sombraP)}
html.pv .atalho:hover{border-color:var(--azul)}
html.pv .fundo-m{background:#01061Ab3}
html.pv.claro .fundo-m{background:#0B153066}
html.pv .folha{background:var(--sup);border:1px solid var(--borda);color:var(--txt)}
html.pv .folha .x{background:var(--sup3);color:var(--txt)}
html.pv .abas{background:var(--sup2);border:1px solid var(--borda)}
html.pv .abas button{color:var(--mut)}html.pv .abas button.on{background:var(--azul2);color:#fff}
html.pv .copia{background:var(--sup2);border:1px dashed var(--borda2);color:var(--txt)}
html.pv .info div{background:var(--sup2);border:1px solid var(--borda)}
html.pv .aviso{background:var(--azulSu);border:1px solid var(--borda2);color:var(--txt)}
html.pv .aviso svg{color:var(--azulTx);flex:none}
html.pv .nf-box{background:var(--sup2);border:1px solid var(--borda)}
html.pv .nf-box.ok .ic{background:var(--okBg);color:var(--okTx)}
html.pv .campo{background:var(--sup2);border:1px solid var(--borda2)}
html.pv .ent .campo{background:#0A1A44;border-color:#1E3570}
html.pv .toast{background:var(--txt);color:var(--fundo);border:0}
html.pv .giro{border-color:var(--borda);border-top-color:var(--azul)}
html.pv .carregando{color:var(--mut)}
html.pv .sec-t{margin:28px 0 12px}html.pv .sec-t h3{font-size:16.5px}
/* fidelidade e pagamento no tema claro */
html.pv.claro .fid-of{background:linear-gradient(135deg,#ECFDF5,#EFF6FF);border-color:#A7F3D0}
html.pv.claro .fid-of .m small,html.pv.claro .fid-on .m small{color:var(--mut)}
html.pv.claro .fid-ic{background:#DCFCE7;color:#166534}html.pv.claro .fid-on .fid-ic{background:var(--azulSu);color:var(--azulTx)}
html.pv.claro .fid-p{background:var(--sup2);border-color:var(--borda2)}
html.pv.claro .fid-p .pr b{color:#15803D}
html.pv.claro .fid-ok{color:var(--txt)}
html.pv.claro [style*="background:#0A1A44"]{background:var(--sup2)!important}
html.pv.claro [style*="background:#12306E"]{background:var(--azulSu)!important;color:var(--azulTx)!important}
html.pv.claro [style*="background:#0F3A24"]{background:var(--okBg)!important;color:var(--okTx)!important}
html.pv.claro [style*="background:#3A2A06"]{background:var(--warnBg)!important;color:var(--warnTx)!important}
/* chat */
html.pv .chat{background:var(--sup)}
html.pv .chat-cab{background:var(--sup);border-bottom:1px solid var(--borda)}
html.pv .b.bot{background:var(--sup3);border:1px solid var(--borda);color:var(--txt)}
html.pv .b.equipe{background:var(--okBg);border:1px solid transparent;color:var(--txt)}
html.pv .b small{color:var(--mut)}html.pv .b.cli small{color:#DCE8FF}html.pv .b.cli{color:#fff}
html.pv .b .quem{color:var(--azulTx)}
html.pv .lin .b{box-shadow:var(--sombraP)}
html.pv .lin:not(.seq) .mini{background:var(--azulSu);color:var(--azulTx)}
html.pv .dia span{background:var(--sup2);border:1px solid var(--borda);color:var(--mut)}
html.pv .menu-b button,html.pv .rapidas button{background:var(--sup2);border:1px solid var(--borda2);color:var(--txt)}
html.pv .menu-b button svg,html.pv .rapidas button svg{color:var(--azulTx)}
html.pv .chat-in{background:var(--sup);border-top:1px solid var(--borda)}
html.pv .chat-in textarea{background:var(--sup2);border:1px solid var(--borda2);color:var(--txt)}
html.pv .avaliar{background:var(--sup2);border:1px solid var(--borda)}
html.pv .topico,html.pv .hist-it{background:var(--sup2);border:1px solid var(--borda);color:var(--txt)}
html.pv .ic-bt,html.pv .chat-prot{background:var(--sup2);border:1px solid var(--borda2);color:var(--txt)}
html.pv .pt{border-color:var(--sup)}
html.pv .estrelas button{color:var(--borda2)}
/* barra de baixo (celular) */
html.pv .baixo{background:color-mix(in srgb,var(--sup) 94%,transparent);border-top:1px solid var(--borda)}
html.pv .baixo button{color:var(--mut2)}html.pv .baixo button.on{color:var(--txt)}html.pv .baixo button.on svg{color:var(--azul)}
html.pv .baixo button.on:before{content:"";position:absolute;top:-6px;left:30%;right:30%;height:3px;border-radius:0 0 3px 3px;background:var(--azul)}

/* ---------- novos blocos ---------- */
.pv-ola{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:20px}
.pv-ola h1{font-size:26px;letter-spacing:-.01em}.pv-ola>.chip{white-space:nowrap;flex:none}.pv-ola p{margin:3px 0 0;color:var(--mut);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pv-hero{position:relative;overflow:hidden;border-radius:24px;padding:26px 28px;color:#fff;background:radial-gradient(500px 260px at 100% 0%,#5AB8FF55,transparent 60%),linear-gradient(135deg,#1F6BFF 0%,#1046C8 48%,#0A2A78 100%);box-shadow:0 20px 50px #1046C855}
.pv-hero.atraso{background:radial-gradient(500px 260px at 100% 0%,#FCA5A555,transparent 60%),linear-gradient(135deg,#D9364E 0%,#A11D38 50%,#5E0F26 100%);box-shadow:0 20px 50px #A11D3855}
.pv-hero.pago{background:radial-gradient(500px 260px at 100% 0%,#86EFAC44,transparent 60%),linear-gradient(135deg,#14955A 0%,#0E7046 50%,#09442D 100%);box-shadow:0 20px 50px #0E704655}
.pv-hero .rot{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#ffffffcc;display:flex;align-items:center;gap:8px}
.pv-hero .rot i{width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px #ffffff33}
.pv-hero .val{font:700 44px/1.1 Poppins;margin:10px 0 4px;letter-spacing:-.02em}
.pv-hero .det{color:#E4EDFF;font-size:14.5px}
.pv-hero .venc{display:inline-flex;align-items:center;gap:8px;margin-top:14px;background:#ffffff1f;border:1px solid #ffffff33;border-radius:999px;padding:7px 14px;font-weight:600;font-size:13.5px}
.pv-hero .venc svg{width:16px;height:16px}
.pv-hero .acs{display:flex;gap:10px;margin-top:20px;flex-wrap:wrap}
.pv-hero .bt{background:#fff;color:#0B2F86;box-shadow:0 8px 20px #0003}.pv-hero.atraso .bt{color:#8A1630}.pv-hero.pago .bt{color:#0B5B39}
html.pv .pv-hero .bt.sec{background:#ffffff1f;color:#fff;border:1px solid #ffffff40;box-shadow:none}html.pv .pv-hero .bt.sec:hover{background:#ffffff30}
.pv-hero:after{content:"";position:absolute;right:-50px;bottom:-80px;width:260px;height:260px;border-radius:50%;border:40px solid #ffffff10}
.pv-topo2{display:grid;grid-template-columns:1.35fr 1fr;gap:16px}
.pv-kpis{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pv-kpi{background:var(--sup);border:1px solid var(--borda);border-radius:18px;padding:16px;box-shadow:var(--sombraP);display:flex;flex-direction:column;gap:2px;min-width:0}
.pv-kpi small{color:var(--mut);font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px}.pv-kpi small svg{width:15px;height:15px;color:var(--azulTx)}
.pv-kpi b{font:700 22px Poppins;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pv-kpi span{color:var(--mut);font-size:12.5px}
.pv-ano{padding:18px 20px}
.pv-ano .cab2{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.pv-ano .cab2 h3{display:flex;align-items:center;gap:8px}.pv-ano .cab2 h3 svg{color:var(--azulTx)}
.pv-leg{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--mut)}.pv-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.pv-meses{display:grid;grid-template-columns:repeat(12,1fr);gap:8px;align-items:end;height:150px}
.pv-mes{display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end;min-width:0}
.pv-mes .bar{width:100%;max-width:34px;border-radius:8px 8px 4px 4px;background:var(--sup3);min-height:6px;position:relative}
.pv-mes .bar.pago{background:linear-gradient(180deg,#34D399,#16A34A)}.pv-mes .bar.aberto{background:linear-gradient(180deg,#60A5FA,#2F7BFF)}.pv-mes .bar.vencido{background:linear-gradient(180deg,#FB7185,#E11D48)}
.pv-mes small{font-size:11px;color:var(--mut);text-transform:capitalize}.pv-mes.hoje small{color:var(--txt);font-weight:700}
.pv-ano .tot{display:flex;gap:18px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--borda);font-size:13px;color:var(--mut)}.pv-ano .tot b{color:var(--txt)}
.pv-atalhos{display:grid;grid-template-columns:repeat(6,1fr);gap:12px}
.pv-filtros{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
.pv-filtros .seg{margin:0}
.pv-sel{display:flex;align-items:center;gap:8px;background:var(--sup);border:1px solid var(--borda2);border-radius:12px;padding:0 6px 0 12px;color:var(--mut);font-size:13px;font-weight:600}
.pv-sel select{background:none;border:0;color:var(--txt);font-weight:700;padding:10px 6px;outline:none;font-size:14px;cursor:pointer}
.pv-sel select option{background:var(--sup);color:var(--txt)}
.pv-sel svg{width:16px;height:16px}
.pv-rot{font-size:12px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:.06em;margin-right:2px}
.pv-vazio{text-align:center;padding:34px 16px}
.pv-vazio .ic{width:58px;height:58px;border-radius:18px;margin:0 auto 12px;display:grid;place-items:center;background:var(--okBg);color:var(--okTx)}.pv-vazio .ic svg{width:28px;height:28px}
.pv-vazio h3{font-size:18px;margin-bottom:4px}.pv-vazio p{color:var(--mut);margin:0 auto;max-width:440px}
.pv-vazio .prox{display:inline-flex;gap:10px;align-items:center;margin-top:16px;background:var(--sup2);border:1px solid var(--borda);border-radius:14px;padding:10px 16px;text-align:left}
.pv-vazio .prox svg{color:var(--azulTx)}.pv-vazio .prox small{display:block;color:var(--mut);font-size:12px}
.pv-voltar{display:inline-flex;align-items:center;gap:6px;background:none;border:0;color:var(--azulTx);font-weight:700;padding:4px 0;margin-bottom:10px}
.pv-sup{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;height:calc(100dvh - 60px);min-height:520px}
.pv-sup .chat{height:100%;min-height:0;border-radius:22px}
.pv-sup .sup-lado{overflow:auto;position:static;max-height:100%;padding-bottom:4px}
.pv-hor{display:flex;flex-direction:column;gap:8px;margin-top:10px}
.pv-hor div{display:flex;justify-content:space-between;gap:10px;font-size:13px;background:var(--sup2);border:1px solid var(--borda);border-radius:12px;padding:9px 12px}.pv-hor span{color:var(--mut)}
.pv-cont{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.pv-cont a{display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;border-radius:12px;padding:11px 10px;font-weight:700;font-size:13.5px}
.pv-cont a.wa{background:#16A34A;color:#fff}.pv-cont a.em{background:var(--sup2);border:1px solid var(--borda2);color:var(--txt)}.pv-cont a.tel{grid-column:1/-1;background:var(--sup2);border:1px solid var(--borda2);color:var(--txt)}
.pv-cont a svg{width:18px;height:18px}
.chat-cab .pv-mini-cont{display:none;gap:6px}
.pv-perfil{display:grid;grid-template-columns:240px minmax(0,1fr);gap:18px;align-items:start}
.pv-psec{display:flex;flex-direction:column;gap:4px;position:sticky;top:20px}
.pv-psec button{display:flex;align-items:center;gap:10px;background:none;border:0;color:var(--mut);padding:11px 12px;border-radius:12px;font-weight:600;text-align:left}
.pv-psec button.on{background:var(--sup);color:var(--txt);box-shadow:var(--sombraP);border:1px solid var(--borda)}.pv-psec button.on svg{color:var(--azul)}
.pv-bloco{margin-bottom:16px}.pv-bloco h3{margin-bottom:4px}.pv-bloco>p.s{color:var(--mut);margin:0 0 14px;font-size:13.5px}
.pv-reqs{list-style:none;padding:0;margin:4px 0 14px;display:grid;gap:6px;font-size:13px}
.pv-reqs li{display:flex;align-items:center;gap:8px;color:var(--mut)}.pv-reqs li i{width:18px;height:18px;border-radius:50%;border:2px solid var(--borda2);flex:none;display:grid;place-items:center}
.pv-reqs li.ok{color:var(--okTx)}.pv-reqs li.ok i{background:#16A34A;border-color:#16A34A}.pv-reqs li.ok i:after{content:"";width:7px;height:4px;border-left:2px solid #fff;border-bottom:2px solid #fff;transform:rotate(-45deg) translate(1px,-1px)}
.pv-temas{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.pv-temas button{display:flex;flex-direction:column;align-items:center;gap:8px;background:var(--sup2);border:1px solid var(--borda2);border-radius:16px;padding:16px 8px;color:var(--txt);font-weight:700}
.pv-temas button.on{border-color:var(--azul);box-shadow:0 0 0 3px #2F7BFF33}.pv-temas button svg{width:24px;height:24px;color:var(--azulTx)}
.pv-usu{display:flex;align-items:center;gap:12px;background:var(--sup2);border:1px solid var(--borda);border-radius:14px;padding:12px 14px}
.pv-usu .av{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:var(--azul2);color:#fff;font:700 16px Poppins;flex:none}
.pv-usu .m{flex:1;min-width:0}.pv-usu b{display:block}.pv-usu small{color:var(--mut);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.folha .pv-alca{display:none}
@media (max-width:1100px){.pv-atalhos{grid-template-columns:repeat(3,1fr)}}
@media (max-width:900px){
  html.pv main{padding:18px 16px 110px}
  .pv-topo2{grid-template-columns:1fr}.pv-hero{padding:22px}.pv-hero .val{font-size:38px}
  .pv-meses{gap:4px;height:120px}.pv-mes small{font-size:9.5px}
  .pv-atalhos{grid-template-columns:repeat(3,1fr);gap:8px}.pv-atalhos .atalho{padding:12px 4px;font-size:12px}
  .pv-sup{display:block;height:auto}html.pv .pv-sup .chat{position:fixed;left:0;right:0;top:0;bottom:calc(62px + env(safe-area-inset-bottom));height:auto;border-radius:0;border:0;z-index:30;padding-top:env(safe-area-inset-top)}
  html.pv .pv-sup .chat-prot{display:none}.pv-sup .chat-nome b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15px}.pv-sup .chat-cab{gap:8px;padding:12px 12px}.pv-sup .chat-cab .av{width:38px;height:38px}
  .pv-kpis .pv-kpi:nth-child(n+3){display:none}
  .pv-sup .sup-lado{display:none}.chat-cab .pv-mini-cont{display:flex}
  .pv-sup-aviso{margin-bottom:10px}
  .pv-perfil{grid-template-columns:1fr}.pv-psec{position:static;flex-direction:row;overflow-x:auto;gap:6px;scrollbar-width:none}.pv-psec button{flex:none;padding:9px 12px}
  .pv-temas{grid-template-columns:repeat(3,1fr)}
  .folha .pv-alca{display:block;width:44px;height:5px;border-radius:99px;background:var(--borda2);margin:10px auto 0}
  html.pv .topo{flex-direction:column;align-items:flex-start;gap:10px}html.pv .topo .extrato-bt .bt{padding:9px 14px;font-size:13.5px;border-radius:11px}
  html.pv .fat{gap:10px;padding:12px 4px}html.pv .fat .m b{font-size:14.5px}
  .pv-filtros{gap:8px}.pv-filtros .seg{overflow-x:auto;max-width:100%;scrollbar-width:none}.pv-filtros .seg button{flex:none;padding:8px 12px}
}
@media (max-width:420px){.pv-hero .val{font-size:34px}.pv-kpi b{font-size:19px}}
`;
  const st = document.createElement('style'); st.id = 'pv-estilo'; st.textContent = css; document.head.appendChild(st);

  /* ---------- utilidades ---------- */
  const ABAS5 = [['inicio', 'Início', I.casa], ['faturas', 'Faturas', I.fatura], ['pagamento', 'Pagamento', I.cartao], ['suporte', 'Suporte', I.chat], ['perfil', 'Perfil', I.user]];
  const soDig = (t) => String(t || '').replace(/\D/g, '');
  const primeiro = (t) => String(t || '').trim().split(/\s+/)[0] || '';
  /** O atendente aparece pelo nome; um usuário de e-mail ou login vira "Equipe NEXUM". */
  function nomeAtendente(x) {
    const s = String(x || '').trim(); if (!s || /[@\d_.]/.test(s) || !/[A-Za-zÀ-ú]/.test(s)) return '';
    const p = primeiro(s); if (p.length < 2 || p === p.toLowerCase()) return '';
    return p;
  }
  /** Próxima data do dia de vencimento (a partir de hoje). */
  function proxVenc(dia) {
    dia = Math.min(28, Math.max(1, +dia || 10)); const h = hoje(); let [a, m] = [+h.slice(0, 4), +h.slice(5, 7)];
    let d = `${a}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    if (d <= h) { m++; if (m > 12) { m = 1; a++; } d = `${a}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`; }
    return d;
  }
  const emDias = (d) => (d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d > 0 ? `em ${d} dias` : `há ${-d} dia${d === -1 ? '' : 's'}`);
  const contatoNexum = () => { const e = S.dados?.empresa || {}, t = soDig(e.telefone); return { tel: t, wa: t ? 'https://wa.me/' + (t.length <= 11 ? '55' + t : t) : '', email: e.email || '', telFmt: e.telefone || '' }; };

  /* ---------- estrutura: 5 abas (Carnê passa a ficar dentro de Faturas) ---------- */
  render = function () {
    aplicarTema();
    if (S.aba === 'carne') { S.aba = 'faturas'; S.vista = 'carne'; }
    const d = S.dados, c = d.cliente, nl = d.suporte?.naoLidas || 0, abas = d.liberado ? ABAS5 : ABAS5.filter(([k]) => ['suporte', 'perfil'].includes(k));
    if (!abas.some(([k]) => k === S.aba)) S.aba = abas[0][0];
    const bolha = (k) => (k === 'suporte' && nl ? `<span class="bolha">${nl}</span>` : '');
    $('#raiz').innerHTML = `<div class="app"><aside class="lado"><div class="marca"><img src="email-logo.png" alt="NEXUM"><b>PAY</b></div>
      ${abas.map(([k, n, ic]) => `<button class="nav ${S.aba === k ? 'on' : ''}" data-aba="${k}">${ic}${n}${bolha(k)}</button>`).join('')}
      <div class="quem"><b>${esc(c.nome)}</b>${multi() ? esc(docFmt(c.doc)) : esc(c.sistema) + ' · ' + esc(c.matricula)}<br><button class="nav" id="sair1" style="padding:10px 0;margin-top:8px">${I.sair}Sair</button></div></aside>
      <main id="pg"></main>
      <nav class="baixo" style="grid-template-columns:repeat(${abas.length},1fr)">${abas.map(([k, n, ic]) => `<button class="${S.aba === k ? 'on' : ''}" data-aba="${k}">${ic}${n}${bolha(k)}</button>`).join('')}</nav></div>`;
    $$('[data-aba]').forEach((b) => (b.onclick = () => { S.aba = b.dataset.aba; if (S.aba === 'faturas') S.vista = ''; render(); window.scrollTo(0, 0); }));
    $('#sair1').onclick = () => sair();
    clearInterval(S.pollT);
    ({ inicio: pgInicio, faturas: pgFaturas, pagamento: pgPagamento, suporte: pgSuporte, perfil: pgPerfil }[S.aba] || pgInicio)();
    // faixa do modo de teste (igual à de antes)
    if (ehTeste() && $('#raiz .app') && !$('#faixaTeste')) { const b = document.createElement('div'); b.id = 'faixaTeste'; b.setAttribute('role', 'status');
      b.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:60;background:#4A3510;color:#FDE68A;border:1px solid #8A6A20;border-radius:999px;padding:6px 14px;font-size:12.5px;font-weight:600;box-shadow:0 6px 18px #0006';
      b.textContent = 'Modo de teste · dados de exemplo, nada é cobrado nem enviado'; document.body.appendChild(b); } else if (!ehTeste()) $('#faixaTeste')?.remove();
  };

  /* ---------- entrar: uma mensagem por vez e texto curto ---------- */
  const _telaEntrar = telaEntrar;
  telaEntrar = function (aviso = '') {
    aplicarTema(); raizHtml.classList.remove('claro');
    _telaEntrar(aviso);
    const m = $('#m'), caixa = m?.parentElement; if (!m) return;
    // o aviso (ex.: sessão terminou) vai para o mesmo lugar dos erros: o próximo erro substitui
    $$('.msg', caixa).forEach((x) => { if (x !== m && !x.closest('#m') && !x.classList.contains('ok')) { m.innerHTML = `<div class="msg">${x.innerHTML}</div>`; x.remove(); } });
    const dica = $('.dica', caixa); if (dica) dica.innerHTML = 'Entre com o CNPJ da empresa. <b>Primeiro acesso?</b> Use a senha que chegou no e-mail da empresa.';
    const mat = $('#mat'), f = $('#f'), orig = f.onsubmit;
    const limpar = () => { m.innerHTML = ''; };
    mat.addEventListener('input', limpar); $('#se').addEventListener('input', limpar);
    f.onsubmit = (e) => {
      const v = mat.value.trim(), ehMat = /^M/i.test(v), d = soDig(v);
      if (!ehMat && d.length !== 14 && d.length !== 11 && !ehLoginTeste(v)) { e.preventDefault(); m.innerHTML = `<div class="msg">${d.length ? `O CNPJ tem 14 números. Você digitou ${d.length}.` : 'Digite o CNPJ da empresa.'}</div>`; mat.focus(); return; }
      if (ehMat && d.length !== 7) { e.preventDefault(); m.innerHTML = '<div class="msg">A matrícula é a letra M e 7 números.</div>'; mat.focus(); return; }
      limpar(); return orig(e);
    };
  };

  /* ---------- Início ---------- */
  function graficoAno() {
    const fs = S.dados.faturas || [], ano = hoje().slice(0, 4), h = hoje(), mesHoje = +h.slice(5, 7);
    const porMes = Array.from({ length: 12 }, (_, i) => { const mm = `${ano}-${String(i + 1).padStart(2, '0')}`, l = fs.filter((f) => String(f.vencimento).slice(0, 7) === mm);
      const pago = l.filter((f) => f.situacao === 'PAGA').reduce((s, f) => s + (f.valorPago ?? f.valor), 0), ab = l.filter((f) => f.situacao === 'ABERTA'), venc = ab.filter((f) => f.vencimento < h);
      return { i, pago, aberto: ab.reduce((s, f) => s + f.valor, 0), vencido: venc.length > 0, total: l.reduce((s, f) => s + (f.situacao === 'PAGA' ? f.valorPago ?? f.valor : f.valor), 0) }; });
    const max = Math.max(1, ...porMes.map((x) => x.total)), pagoAno = porMes.reduce((s, x) => s + x.pago, 0), qPagas = fs.filter((f) => f.situacao === 'PAGA' && String(f.vencimento).slice(0, 4) === ano).length;
    return `<div class="card pv-ano"><div class="cab2"><h3>${I.grafico}Pagamentos de ${ano}</h3><div class="pv-leg"><span><i style="background:#16A34A"></i>Pago</span><span><i style="background:#2F7BFF"></i>A vencer</span><span><i style="background:#E11D48"></i>Vencido</span></div></div>
      <div class="pv-meses">${porMes.map((x) => { const cl = x.vencido ? 'vencido' : x.aberto > 0 && !x.pago ? 'aberto' : x.pago ? 'pago' : '', hgt = x.total ? Math.max(8, (x.total / max) * 100) : 4;
        return `<div class="pv-mes ${x.i + 1 === mesHoje ? 'hoje' : ''}" title="${MESL[x.i]}: ${x.total ? (x.pago ? 'pago ' + brl(x.pago) : '') + (x.aberto ? (x.pago ? ' · ' : '') + 'em aberto ' + brl(x.aberto) : '') : 'sem fatura'}"><div class="bar ${cl}" style="height:${hgt}%"></div><small>${MES[x.i]}</small></div>`; }).join('')}</div>
      <div class="tot"><span>Pago em ${ano}: <b>${brl(pagoAno)}</b></span><span>${qPagas ? `${qPagas} mensalidade${qPagas === 1 ? '' : 's'} paga${qPagas === 1 ? '' : 's'}` : 'Nenhuma mensalidade paga neste ano ainda'}</span>${pagoAno ? '' : `<span>As faturas pagas aparecem aqui mês a mês.</span>`}</div></div>`;
  }
  pgInicio = function () {
    const d = S.dados, c = d.cliente, r = d.resumo || {}, p = r.proxima, nome = primeiro(c.responsavel);
    const ab = d.faturas.filter((f) => f.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const pagas = d.faturas.filter((f) => f.situacao === 'PAGA').sort((x, y) => String(y.pagoData).localeCompare(String(x.pagoData)));
    const atraso = r.atrasadas > 0, ultPaga = pagas[0];
    let hero;
    if (p) {
      const dd = dias(p.vencimento, hoje()), pix = p.asaas?.pixCopiaCola;
      hero = `<div class="pv-hero ${dd < 0 ? 'atraso' : ''}"><div class="rot"><i></i>${dd < 0 ? 'Fatura vencida' : 'Próxima fatura'}</div>
        <div class="val">${brl(p.valor)}</div><div class="det">${multi() ? esc(sisDe(p)) + ' · ' : ''}${esc(p.competencia ? 'Mensalidade de ' + nomeComp(p.competencia) : p.descricao)}</div>
        <div class="venc">${I.cal}${dd < 0 ? `Venceu em ${dataBr(p.vencimento)} (${emDias(dd)})` : `Vence ${dataBr(p.vencimento)} · ${emDias(dd)}`}</div>
        <div class="acs"><button class="bt" id="pagarP">${I.pix} Pagar agora</button>${pix ? `<button class="bt sec" id="cpPix">${I.copiar} Copiar código PIX</button>` : `<button class="bt sec" id="verF">Ver faturas</button>`}</div></div>`;
    } else {
      const pv = proxVenc(c.diaVencimento);
      hero = `<div class="pv-hero pago"><div class="rot"><i></i>Suas mensalidades</div><div class="val" style="display:flex;align-items:center;gap:12px">Tudo pago ${I.check.replace('class="ico"', 'width="36" height="36"')}</div>
        <div class="det">Nenhuma fatura em aberto${ultPaga ? `. Último pagamento em ${dataBr(ultPaga.pagoData)}` : ''}.</div>
        ${c.valorMensal ? `<div class="venc">${I.cal}Próxima mensalidade: ${brl(c.valorMensal)} por volta de ${dataBr(pv)}</div>` : ''}
        <div class="acs"><button class="bt sec" id="verF">Ver histórico</button></div></div>`;
    }
    const kpis = `<div class="pv-kpis">
      <div class="pv-kpi"><small>${I.fatura}Em aberto</small><b>${brl(r.aberto)}</b><span>${ab.length ? `${ab.length} fatura${ab.length === 1 ? '' : 's'}${atraso ? ` · ${r.atrasadas} vencida${r.atrasadas === 1 ? '' : 's'}` : ''}` : 'Nada para pagar agora'}</span></div>
      <div class="pv-kpi"><small>${I.ok2}Pago em ${hoje().slice(0, 4)}</small><b>${brl(r.pagoAno)}</b><span>${r.pagoAno ? `${pagas.filter((f) => String(f.pagoData).slice(0, 4) === hoje().slice(0, 4)).length} pagamento(s) neste ano` : 'Ainda sem pagamentos neste ano'}</span></div>
      ${multi() ? `<div class="pv-kpi"><small>${I.grupo}Contratações</small><b>${d.empresas.length}</b><span>no mesmo CNPJ</span></div><div class="pv-kpi"><small>${I.id}CNPJ</small><b style="font-size:16px">${esc(docFmt(c.doc))}</b><span>use para entrar</span></div>`
        : `<div class="pv-kpi"><small>${I.cal}Mensalidade</small><b>${brl(c.valorMensal)}</b><span>vence todo dia ${esc(c.diaVencimento)}</span></div><div class="pv-kpi"><small>${I.id}Matrícula</small><b style="font-size:18px">${esc(c.matricula)}</b><span>${esc(c.plano || c.sistema)}</span></div>`}</div>`;
    const lista = [...ab.slice(0, 4), ...pagas.slice(0, 2)];
    $('#pg').innerHTML = `<div class="pv-ola"><div><h1>${nome ? `Olá, ${esc(nome)}` : 'Olá!'}</h1><p>${esc(c.nome)} ${multi() ? `<span class="chip">${d.empresas.length} sistemas NEXUM</span>` : `<span class="chip">${esc(c.sistema)}</span>`}</p></div><span class="chip ${atraso ? 'bad' : 'ok'}">${atraso ? `${r.atrasadas} em atraso` : 'Tudo em dia'}</span></div>
      <div class="pv-topo2">${hero}${kpis}</div>
      ${blocoEmpresas()}
      <div id="fidCard"></div>
      <div class="sec-t"><h3>Atalhos</h3></div>
      <div class="pv-atalhos"><button class="atalho" data-ir="pagar"><span>${I.pix}</span>Pagar com PIX</button><button class="atalho" data-ir="carne"><span>${I.carne}</span>Carnê</button><button class="atalho" data-ir="recibos"><span>${I.baixar}</span>Recibos</button><button class="atalho" data-ir="notas"><span>${I.nota}</span>Notas fiscais</button><button class="atalho" data-ir="extrato"><span>${I.extrato}</span>Exportar</button><button class="atalho" data-ir="suporte"><span>${I.chat}</span>Suporte</button></div>
      <div class="sec-t"><h3>Seu ano</h3></div>${graficoAno()}
      <div class="sec-t"><h3>Próximas e últimas pagas</h3><button class="bt txt" data-ir="faturas">Ver todas</button></div>
      <div class="card lista" style="padding:6px 12px">${lista.map(linhaFat).join('') || '<div class="vazio">Nenhuma fatura ainda. As mensalidades aparecem aqui assim que forem geradas.</div>'}</div>`;
    ligarFaturas($('#pg'));
    if ($('#pagarP')) $('#pagarP').onclick = () => abrirFatura(p);
    if ($('#cpPix')) $('#cpPix').onclick = () => copiar(p.asaas.pixCopiaCola, 'Código PIX copiado! Cole no app do seu banco.');
    if ($('#verF')) $('#verF').onclick = () => { S.aba = 'faturas'; S.vista = ''; S.seg = p ? 'aberto' : 'pagas'; render(); };
    $$('[data-emp]').forEach((b) => (b.onclick = () => { S.emp = b.dataset.emp; S.seg = 'aberto'; S.vista = ''; S.aba = 'faturas'; render(); }));
    $$('[data-ir]').forEach((b) => (b.onclick = () => { const x = b.dataset.ir;
      if (x === 'pagar') { if (p) return abrirFatura(p); S.aba = 'faturas'; S.vista = ''; S.seg = 'aberto'; }
      else if (x === 'extrato') return extrato();
      else if (x === 'carne') { S.aba = 'faturas'; S.vista = 'carne'; }
      else if (x === 'recibos' || x === 'notas') { S.seg = x === 'notas' ? 'notas' : 'pagas'; S.aba = 'faturas'; S.vista = ''; }
      else if (x === 'faturas') { S.aba = 'faturas'; S.vista = ''; }
      else S.aba = x;
      render(); window.scrollTo(0, 0); }));
    cardFidelidade();
  };
  // economia por ano no cartão do Plano Fidelidade
  const _cardFid = cardFidelidade;
  cardFidelidade = async function () {
    await _cardFid();
    const v = S.fidV, el = $('#fidCard .fid-of small'); if (!el || !v?.oferta) return;
    const of = v.oferta, mel = of.planos.find((x) => x.k === of.atual) || of.planos[0]; if (!mel?.desconto) return;
    el.insertAdjacentHTML('beforeend', ` <span style="color:var(--okTx);font-weight:700">Economia de ${brl(mel.desconto * 12)} por ano.</span> As condições e o que acontece se cancelar aparecem antes de você assinar.`);
  };

  /* situação clara: a vencer, vence hoje, vencida ou paga */
  const _situacaoFat = situacaoFat;
  situacaoFat = function (f) { const r = _situacaoFat(f); if (r[0] === 'Em aberto') r[0] = 'A vencer'; return r; };

  /* ---------- Faturas: sistema e situação em controles separados, carnê dentro ---------- */
  function cabFaturas(sub, tit = 'Faturas') {
    return `<div class="topo"><div><h1>${tit}</h1><p>${sub}</p></div><div class="extrato-bt">${S.vista === 'carne' ? '' : `<button class="bt sec" id="vCarne">${I.carne} Carnê</button>`}<button class="bt sec" id="ext">${I.extrato} Exportar</button></div></div>`;
  }
  function seletorSistema(valor, comTodos) {
    const l = (S.dados.empresas || []).filter((e) => e.liberado); if (l.length < 2) return '';
    const ops = [...(comTodos ? [['', 'Todos os sistemas']] : []), ...l.map((e) => [e.matricula, e.sistema])];
    return `<label class="pv-sel">${I.filtro}<span class="pv-rot">Sistema</span><select id="selSis">${ops.map(([k, n]) => `<option value="${esc(k)}" ${(valor || '') === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  }
  function vazioFaturas() {
    const c = S.dados.cliente, e = S.emp ? (S.dados.empresas || []).find((x) => x.matricula === S.emp) : null;
    if (S.seg === 'aberto') {
      const pv = proxVenc(c.diaVencimento), mostraProx = c.valorMensal && (!e || e.matricula === c.matricula);
      return `<div class="pv-vazio"><div class="ic">${I.ok2}</div><h3>Nenhuma fatura em aberto</h3><p>${e ? esc(e.sistema) + ' está em dia.' : 'Está tudo em dia. Obrigado!'}</p>
        ${mostraProx ? `<div class="prox">${I.cal}<span><small>Próximo vencimento</small><b>${brl(c.valorMensal)} por volta de ${dataBr(pv)}</b></span></div>` : ''}</div>`;
    }
    return `<div class="vazio">${S.seg === 'pagas' ? 'Nenhuma fatura paga ainda.' : S.seg === 'notas' ? 'Nenhuma nota fiscal ainda. A nota aparece aqui depois que a parcela é paga e a nota é emitida, e também chega por e-mail.' : 'Nenhuma fatura.'}</div>`;
  }
  pgFaturas = function () {
    if (S.vista === 'carne') return pgCarne();
    if (S.emp && !(S.dados.empresas || []).some((e) => e.matricula === S.emp && e.liberado)) S.emp = '';
    if (!['aberto', 'pagas', 'notas', 'todas'].includes(S.seg)) S.seg = 'aberto';
    const fs = S.dados.faturas.filter((f) => !S.emp || f.matricula === S.emp);
    const cont = { aberto: fs.filter((f) => f.situacao === 'ABERTA').length, pagas: fs.filter((f) => f.situacao === 'PAGA').length, notas: fs.filter((f) => f.situacao === 'PAGA' && !!f.nfse).length, todas: fs.length };
    const vis = fs.filter((f) => (S.seg === 'aberto' ? f.situacao === 'ABERTA' : S.seg === 'pagas' ? f.situacao === 'PAGA' : S.seg === 'notas' ? f.situacao === 'PAGA' && !!f.nfse : true));
    if (S.seg === 'pagas' || S.seg === 'notas') vis.sort((a, b) => String(b.pagoData).localeCompare(String(a.pagoData)));
    if (S.seg === 'aberto') vis.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    $('#pg').innerHTML = `${cabFaturas('Toque numa fatura para pagar, baixar o recibo ou ver a nota fiscal.')}
      <div class="pv-filtros">${seletorSistema(S.emp, true)}<div class="seg" role="tablist" aria-label="Situação">${[['aberto', 'Em aberto'], ['pagas', 'Pagas'], ['notas', 'Notas fiscais'], ['todas', 'Histórico']].map(([k, n]) => `<button class="${S.seg === k ? 'on' : ''}" data-seg="${k}">${n}${cont[k] ? ` <span style="opacity:.7">${cont[k]}</span>` : ''}</button>`).join('')}</div></div>
      <div class="card lista" style="padding:6px 12px">${vis.map(linhaFat).join('') || vazioFaturas()}</div>`;
    $('#ext').onclick = () => extrato();
    $('#vCarne').onclick = () => { S.vista = 'carne'; pgFaturas(); };
    if ($('#selSis')) $('#selSis').onchange = (e) => { S.emp = e.target.value; pgFaturas(); };
    $$('[data-seg]').forEach((b) => (b.onclick = () => { S.seg = b.dataset.seg; pgFaturas(); }));
    ligarFaturas($('#pg'));
  };
  pgCarne = async function () {
    const l = (S.dados.empresas || []).filter((e) => e.liberado);
    if (!S.empCarne || !l.some((e) => e.matricula === S.empCarne)) S.empCarne = l.length > 1 ? (S.emp && l.some((e) => e.matricula === S.emp) ? S.emp : S.dados.cliente.matricula) : '';
    $('#pg').innerHTML = `<button class="pv-voltar" id="volF">${I.voltar} Voltar para as faturas</button>${cabFaturas('Cada parcela em aberto com o código de barras do boleto e o QR Code do PIX.', 'Carnê')}
      <div class="pv-filtros">${seletorSistema(S.empCarne, false)}<span id="cnImp"></span></div>
      <div id="cn"><div class="carregando" style="min-height:260px"><div><div class="giro"></div>Montando o seu carnê…</div></div></div>`;
    $('#volF').onclick = () => { S.vista = ''; pgFaturas(); };
    $('#ext').onclick = () => extrato();
    if ($('#selSis')) $('#selSis').onchange = (e) => { S.empCarne = e.target.value; pgCarne(); };
    let r; try { r = await api('carne', S.empCarne ? { matricula: S.empCarne } : {}); } catch (e) { $('#cn').innerHTML = `<div class="msg">${esc(e.message)}</div>`; return; }
    if (!$('#cn')) return;
    if (!r.parcelas.length) {
      const c = S.dados.cliente, pv = proxVenc(c.diaVencimento);
      $('#cn').innerHTML = `<div class="card pv-vazio"><div class="ic">${I.carne}</div><h3>Nenhuma parcela para o carnê</h3><p>O carnê mostra só as parcelas em aberto. Quando as próximas mensalidades forem geradas, elas aparecem aqui para imprimir.</p>
        ${c.valorMensal && (!S.empCarne || S.empCarne === c.matricula) ? `<div class="prox">${I.cal}<span><small>Próximo vencimento</small><b>${brl(c.valorMensal)} por volta de ${dataBr(pv)}</b></span></div>` : ''}</div>`;
      return;
    }
    const c = r.cliente, e = r.empresa;
    $('#cnImp').innerHTML = `<button class="bt" id="imprimir">${I.imp} Imprimir carnê (${r.parcelas.length} parcela${r.parcelas.length === 1 ? '' : 's'})</button>`;
    $('#cn').innerHTML = r.parcelas.map((p, i) => { const a = p.asaas || {}; return `<div class="lamina"><div class="canh"><span class="lbl">Recibo do pagador</span><b>Parcela ${i + 1}/${r.parcelas.length}</b><div class="lbl" style="margin-top:6px">Vencimento</div><div class="val">${dataBr(p.vencimento)}</div><div class="lbl">Valor</div><div class="val">${brl(p.valor)}</div><div class="lbl">Matrícula</div><div>${esc(c.matricula)}</div></div>
      <div class="prin"><div><div style="display:flex;justify-content:space-between;gap:8px"><div><div class="lbl">Beneficiário</div><div class="val">${esc(e.razao || e.nome || 'NEXUM')}</div></div><div style="text-align:right"><div class="lbl">Vencimento</div><div class="val">${dataBr(p.vencimento)}</div></div></div>
        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:4px"><div><div class="lbl">Pagador</div><div>${esc(c.razao || c.nome)} · ${esc(docFmt(c.doc))}</div></div><div style="text-align:right"><div class="lbl">Valor</div><div class="val">${brl(p.valor)}</div></div></div>
        <div class="lbl" style="margin-top:6px">${esc(p.competencia ? 'Mensalidade ' + nomeComp(p.competencia) : p.descricao)} · ${esc(c.sistema)}</div>
        ${a.linhaDigitavel ? `<div class="ld">${esc(ldFmt(a.linhaDigitavel))}</div><div class="barras">${barrasSvg(a.codigoBarras)}</div>` : '<div class="lbl" style="color:#B45309;margin-top:8px">Boleto ainda não disponível para esta parcela. Use o PIX ou fale com o suporte.</div>'}</div>
        <div class="qrp">${a.pixImg ? `<img alt="PIX" src="data:image/png;base64,${a.pixImg}"><div>Pague com PIX</div>` : ''}</div></div></div>`; }).join('');
    $('#imprimir').onclick = () => imprimirCarne(r);
  };

  /* ---------- fatura: alça do painel e comprovante para compartilhar ---------- */
  const _folha = folha;
  folha = function (html) { const m = _folha(html); m.querySelector('.folha')?.insertAdjacentHTML('afterbegin', '<div class="pv-alca" aria-hidden="true"></div>'); return m; };
  const _abrirFatura = abrirFatura;
  abrirFatura = async function (f) {
    await _abrirFatura(f);
    if (!f || f.situacao !== 'PAGA') return;
    const m = [...document.querySelectorAll('.fundo-m')].pop(), rec = m && $('#rec', m); if (!rec) return;
    const texto = `Comprovante NEXUM PAY\n${S.dados.cliente.nome}\n${sisDe(f)} · ${f.competencia ? 'Mensalidade ' + nomeComp(f.competencia) : f.descricao}\nValor pago: ${brl(f.valorPago ?? f.valor)}\nPago em ${dataBr(f.pagoData)}${f.forma ? ' · ' + f.forma : ''}\nRecibo ${f.recibo || ''}`;
    rec.insertAdjacentHTML('afterend', `<div class="grade" style="grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><a class="bt sec" style="text-decoration:none" id="cpWa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(texto)}">${I.zap} Enviar no WhatsApp</a><button class="bt sec" id="cpCp">${I.partilha} Compartilhar</button></div>`);
    $('#cpCp', m).onclick = async () => { if (navigator.share) { try { await navigator.share({ title: 'Comprovante NEXUM PAY', text: texto }); } catch (e) { } } else copiar(texto, 'Comprovante copiado!'); };
  };

  /* ---------- Suporte: conversa em tela cheia, atendente pelo nome, WhatsApp e e-mail ---------- */
  const _pgSuporte = pgSuporte;
  pgSuporte = async function () {
    const p = _pgSuporte();
    const sup = $('#pg .sup'); if (sup) {
      sup.classList.add('pv-sup');
      $('#pg .sup-aviso')?.classList.add('pv-sup-aviso');
      const k = contatoNexum();
      const contatos = `${k.wa ? `<a class="wa" href="${esc(k.wa)}" target="_blank" rel="noopener">${I.zap} WhatsApp</a>` : ''}${k.email ? `<a class="em" href="mailto:${esc(k.email)}">${I.email} E-mail</a>` : ''}${k.tel ? `<a class="tel" href="tel:+55${esc(k.tel)}">${I.fone} Ligar ${esc(k.telFmt)}</a>` : ''}`;
      const cont = $('.sup-contato', sup);
      if (cont) cont.innerHTML = `<h3>Atendimento</h3><div class="pv-hor"><div><span>Assistente</span><b>24 horas</b></div><div><span>Equipe NEXUM</span><b>Horário comercial</b></div></div>
        <p class="s" style="margin-top:10px">A resposta da equipe fica guardada aqui. Você pode fechar o app e voltar depois.</p>${contatos ? `<div class="pv-cont">${contatos}</div>` : ''}`;
      const cab = $('.chat-cab', sup);
      if (cab && (k.wa || k.email)) $('#novo', cab).insertAdjacentHTML('beforebegin', `<span class="pv-mini-cont">${k.wa ? `<a class="ic-bt" href="${esc(k.wa)}" target="_blank" rel="noopener" aria-label="WhatsApp da NEXUM">${I.zap}</a>` : ''}${k.email ? `<a class="ic-bt" href="mailto:${esc(k.email)}" aria-label="E-mail da NEXUM">${I.email}</a>` : ''}</span>`);
    }
    return p;
  };
  const _desenharChat = desenharChat;
  desenharChat = function () {
    if (S.chat) { const a = nomeAtendente(S.chat.atendente); S.chat = { ...S.chat, atendente: a, msgs: S.chat.msgs.map((m) => (m.de === 'equipe' ? { ...m, por: nomeAtendente(m.por) || 'Atendente' } : m)) }; }
    _desenharChat();
    const ch = S.chat; if (ch && $('#chs')) { if (ch.status === 'ATENDIMENTO') $('#chs').textContent = ch.atendente ? `${ch.atendente} · Equipe NEXUM · em atendimento` : 'Equipe NEXUM · em atendimento'; else if (ch.status === 'BOT') $('#chs').textContent = 'Assistente on-line 24 horas · equipe em horário comercial'; }
  };

  /* ---------- Perfil: empresa, usuários, segurança e aparência ---------- */
  pgPerfil = function () {
    const c = S.dados.cliente, sec = S.perfilSec || 'empresa', k = contatoNexum();
    const SECS = [['empresa', 'Empresa', I.id], ['usuarios', 'Usuários', I.grupo], ['seguranca', 'Segurança', I.escudo], ['aparencia', 'Aparência', I.sol]];
    let corpo = '';
    if (sec === 'empresa') {
      corpo = `<div class="card pv-bloco"><h3>Dados da empresa</h3><p class="s">Para mudar algum dado, fale com o suporte.</p><div class="info">
        <div><small>Nome</small><b>${esc(c.nome)}</b></div><div><small>CNPJ / CPF</small><b>${esc(docFmt(c.doc)) || '—'}</b></div><div><small>Matrícula</small><b>${esc(c.matricula)}</b></div><div><small>Sistema</small><b>${esc(c.sistema)}</b></div>
        <div><small>Mensalidade</small><b>${brl(c.valorMensal)}</b></div><div><small>Vencimento</small><b>todo dia ${esc(c.diaVencimento)}</b></div><div><small>E-mail</small><b style="word-break:break-all">${esc(c.email || '—')}</b></div><div><small>Responsável</small><b>${esc(c.responsavel || '—')}</b></div></div></div>
        ${multi() ? `<div class="card pv-bloco"><h3>Sistemas neste CNPJ</h3><p class="s">Todos aparecem juntos quando você entra com o CNPJ.</p><div class="emps">${S.dados.empresas.map((e) => `<div class="emp" style="cursor:default"><span class="ic">${I[ICO_ORG[e.origem]] || I.id}</span><span class="m"><b>${esc(e.sistema)}</b><small>${esc(e.matricula)}${e.plano ? ' · ' + esc(e.plano) : ''}</small></span><span class="v">${e.liberado ? '<span class="chip ok">Liberado</span>' : '<span class="chip warn">Aguardando</span>'}</span></div>`).join('')}</div></div>` : ''}`;
    } else if (sec === 'usuarios') {
      const ini = esc((c.responsavel || c.nome || '?').trim().slice(0, 1).toUpperCase());
      corpo = `<div class="card pv-bloco"><h3>Quem acessa o Nexum Pay</h3><p class="s">O acesso é da empresa: entra quem tem o CNPJ e a senha.</p>
        <div class="pv-usu"><span class="av">${ini}</span><span class="m"><b>${esc(c.responsavel || c.nome)}</b><small>${esc(c.email || 'e-mail não cadastrado')}</small></span><span class="chip">Responsável</span></div>
        <div class="aviso" style="margin-top:14px">${I.grupo}<span>Quer dar acesso a outra pessoa da empresa, como o contador? Peça pelo suporte.</span></div>
        <button class="bt sec" id="irSup" style="margin-top:4px">${I.chat} Falar com o suporte</button></div>`;
    } else if (sec === 'seguranca') {
      corpo = `<div class="card pv-bloco"><h3>Trocar a senha</h3><p class="s">A nova senha vale para todos os sistemas deste CNPJ.</p><div id="m"></div>
        <form id="fs" autocomplete="off"><label class="campo">${I.lock}<input id="at" type="password" placeholder="Senha atual" required autocomplete="current-password"></label>
          <label class="campo">${I.lock}<input id="n1" type="password" placeholder="Nova senha" required autocomplete="new-password"><button type="button" class="olho" aria-label="Mostrar senha">${I.eye}</button></label>
          <label class="campo">${I.lock}<input id="n2" type="password" placeholder="Confirme a nova senha" required autocomplete="new-password"></label>
          <ul class="pv-reqs" id="reqs"><li data-r="tam"><i></i>De 6 a 32 caracteres</li><li data-r="esp"><i></i>Sem espaços</li><li data-r="dif"><i></i>Diferente da senha atual</li><li data-r="igual"><i></i>As duas novas senhas são iguais</li></ul>
          <button class="bt bloco" id="salvaS" disabled>Salvar a nova senha</button></form></div>
        <div class="card pv-bloco"><h3>Sair</h3><p class="s">Saia deste aparelho quando ele não for só seu.</p><button class="bt sec" id="sair2">${I.sair} Sair do Nexum Pay</button></div>`;
    } else {
      const t = temaEscolhido();
      corpo = `<div class="card pv-bloco"><h3>Aparência</h3><p class="s">Escolha como o app aparece neste aparelho.</p><div class="pv-temas">${[['escuro', 'Escuro', I.lua], ['claro', 'Claro', I.sol], ['auto', 'Automático', I.auto]].map(([kk, n, ic]) => `<button class="${t === kk ? 'on' : ''}" data-tema="${kk}">${ic}${n}</button>`).join('')}</div>
        <p class="dica" style="margin:12px 0 0">No automático, o app segue o modo claro ou escuro do celular.</p></div>`;
    }
    $('#pg').innerHTML = `<div class="topo"><div><h1>Perfil</h1><p>${esc(c.nome)}</p></div></div><div class="pv-perfil"><nav class="pv-psec">${SECS.map(([kk, n, ic]) => `<button class="${sec === kk ? 'on' : ''}" data-ps="${kk}">${ic}${n}</button>`).join('')}</nav><div>${corpo}
      ${k.telFmt || k.email ? `<p class="dica" style="margin:4px 0 0">NEXUM: ${esc([k.telFmt, k.email].filter(Boolean).join(' · '))}</p>` : ''}</div></div>`;
    $$('[data-ps]').forEach((b) => (b.onclick = () => { S.perfilSec = b.dataset.ps; pgPerfil(); }));
    $$('[data-tema]').forEach((b) => (b.onclick = () => { localStorage.setItem(TEMA_K, b.dataset.tema); aplicarTema(); pgPerfil(); }));
    if ($('#irSup')) $('#irSup').onclick = () => { S.aba = 'suporte'; render(); };
    if ($('#sair2')) $('#sair2').onclick = () => sair();
    const fs = $('#fs'); if (!fs) return;
    const conferir = () => { const a = $('#at').value, n = $('#n1').value, n2 = $('#n2').value, ok = { tam: n.length >= 6 && n.length <= 32, esp: !!n && !/\s/.test(n), dif: !!n && n !== a, igual: !!n && n === n2 };
      $$('#reqs li').forEach((li) => li.classList.toggle('ok', ok[li.dataset.r])); $('#salvaS').disabled = !(a && Object.values(ok).every(Boolean)); $('#m').innerHTML = ''; };
    ['#at', '#n1', '#n2'].forEach((s) => ($(s).oninput = conferir));
    $('.olho', fs).onclick = () => { const t = $('#n1').type === 'password' ? 'text' : 'password'; $('#n1').type = t; $('#n2').type = t; };
    fs.onsubmit = async (ev) => { ev.preventDefault(); const b = $('#salvaS'); b.disabled = true; b.textContent = 'Salvando…';
      try { const r = await api('trocarSenha', { atual: $('#at').value, nova: $('#n1').value }); guardarToken(r.token); $('#m').innerHTML = '<div class="msg ok">Senha trocada com sucesso.</div>'; fs.reset(); conferir(); }
      catch (er) { $('#m').innerHTML = `<div class="msg">${esc(er.message)}</div>`; }
      b.textContent = 'Salvar a nova senha'; };
  };

  aplicarTema();
  // se a primeira tela já apareceu antes deste arquivo chegar, desenha de novo no visual novo
  if (S.dados && $('#raiz .app')) render();
  else if (!S.token && $('#raiz .ent #f') && !$('#raiz .ent #m .msg')) telaEntrar();
})();
