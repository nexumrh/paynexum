/* ============================================================ NEXUM PAY · Portal do Dono · visual novo (20/12/2026)
   Briefing "Nexum Pay · Portfólio de telas e briefing de melhorias". Só telas: barra de alertas no topo,
   busca de clientes, ações rápidas, cartões clicáveis, gráfico com estado vazio e modo escuro.
   Nada muda no servidor. Para voltar como era: tirar a linha <script src="dono-visual-20dez.js"> do dono/index.html. */
'use strict';
(function () {
  if (typeof render !== 'function' || typeof S !== 'object') return;
  const H = document.documentElement; H.classList.add('dv');
  const TEMA_K = 'npay:donoTema';
  const aplicarTema = () => H.classList.toggle('dk', localStorage.getItem(TEMA_K) === 'escuro');
  aplicarTema();
  Object.assign(IC, {
    busca: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    alerta: I('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>'),
    info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>'),
    lua: I('<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>'),
    sol: I('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
    xis: I('<path d="M6 6l12 12M18 6 6 18"/>'),
    seta: I('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    raio: I('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
    zap: I('<path d="M20.5 3.5A11 11 0 0 0 3.6 17.2L2.5 21.5l4.4-1.1A11 11 0 0 0 20.5 3.5z"/>'),
    cnpj: I('<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>'),
    gerar: I('<path d="M12 5v14M5 12h14"/>'),
  });

  const css = `
html.dv{--fundo:#F4F7FC;--card:#fff;--linha:#E4EAF4;--linha2:#EEF2F9;--txt:#0B1530;--mut:#5E6E8E;--sup2:#F7F9FD;--azulSu:#EAF1FF;--azulTx:#1554D6;--sombra:0 1px 2px #0B15300A,0 4px 14px #0B153008}
html.dv.dk{--fundo:#060E24;--card:#0C1834;--linha:#1B2C57;--linha2:#15244A;--txt:#ECF2FF;--mut:#93A5CC;--sup2:#0F1D40;--azulSu:#12285A;--azulTx:#8FB8FF;--sombra:0 1px 2px #0006,0 6px 18px #0004}
html.dv body{background:var(--fundo);color:var(--txt)}
html.dv .lado{background:linear-gradient(180deg,#050E26,#071434);border-right:1px solid #0F1E48}
html.dv .nav{border-radius:10px;padding:9px 12px;font-size:13.5px}
html.dv .nav.on{background:#1663F02B;box-shadow:inset 3px 0 0 #2E8BFF}
html.dv main{padding:22px 30px 60px}
html.dv .topo h1{font-size:24px;letter-spacing:-.01em}html.dv .topo p{color:var(--mut)}
html.dv .card{background:var(--card);border:1px solid var(--linha);border-radius:18px;box-shadow:var(--sombra)}
html.dv .kpi.azul{background:radial-gradient(300px 160px at 100% 0%,#5AB8FF40,transparent 60%),linear-gradient(135deg,#1F6BFF,#0B2F86);border:0}
html.dv .bt{border-radius:11px}
html.dv .bt.sec{background:var(--card);color:var(--txt);border:1px solid var(--linha)}
html.dv .bt.sec:hover{border-color:#1663F0}
html.dv .inp{background:var(--card);color:var(--txt);border:1px solid var(--linha)}
html.dv th{color:var(--mut);background:var(--sup2);position:sticky;top:0;z-index:1}
html.dv thead tr th:first-child{border-top-left-radius:10px}html.dv thead tr th:last-child{border-top-right-radius:10px}
html.dv td{border-bottom:1px solid var(--linha2)}html.dv tbody tr:hover{background:var(--sup2)}
html.dv .s{color:var(--mut)}
html.dv .abas button{background:var(--card);border:1px solid var(--linha);color:var(--txt)}
html.dv .abas button.on{background:#0B1530;color:#fff;border-color:#0B1530}
html.dv.dk .abas button.on{background:#2F7BFF;border-color:#2F7BFF}
html.dv .mini div,html.dv .dados div{background:var(--sup2)}
html.dv .barra{background:var(--linha2)}
html.dv .vazio{color:var(--mut)}
/* modo escuro: o que estava fixo em branco */
html.dv.dk .md,html.dv.dk .ent .form{background:var(--card);color:var(--txt)}
html.dv.dk .md .x{background:var(--sup2);color:var(--txt)}
html.dv.dk .md .cab,html.dv.dk .md .rod{border-color:var(--linha)}
html.dv.dk .ficha-top{background:var(--sup2);border-color:var(--linha)}
html.dv.dk .nf-res,html.dv.dk .ms{background:var(--sup2);border-color:var(--linha)}
html.dv.dk .b.cliente{background:var(--card);border-color:var(--linha)}html.dv.dk .b.bot{background:#1E2A5A;color:#C7D2FE}
html.dv.dk .sup .it{border-color:var(--linha2)}html.dv.dk .sup .it.on,html.dv.dk .sup .it:hover{background:var(--azulSu)}
html.dv.dk .prontas button{background:var(--card);border-color:var(--linha);color:var(--txt)}
html.dv.dk .pill{background:#1B2C57;color:#C9D7F5}html.dv.dk .pill.ok{background:#0D3322;color:#86EFAC}html.dv.dk .pill.bad{background:#43141D;color:#FCA5A5}html.dv.dk .pill.warn{background:#3F2E0B;color:#FDE68A}html.dv.dk .pill.azul{background:#12285A;color:#9CC3FF}html.dv.dk .pill.mut{background:#15244A;color:#93A5CC}
html.dv.dk .msg{background:#43141D;color:#FCA5A5;border-color:#7F1D1D}html.dv.dk .msg.ok{background:#0D3322;color:#86EFAC;border-color:#166534}html.dv.dk .msg.info{background:#12285A;color:#BFD6FF;border-color:#23458F}
html.dv.dk .graf .bs i{background:#2A3F78}
html.dv.dk [style*="background:#fff"],html.dv.dk [style*="background: #fff"]{background:var(--card)!important}
html.dv.dk [style*="background:#F8FAFC"],html.dv.dk [style*="background:#F7F9FD"],html.dv.dk [style*="background:#F1F5F9"],html.dv.dk [style*="background:#EFF6FF"]{background:var(--sup2)!important}
html.dv.dk .bt.bad{background:transparent;border-color:#7F1D1D;color:#FCA5A5}
html.dv.dk input,html.dv.dk select,html.dv.dk textarea{color-scheme:dark}
html.dv.dk select.inp option{background:var(--card)}
/* barra do topo */
.dv-col{min-width:0;display:flex;flex-direction:column}
.dv-top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:12px;padding:12px 30px;background:color-mix(in srgb,var(--fundo) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--linha)}
.dv-busca{position:relative;flex:1;max-width:520px}
.dv-busca .ico{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--mut)}
.dv-busca input{width:100%;border:1px solid var(--linha);background:var(--card);color:var(--txt);border-radius:12px;padding:10px 12px 10px 38px;outline:none}
.dv-busca input:focus{border-color:#1663F0;box-shadow:0 0 0 3px #1663F022}
.dv-busca kbd{position:absolute;right:10px;top:50%;transform:translateY(-50%);font:600 11px Inter;color:var(--mut);border:1px solid var(--linha);border-radius:6px;padding:1px 6px;background:var(--sup2)}
.dv-res{position:absolute;left:0;right:0;top:calc(100% + 6px);background:var(--card);border:1px solid var(--linha);border-radius:14px;box-shadow:0 20px 50px #0B153026;max-height:420px;overflow:auto;padding:6px;display:none}
.dv-res.on{display:block}
.dv-res button{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:none;border-radius:10px;padding:9px 10px;color:var(--txt)}
.dv-res button:hover,.dv-res button.foco{background:var(--azulSu)}
.dv-res .av2{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#fff;font:700 13px Poppins;flex:none}
.dv-res .m{flex:1;min-width:0}.dv-res b{display:block;font-size:13.5px}.dv-res small{color:var(--mut);font-size:12px}
.dv-res .vz{padding:14px;color:var(--mut);text-align:center}
.dv-ic{width:40px;height:40px;border-radius:12px;border:1px solid var(--linha);background:var(--card);color:var(--txt);display:grid;place-items:center;position:relative}
.dv-ic:hover{border-color:#1663F0}.dv-ic .n2{position:absolute;top:-5px;right:-5px;background:#DC2626;color:#fff;border-radius:999px;font-size:10.5px;font-weight:700;padding:0 6px;line-height:17px}
.dv-hoje{margin-left:auto;color:var(--mut);font-size:12.5px;white-space:nowrap}
/* alertas */
.dv-alertas{display:flex;flex-direction:column;gap:8px;padding:14px 30px 0}
.dv-alertas:empty{display:none}
.dv-al{display:flex;align-items:center;gap:12px;border-radius:14px;padding:10px 12px 10px 14px;border:1px solid;font-size:13.5px}
.dv-al .ico{flex:none}.dv-al .t{flex:1;min-width:0}.dv-al .t b{margin-right:4px}
.dv-al.bad{background:#FEF2F2;border-color:#FECACA;color:#991B1B}.dv-al.warn{background:#FFFBEB;border-color:#FDE68A;color:#92400E}.dv-al.info{background:#EFF6FF;border-color:#BFDBFE;color:#1E40AF}
html.dv.dk .dv-al.bad{background:#2A1018;border-color:#5C1A26;color:#FCA5A5}html.dv.dk .dv-al.warn{background:#2A210B;border-color:#5A4512;color:#FDE68A}html.dv.dk .dv-al.info{background:#0F1F48;border-color:#23458F;color:#BFD6FF}
.dv-al .ac{border:0;background:#ffffffb3;color:inherit;font-weight:700;border-radius:9px;padding:6px 11px;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
html.dv.dk .dv-al .ac{background:#ffffff14}
.dv-al .fx{border:0;background:none;color:inherit;opacity:.6;padding:4px;display:grid;place-items:center}.dv-al .fx:hover{opacity:1}
.dv-al .fx svg{width:16px;height:16px}
/* visão geral */
.dv-rapidas{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:0 0 14px}
.dv-rapida{display:flex;align-items:center;gap:12px;text-align:left;border:1px solid var(--linha);background:var(--card);border-radius:14px;padding:12px 14px;color:var(--txt);box-shadow:var(--sombra)}
.dv-rapida:hover{border-color:#1663F0;transform:translateY(-1px)}
.dv-rapida span:first-child{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;background:var(--azulSu);color:var(--azulTx);flex:none}
.dv-rapida b{display:block;font-size:13.5px}.dv-rapida small{color:var(--mut);font-size:12px}
.dv-clic{cursor:pointer;transition:transform .15s,box-shadow .15s}.dv-clic:hover{transform:translateY(-2px);box-shadow:0 10px 26px #0B153018}
.dv-clic .ver{display:flex;width:max-content;align-items:center;gap:4px;font-size:12px;font-weight:700;margin-top:6px;opacity:.85}.dv-clic .ver svg{width:14px;height:14px}
.dv-vazio-graf{height:210px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;color:var(--mut);background:repeating-linear-gradient(0deg,transparent,transparent 41px,var(--linha2) 41px,var(--linha2) 42px);border-radius:12px;margin-top:8px}
.dv-vazio-graf b{color:var(--txt)}
.dv-delta{display:inline-flex;align-items:center;gap:3px;font-size:12px;font-weight:700;border-radius:999px;padding:1px 8px;margin-left:6px}
.dv-delta.up{background:#DCFCE7;color:#166534}.dv-delta.dn{background:#FEE2E2;color:#991B1B}
html.dv.dk .dv-delta.up{background:#0D3322;color:#86EFAC}html.dv.dk .dv-delta.dn{background:#43141D;color:#FCA5A5}
@media(max-width:1000px){.dv-top{padding:10px 16px;flex-wrap:wrap}.dv-hoje{display:none}.dv-alertas{padding:10px 16px 0}.dv-rapidas{grid-template-columns:1fr 1fr}.dv-al{flex-wrap:wrap}}
`;
  const st = document.createElement('style'); st.id = 'dv-estilo'; st.textContent = css; document.head.appendChild(st);

  /* ---------- dados das telas novas (com cache curto) ---------- */
  const CACHE = {};
  async function pegar(rota, d = {}, ms = 60000) {
    const k = rota + JSON.stringify(d), c = CACHE[k];
    if (c && Date.now() - c.em < ms) return c.v;
    const v = await api(rota, d); CACHE[k] = { v, em: Date.now() }; return v;
  }
  const limparCache = () => Object.keys(CACHE).forEach((k) => delete CACHE[k]);
  const ignorados = () => { try { return JSON.parse(sessionStorage.getItem('npay:alertasFechados') || '[]'); } catch (e) { return []; } };
  const ignorar = (id) => sessionStorage.setItem('npay:alertasFechados', JSON.stringify([...new Set([...ignorados(), id])]));
  const ir = (pg, extra) => { Object.assign(S, extra || {}); S.pg = pg; location.hash = pg; render(); };

  /* ---------- barra de alertas ---------- */
  async function montarAlertas() {
    const el = $('#dvAlertas'); if (!el) return;
    const mesAtual = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 7);
    const [p, cfg, cls, integ, nts] = await Promise.all([pegar('painel', { mes: mesAtual }).catch(() => null), pegar('config').catch(() => null), pegar('clientes').catch(() => null), pegar('integracoes', {}, 10 * 60000).catch(() => null), pegar('notas', { mes: '', origem: '', situacao: '' }, 120000).catch(() => null)]);
    const l = [], c = cfg?.config || {}, itens = cls?.itens || [];
    if (integ && !(integ.whatsapp?.crm || integ.whatsapp?.brevo)) l.push({ id: 'wa', t: 'bad', ic: IC.zap, txt: '<b>WhatsApp desconectado.</b> As cobranças e avisos por WhatsApp ficam na fila até ele conectar.', ac: 'Ver integrações', pg: 'config' });
    if (p) {
      const cobra = (o) => o === 'AVULSO' || !!c.origens?.[o]?.cobrar;
      const semFat = p.origens.filter((o) => cobra(o.origem) && o.clientes > 0 && !o.esperado);
      if (semFat.length) l.push({ id: 'mes-' + p.mes, t: 'warn', ic: IC.faturas, txt: `<b>Mensalidades de ${nomeComp(p.mes)} ainda não geradas</b> para ${semFat.map((o) => `${esc(o.nome)} (${o.clientes} cliente${o.clientes === 1 ? '' : 's'})`).join(', ')}. Por isso o esperado do mês aparece zerado.`, ac: 'Gerar mensalidades', pg: 'faturas' });
      if (p.total.atrasados) l.push({ id: 'atraso', t: 'bad', ic: IC.alerta, txt: `<b>${p.total.atrasados} cliente${p.total.atrasados === 1 ? '' : 's'} com fatura vencida,</b> somando ${brl(p.total.emAtraso)}.`, ac: 'Ver atrasados', pg: 'clientes', extra: { org: 'TODOS', filtro: 'ATRASADO', busca: '' } });
    }
    if (nts?.contagem?.ERRO) l.push({ id: 'nf', t: 'bad', ic: IC.notas, txt: `<b>${nts.contagem.ERRO} nota${nts.contagem.ERRO === 1 ? '' : 's'} fiscal${nts.contagem.ERRO === 1 ? '' : 'is'} com erro.</b> O cliente ainda não recebeu a nota.`, ac: 'Ver notas com erro', pg: 'notas', extra: { nSit: 'ERRO' } });
    if (cfg && !String(c.empresa?.cnpj || '').replace(/\D/g, '')) l.push({ id: 'cnpj', t: 'warn', ic: IC.cnpj, txt: '<b>CNPJ da empresa emissora em branco.</b> Ele sai no recibo, no carnê e na nota fiscal.', ac: 'Preencher', pg: 'config' });
    const lib = itens.filter((x) => x.situacaoAcesso === 'LIBERADO'), sem = lib.filter((x) => !x.senhaTrocada);
    if (sem.length) l.push({ id: 'senha', t: 'info', ic: IC.acessos, txt: `<b>${sem.length} de ${lib.length} cliente${lib.length === 1 ? '' : 's'} liberado${lib.length === 1 ? '' : 's'} ainda não criaram a senha do app.</b> Dá para reenviar o acesso por e-mail e WhatsApp.`, ac: 'Ver quem falta', pg: 'clientes', extra: { org: 'TODOS', filtro: 'SEM_SENHA', busca: '' } });
    const zero = itens.filter((x) => !(Number(x.valorMensal) > 0) || /teste|robô|robo/i.test(x.nome || ''));
    if (zero.length) l.push({ id: 'zero', t: 'info', ic: IC.info, txt: `<b>${zero.length} cliente${zero.length === 1 ? '' : 's'} com mensalidade R$ 0,00 ou nome de teste.</b> Confira se são contas internas: ${zero.slice(0, 4).map((x) => esc(x.nome)).join(', ')}${zero.length > 4 ? '…' : ''}.`, ac: 'Ver clientes', pg: 'clientes', extra: { org: 'TODOS', filtro: 'TODOS', busca: '' } });
    const fech = ignorados(), vis = l.filter((a) => !fech.includes(a.id));
    S.dvAlertas = l.length;
    const n = $('#dvSino .n2'); if (n) { n.textContent = l.length; n.hidden = !l.length; }
    if (!$('#dvAlertas')) return;
    // a lista inteira aparece na Visão geral; nas outras telas, só quando toca no aviso do topo
    if (!['geral', ''].includes(S.pg || '') && !S.dvVerAlertas) { $('#dvAlertas').innerHTML = ''; return; }
    $('#dvAlertas').innerHTML = vis.map((a, i) => `<div class="dv-al ${a.t}" role="status">${a.ic}<span class="t">${a.txt}</span><button class="ac" data-al="${i}">${esc(a.ac)} ${IC.seta}</button><button class="fx" data-fx="${esc(a.id)}" aria-label="Esconder este aviso" title="Esconder até sair">${IC.xis}</button></div>`).join('');
    $$('[data-al]', $('#dvAlertas')).forEach((b) => (b.onclick = () => { const a = vis[+b.dataset.al]; ir(a.pg, a.extra); }));
    $$('[data-fx]', $('#dvAlertas')).forEach((b) => (b.onclick = () => { ignorar(b.dataset.fx); b.closest('.dv-al').remove(); }));
  }

  /* ---------- busca de clientes ---------- */
  function ligarBusca() {
    const inp = $('#dvBusca'), res = $('#dvRes'); if (!inp) return;
    let foco = -1, lista = [];
    const desenhar = async () => {
      const q = inp.value.trim().toLowerCase(), qd = q.replace(/\D/g, '');
      if (q.length < 2) { res.classList.remove('on'); return; }
      let itens = []; try { itens = (await pegar('clientes')).itens; } catch (e) { res.innerHTML = `<div class="vz">${esc(e.message)}</div>`; res.classList.add('on'); return; }
      lista = itens.filter((c) => [c.nome, c.razao, c.matricula, c.email, c.responsavel].join(' ').toLowerCase().includes(q) || (qd.length >= 3 && String(c.doc || '').includes(qd))).slice(0, 8);
      foco = -1;
      res.innerHTML = lista.length ? lista.map((c, i) => { const o = ORG[c.origem] || ORG.AVULSO; return `<button data-i="${i}"><span class="av2" style="background:${o[1]}">${esc((c.nome || '?').slice(0, 1).toUpperCase())}</span><span class="m"><b>${esc(c.nome)}</b><small>${esc(c.matricula)} · ${esc(docFmt(c.doc))} · ${esc(o[0])}</small></span>${pill(COB, c.cobranca)}</button>`; }).join('') : '<div class="vz">Nenhum cliente encontrado.</div>';
      res.classList.add('on');
      $$('[data-i]', res).forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); abrir(lista[+b.dataset.i]); }));
    };
    const abrir = (c) => { if (!c) return; res.classList.remove('on'); inp.value = ''; inp.blur(); ficha(c.matricula); };
    inp.oninput = () => { clearTimeout(S.dvBt); S.dvBt = setTimeout(desenhar, 180); };
    inp.onfocus = () => { if (inp.value.trim().length >= 2) desenhar(); };
    inp.onblur = () => setTimeout(() => res.classList.remove('on'), 150);
    inp.onkeydown = (e) => {
      const bs = $$('[data-i]', res);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!bs.length) return; foco = (foco + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.classList.toggle('foco', i === foco)); }
      else if (e.key === 'Enter') { e.preventDefault(); abrir(lista[foco >= 0 ? foco : 0]); }
      else if (e.key === 'Escape') { inp.value = ''; res.classList.remove('on'); inp.blur(); }
    };
  }
  document.addEventListener('keydown', (e) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && $('#dvBusca')) { e.preventDefault(); $('#dvBusca').focus(); } });

  /* ---------- estrutura: barra do topo + alertas antes da página ---------- */
  const _render = render;
  render = function () {
    S.dvVerAlertas = false;
    _render();
    const main = $('#pg'); if (!main || main.parentElement.classList.contains('dv-col')) return;
    const col = document.createElement('div'); col.className = 'dv-col';
    main.replaceWith(col);
    const hj = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    col.innerHTML = `<div class="dv-top"><div class="dv-busca">${IC.busca}<input id="dvBusca" placeholder="Buscar cliente por nome, CNPJ, matrícula ou e-mail" autocomplete="off" aria-label="Buscar cliente"><kbd>/</kbd><div class="dv-res" id="dvRes"></div></div>
      <span class="dv-hoje">${esc(hj)}</span>
      <button class="dv-ic" id="dvSino" title="Avisos" aria-label="Avisos">${IC.alerta}<span class="n2" hidden></span></button>
      <button class="dv-ic" id="dvTema" title="${H.classList.contains('dk') ? 'Modo claro' : 'Modo escuro'}" aria-label="Trocar o modo claro ou escuro">${H.classList.contains('dk') ? IC.sol : IC.lua}</button></div>
      <div class="dv-alertas" id="dvAlertas"></div>`;
    col.appendChild(main);
    $('#dvTema').onclick = () => { localStorage.setItem(TEMA_K, H.classList.contains('dk') ? 'claro' : 'escuro'); aplicarTema(); const b = $('#dvTema'); b.innerHTML = H.classList.contains('dk') ? IC.sol : IC.lua; b.title = H.classList.contains('dk') ? 'Modo claro' : 'Modo escuro'; };
    $('#dvSino').onclick = () => { const aberto = !!$('#dvAlertas .dv-al'); if (aberto && S.pg !== 'geral') { S.dvVerAlertas = false; $('#dvAlertas').innerHTML = ''; return; } S.dvVerAlertas = true; sessionStorage.removeItem('npay:alertasFechados'); montarAlertas(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    ligarBusca();
    montarAlertas().catch(() => null);
  };

  /* ---------- visão geral: ações rápidas, cartões clicáveis, comparação e gráfico vazio ---------- */
  const _pgGeral = pgGeral;
  pgGeral = async function () {
    await _pgGeral();
    if (!['geral', ''].includes(S.pg || '')) return; // o Plano Fidelidade também passa por aqui
    const pg = $('#pg'); if (!pg || !$('.kpi', pg)) return;
    const p = await pegar('painel', { mes: S.mes }, 5000).catch(() => null);
    // ações rápidas
    $('.topo', pg).insertAdjacentHTML('afterend', `<div class="dv-rapidas">
      <button class="dv-rapida" data-ir="faturas"><span>${IC.gerar}</span><span><b>Gerar mensalidades</b><small>Faturas e boletos do mês</small></span></button>
      <button class="dv-rapida" data-ir="cobranca"><span>${IC.cobranca}</span><span><b>Enviar cobrança</b><small>Régua por e-mail e WhatsApp</small></span></button>
      <button class="dv-rapida" data-ir="notas"><span>${IC.notas}</span><span><b>Emitir nota fiscal</b><small>Parcelas pagas sem nota</small></span></button>
      <button class="dv-rapida" data-ir="acessos"><span>${IC.acessos}</span><span><b>Liberar acessos</b><small>Senha de primeiro acesso</small></span></button></div>`);
    $$('[data-ir]', pg).forEach((b) => (b.onclick = () => ir(b.dataset.ir)));
    // cartões clicáveis
    const ks = $$('.grade.g4 > .kpi', pg).slice(0, 4), alvos = [['esperados'], ['esperados'], ['clientes', { org: 'TODOS', filtro: 'ATRASADO', busca: '' }], ['acessos']];
    ks.forEach((k, i) => { k.classList.add('dv-clic'); k.setAttribute('role', 'button'); k.tabIndex = 0; k.insertAdjacentHTML('beforeend', `<span class="ver">Ver detalhes ${IC.seta}</span>`); k.onclick = () => ir(alvos[i][0], alvos[i][1]); k.onkeydown = (e) => { if (e.key === 'Enter') k.click(); }; });
    if (!p) return;
    // esperado zerado com clientes ativos: explica no próprio cartão
    if (!p.total.esperado && p.total.clientes && ks[0]) { const sp = $('span:not(.ver)', ks[0]); if (sp) sp.textContent = `${p.total.clientes} clientes ativos · mensalidades do mês ainda não geradas`; }
    // comparação com o mês anterior (recebido)
    const sr = p.serie || [], at = sr[sr.length - 1], an = sr[sr.length - 2];
    if (at && an && an.recebido && ks[1]) { const pct = Math.round(((at.recebido - an.recebido) / an.recebido) * 100); if (Number.isFinite(pct)) $('small', ks[1]).insertAdjacentHTML('beforeend', `<span class="dv-delta ${pct >= 0 ? 'up' : 'dn'}" title="Comparado com ${nomeComp(an.mes)}">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs ${MESL[+an.mes.slice(5) - 1].slice(0, 3)}</span>`); }
    // gráfico sem dados: estado vazio explicado
    const g = $('.graf', pg);
    if (g && sr.every((x) => !x.esperado && !x.recebido)) g.outerHTML = `<div class="dv-vazio-graf">${IC.indicadores}<b>Ainda sem faturas nestes 6 meses</b><span>O gráfico mostra o esperado e o recebido de cada mês assim que as mensalidades forem geradas.</span><button class="bt peq" id="dvGer">Gerar as mensalidades do mês</button></div>`;
    if ($('#dvGer')) $('#dvGer').onclick = () => ir('faturas');
  };
  // depois de ações que mudam números, os avisos se atualizam
  const _acao = acao;
  acao = async function (...a) { const r = await _acao(...a); limparCache(); return r; };

  // se a tela já foi desenhada antes deste arquivo chegar, desenha de novo
  if (S.eu && $('#raiz .app') && !$('.dv-col')) render();
})();
