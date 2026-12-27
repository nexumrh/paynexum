/* ============================================================ NEXUM PAY · Pedidos à NEXUM no app do cliente (27/12/2026)
   O cliente pede pelo app e acompanha cada pedido até a resposta:
     acordo das faturas em atraso (a equipe monta e o cliente aceita aqui), mudança de plano (vê o valor novo antes),
     dados de cobrança (CNPJ, endereço, e-mail de cobrança e responsável financeiro), comprovante de pagamento feito por fora,
     troca do dia do vencimento e pagamento adiantado de 3, 6 ou 12 meses com desconto.
   Nada muda sem a equipe NEXUM (Solution) aprovar. Início: quadro "Pedidos à NEXUM"; fatura em aberto: "Enviar comprovante";
   o link pay.nexumdp.com.br/#pedidos abre Meus pedidos. Precisa do servidor com pedidos (/saude pedidos PED-27-dez).
   Para voltar: tirar a linha <script src="pedidos-app-27dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof pgInicio !== 'function' || typeof api !== 'function' || typeof folha !== 'function' || window.__pedApp27) return;
  window.__pedApp27 = true;
  const teste = () => typeof ehTeste === 'function' && ehTeste();
  const sv = (d, w = 20) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    pedido: sv('<path d="M9 4h6M9 2.5h6v3H9z"/><path d="M7 4H5.5A1.5 1.5 0 0 0 4 5.5v15A1.5 1.5 0 0 0 5.5 22h13a1.5 1.5 0 0 0 1.5-1.5v-15A1.5 1.5 0 0 0 18.5 4H17"/><path d="M8 11h8M8 15h8M8 19h5"/>'),
    acordo: sv('<path d="m11 17 2 2a1.4 1.4 0 0 0 2-2"/><path d="m14 14 2.5 2.5a1.4 1.4 0 0 0 2-2l-3-3"/><path d="m21 3-6.5 6.5-3-3a2 2 0 0 0-2.8 0L3 12.2"/><path d="m3 21 6-6"/><path d="M14.5 9.5 16 11"/>'),
    plano: sv('<path d="M12 19V6"/><path d="m6 11 6-6 6 6"/><path d="M5 21h14"/>'),
    dados: sv('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="11" r="2.3"/><path d="M5.5 16.5c.7-1.6 2-2.4 3.5-2.4s2.8.8 3.5 2.4M15 10h3.5M15 13.5h3.5"/>'),
    comprovante: sv('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="m9 11 2 2 4-4"/>'),
    vencimento: sv('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 13.5v3l2 1.2"/>'),
    adiantado: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/><path d="M16.5 3.5 19 6"/>'),
    seta: sv('<path d="m9 6 6 6-6 6"/>', 18), ok: sv('<path d="m5 12 5 5L20 7"/>', 18), relogio: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 16),
    camera: sv('<path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
    xis: sv('<path d="M6 6l12 12M18 6 6 18"/>', 18), enviar: sv('<path d="M4 12 20 4l-6 16-3-7z"/>', 18), alerta: sv('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>', 18)
  };
  const TIPOS = { acordo: 'Acordo de atraso', plano: 'Mudança de plano', dados: 'Dados de cobrança', comprovante: 'Comprovante de pagamento', vencimento: 'Troca do dia do vencimento', adiantado: 'Pagamento adiantado' };
  const TIPO_CURTO = { acordo: 'Pedir acordo', plano: 'Mudar de plano', adiantado: 'Pagar meses adiantados', vencimento: 'Trocar o vencimento', dados: 'Dados de cobrança', comprovante: 'Enviar comprovante' };
  const CHIP = { ABERTO: 'warn', EM_ANALISE: 'warn', AGUARDANDO_CLIENTE: 'bad', CONCLUIDO: 'ok', RECUSADO: '', CANCELADO: '' };
  const st = document.createElement('style');
  st.textContent = `
.pd-card{margin:16px 0}.pd-h{display:flex;align-items:center;gap:12px;margin-bottom:14px}.pd-h .ic{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:var(--azulSu,#16306A);color:var(--azulTx,#9CC3FF);flex:none}
.pd-h h3{margin:0;font-size:16px}.pd-h small{display:block;color:var(--mut);font-size:12.5px;margin-top:2px}.pd-h .bt{margin-left:auto;white-space:nowrap}
.pd-acs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.pd-ac{display:flex;align-items:center;gap:10px;padding:12px;border-radius:14px;border:1px solid var(--borda2,#223B7A);background:var(--sup2,#0E1C42);color:var(--txt);font-weight:600;font-size:13.5px;text-align:left;cursor:pointer}
.pd-ac:hover{border-color:var(--azul,#1F7BFF)}.pd-ac span{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--azulSu,#16306A);color:var(--azulTx,#9CC3FF);flex:none}.pd-ac.forte{border-color:#B45309}.pd-ac.forte span{background:#78350F;color:#FDE68A}
.pd-lst{margin-top:14px;display:grid;gap:8px}.pd-it{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:11px 12px;border-radius:13px;border:1px solid var(--borda2,#223B7A);background:transparent;color:var(--txt);text-align:left;width:100%;cursor:pointer}
.pd-it .ic{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--sup2,#0E1C42);color:var(--azulTx,#9CC3FF)}.pd-it b{display:block;font-size:14px}.pd-it small{display:block;color:var(--mut);font-size:12.5px;margin-top:2px}
.pd-it.vez{border-color:#F59E0B}.pd-it .r{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.pd-vazio{color:var(--mut);font-size:13px;margin-top:12px}
.pd-f label.t{display:block;font-size:12.5px;font-weight:700;color:var(--mut);margin:12px 0 6px 4px;text-transform:uppercase;letter-spacing:.03em}
.pd-f .campo input,.pd-f .campo select,.pd-f .campo textarea{width:100%;background:transparent;border:0;outline:0;color:var(--txt);font:inherit;padding:14px 0}.pd-f .campo textarea{resize:vertical;min-height:70px}.pd-f .campo select option{color:#0B1530}
.pd-ops{display:grid;gap:8px}.pd-op{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:13px 14px;border-radius:14px;border:1px solid var(--borda2,#223B7A);background:var(--sup2,#0E1C42);cursor:pointer;color:var(--txt)}
.pd-op input{width:18px;height:18px;accent-color:#1F7BFF}.pd-op b{display:block}.pd-op small{display:block;color:var(--mut);font-size:12.5px;margin-top:2px}.pd-op .v{text-align:right}.pd-op .v b{font-size:16px}
.pd-op.on{border-color:#1F7BFF;box-shadow:0 0 0 2px #1F7BFF40}.pd-op.dis{opacity:.55;cursor:default}
.pd-res{display:grid;gap:6px;padding:14px;border-radius:14px;background:var(--azulSu,#16306A);margin:12px 0}.pd-res div{display:flex;justify-content:space-between;gap:10px;font-size:14px}.pd-res div b{font-size:15px}
.pd-info{font-size:13px;color:var(--mut);line-height:1.5;margin:10px 2px}.pd-info b{color:var(--txt)}
.pd-emp{margin-bottom:10px}
.pd-tl{list-style:none;margin:12px 0 0;padding:0 0 0 18px;border-left:2px solid var(--borda2,#223B7A)}.pd-tl li{position:relative;padding:0 0 14px 6px}.pd-tl li:before{content:"";position:absolute;left:-25px;top:4px;width:10px;height:10px;border-radius:50%;background:var(--azul,#1F7BFF);box-shadow:0 0 0 3px var(--card,#0C1D48)}
.pd-tl small{display:block;color:var(--mut);font-size:12px}.pd-tl p{margin:3px 0 0;font-size:14px;white-space:pre-line}
.pd-prop{border:1px solid #F59E0B;border-radius:16px;padding:14px;margin:12px 0;background:var(--sup2,#0E1C42)}.pd-prop h4{margin:0 0 8px;font-size:15px}.pd-prop ul{margin:6px 0 10px;padding-left:18px;color:var(--mut);font-size:13px;line-height:1.6}
.pd-aceite{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;margin:10px 0}.pd-aceite input{width:20px;height:20px;margin-top:1px;accent-color:#1F7BFF;flex:none}
.pd-arq{display:flex;align-items:center;gap:12px;padding:14px;border:1px dashed var(--borda2,#223B7A);border-radius:14px;cursor:pointer;color:var(--txt)}.pd-arq img{width:64px;height:64px;object-fit:cover;border-radius:10px}.pd-arq input{display:none}
.pd-seg{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.pd-seg button{border:1px solid var(--borda2,#223B7A);background:transparent;color:var(--txt);border-radius:999px;padding:8px 14px;font-weight:600;font-size:13px}.pd-seg button.on{background:var(--azul,#1F7BFF);border-color:var(--azul,#1F7BFF);color:#fff}
.pd-fat-extra{margin:14px 16px 4px;padding:12px 14px;border-radius:14px;border:1px solid var(--borda2,#223B7A);display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:13px;color:var(--mut)}
@media(max-width:620px){.pd-acs{grid-template-columns:1fr 1fr}.pd-h{flex-wrap:wrap}.pd-h>div{flex:1;min-width:0}.pd-h .bt{order:3;flex-basis:100%;margin-left:0;justify-content:flex-start;padding:4px 0 0}.pd-it{grid-template-columns:auto 1fr}.pd-it .r{grid-column:2;flex-direction:row;align-items:center;justify-content:space-between}}
`;
  document.head.appendChild(st);

  /* ---------- dados ---------- */
  const PD = { r: null, em: 0, prom: null };
  const fmtDh = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às') : '');
  const mesNome = (c) => (typeof nomeComp === 'function' ? nomeComp(c) : c);
  async function carregar(forcar) {
    if (!forcar && PD.r && Date.now() - PD.em < 60000) return PD.r;
    if (!forcar && PD.prom) return PD.prom;
    PD.prom = api('pedidos', { acao: 'listar' }).then((r) => { PD.r = r; PD.em = Date.now(); PD.prom = null; return r; }).catch((e) => { PD.prom = null; throw e; });
    return PD.prom;
  }
  const opcoes = () => (PD.r?.opcoes || []);
  const opDe = (m) => opcoes().find((o) => o.matricula === m) || opcoes()[0];
  const varios = () => opcoes().length > 1;

  /* ---------- modo de teste: pedidos de exemplo, nada é enviado ---------- */
  const TT = { itens: null };
  function demo() {
    const c = S.dados.cliente, ab = (S.dados.faturas || []).filter((f) => f.situacao === 'ABERTA'), venc = ab.filter((f) => f.vencimento < hoje());
    const fr = (f) => ({ id: f.id, descricao: f.competencia ? `Mensalidade de ${mesNome(f.competencia)}` : f.descricao, valor: f.valor, vencimento: f.vencimento });
    const mensal = c.valorMensal || 99.9;
    if (!TT.itens) TT.itens = [{ id: 'tp1', numero: 'PED2026.000123', tipo: 'vencimento', tipoNome: TIPOS.vencimento, status: 'CONCLUIDO', statusNome: 'Concluído', criadoEm: Date.now() - 5 * 864e5, prazoEm: Date.now() - 3 * 864e5, atualizadoEm: Date.now() - 4 * 864e5, resumo: 'Do dia 5 para o dia 10', resultado: 'O vencimento passou para o dia 10.', aberto: false, podeCancelar: false, historico: [{ em: Date.now() - 5 * 864e5, quem: 'Você', texto: 'Pedido enviado: Do dia 5 para o dia 10.' }, { em: Date.now() - 4 * 864e5, quem: 'Equipe NEXUM', texto: 'Pedido aprovado. O vencimento passou para o dia 10.' }] }];
    return { ligado: true, itens: TT.itens, maxParcelas: 6, opcoes: [{ matricula: c.matricula, origem: 'NEXUM_RH', sistema: c.sistema, plano: 'profissional', planoNome: 'Profissional', valorMensal: mensal, diaVencimento: c.diaVencimento || 10, vencidas: venc.map(fr), abertas: ab.map(fr),
      dados: { razao: c.razao || c.nome, doc: c.doc || '', endereco: '', email: c.email || '', financeiro: { nome: c.responsavel || '', email: '', telefone: c.telefone || '' } },
      planos: [{ k: 'essencial', nome: 'Ponto Essencial', limite: 'até 10 funcionários', cheio: 189, preco: 189 }, { k: 'profissional', nome: 'Profissional', limite: 'até 50 funcionários', cheio: 349, preco: 349, atual: true }, { k: 'empresa', nome: 'Empresarial', limite: 'funcionários ilimitados', cheio: 589, preco: 589 }],
      adiantado: venc.length ? [] : [3, 6, 12].map((n) => { const pct = { 3: 3, 6: 6, 12: 10 }[n], cheio = Math.round(mensal * n * 100) / 100, total = Math.round(cheio * (1 - pct / 100) * 100) / 100; return { meses: n, pct, mensal, cheio, total, economia: Math.round((cheio - total) * 100) / 100 }; }) }] };
  }
  { const _api = api; api = async function (rota, d = {}) {
      if (rota !== 'pedidos' || !teste()) return _api(rota, d);
      await new Promise((r) => setTimeout(r, 200));
      const r = demo();
      if (d.acao === 'listar' || !d.acao) return r;
      if (d.acao === 'novo') { const p = { id: 'tp' + Date.now(), numero: 'PED-TESTE', tipo: d.tipo, tipoNome: TIPOS[d.tipo], status: 'ABERTO', statusNome: 'Recebido', criadoEm: Date.now(), prazoEm: Date.now() + 24 * 3600e3, atualizadoEm: Date.now(), resumo: 'Pedido de exemplo do modo de teste', aberto: true, podeCancelar: true, historico: [{ em: Date.now(), quem: 'Você', texto: 'Pedido de exemplo. No modo de teste nada é enviado para a equipe.' }] }; TT.itens.unshift(p); return { pedido: p }; }
      const p = TT.itens.find((x) => x.id === d.id); if (!p) throw new Error('Pedido não encontrado.');
      if (d.acao === 'cancelar') Object.assign(p, { status: 'CANCELADO', statusNome: 'Cancelado', aberto: false, podeCancelar: false });
      if (d.acao === 'responder') p.historico.push({ em: Date.now(), quem: 'Você', texto: d.texto });
      return { pedido: p };
    };
  }

  /* ---------- Início: quadro Pedidos à NEXUM ---------- */
  function linhaPedido(p) {
    const vez = p.status === 'AGUARDANDO_CLIENTE', prazo = p.aberto && !vez && p.prazoEm ? `Resposta até ${fmtDh(p.prazoEm)}` : vez ? (p.tipo === 'acordo' ? 'A proposta está pronta para você' : 'A equipe respondeu e espera você') : fmtDh(p.atualizadoEm);
    return `<button class="pd-it ${vez ? 'vez' : ''}" data-pdid="${esc(p.id)}"><span class="ic">${IC[p.tipo] || IC.pedido}</span><span><b>${esc(p.tipoNome)}</b><small>${esc(p.resumo || '')}</small><small>${esc(p.numero)} · ${esc(prazo)}</small></span>
      <span class="r"><span class="chip ${CHIP[p.status] || ''}">${esc(p.statusNome)}</span>${IC.seta}</span></button>`;
  }
  function botoesAcao(r) {
    const o = opcoes(), algumaVencida = o.some((x) => x.vencidas.length), algumaAberta = o.some((x) => x.abertas.length), adiant = o.some((x) => x.adiantado.length);
    const l = [];
    if (algumaVencida) l.push(['acordo', true]);
    if (algumaAberta) l.push(['comprovante']);
    l.push(['plano']); if (adiant) l.push(['adiantado']); l.push(['vencimento'], ['dados']);
    return l.map(([k, forte]) => `<button class="pd-ac ${forte ? 'forte' : ''}" data-pdnovo="${k}"><span>${IC[k]}</span>${TIPO_CURTO[k]}</button>`).join('');
  }
  async function cardPedidos() {
    if (!S.dados?.liberado || $('#pdCard')) return;
    const ancora = $('#fidCard') || $$('#pg .sec-t')[0]; if (!ancora) return;
    const box = document.createElement('div'); box.className = 'card pv-bloco pd-card'; box.id = 'pdCard';
    box.innerHTML = `<div class="pd-h"><span class="ic">${IC.pedido}</span><div><h3>Pedidos à NEXUM</h3><small>Peça por aqui. A equipe confere e a resposta chega neste app e no seu e-mail.</small></div></div><div class="pd-vazio">Carregando…</div>`;
    ancora.after(box);
    let r; try { r = await carregar(); } catch (e) { box.remove(); return; }
    if (!box.isConnected || r.ligado === false) { box.remove(); return; }
    const ab = r.itens.filter((p) => p.aberto);
    box.innerHTML = `<div class="pd-h"><span class="ic">${IC.pedido}</span><div><h3>Pedidos à NEXUM</h3><small>Peça por aqui. A equipe confere e a resposta chega neste app e no seu e-mail.</small></div>${r.itens.length ? `<button class="bt txt" id="pdTodos">Meus pedidos${ab.length ? ` (${ab.length})` : ''}</button>` : ''}</div>
      <div class="pd-acs">${botoesAcao(r)}</div>${ab.length ? `<div class="pd-lst">${ab.slice(0, 3).map(linhaPedido).join('')}</div>` : ''}`;
    ligarLista(box);
    $$('[data-pdnovo]', box).forEach((b) => (b.onclick = () => abrirNovo(b.dataset.pdnovo)));
    if ($('#pdTodos', box)) $('#pdTodos', box).onclick = () => abrirMeus();
  }
  function ligarLista(el) { $$('[data-pdid]', el).forEach((b) => (b.onclick = () => { const p = (PD.r?.itens || []).find((x) => x.id === b.dataset.pdid); if (p) abrirPedido(p); })); }
  const _pgInicio = pgInicio;
  pgInicio = function () {
    const r = _pgInicio.apply(this, arguments);
    try {
      cardPedidos();
      // fatura vencida no topo: atalho para pedir acordo
      if ((S.dados?.resumo?.atrasadas || 0) > 0) {
        const acs = $('#pg .pv-hero .acs') || $('#pg .destaque .acoes');
        if (acs && !$('#pdHeroAc', acs)) { acs.insertAdjacentHTML('beforeend', `<button class="bt sec" id="pdHeroAc">${IC.acordo} Pedir acordo</button>`); $('#pdHeroAc', acs).onclick = () => abrirNovo('acordo'); }
      }
    } catch (e) { }
    return r;
  };

  /* ---------- fatura em aberto: enviar comprovante ---------- */
  const _abrirFatura = abrirFatura;
  abrirFatura = async function (f) {
    const r = await _abrirFatura.apply(this, arguments);
    try {
      if (f && f.situacao === 'ABERTA' && !teste()) {
        const m = [...document.querySelectorAll('.fundo-m')].pop(), fo = m && $('.folha', m);
        if (fo && !$('.pd-fat-extra', fo)) {
          fo.insertAdjacentHTML('beforeend', `<div class="pd-fat-extra"><span>Já pagou por fora ou agendou?</span><button class="bt sec" data-pdcomp>${IC.comprovante} Enviar comprovante</button></div>`);
          $('[data-pdcomp]', fo).onclick = () => { m.remove(); abrirNovo('comprovante', { fatura: f.id, matricula: f.matricula }); };
        }
      }
    } catch (e) { }
    return r;
  };

  /* ---------- formulários ---------- */
  function seletorEmpresa(tipo, sel, ok) {
    if (!varios()) return '';
    return `<div class="pd-seg pd-emp">${opcoes().map((o) => `<button type="button" class="${o.matricula === sel ? 'on' : ''}" data-pdm="${esc(o.matricula)}" ${ok && !ok(o) ? 'disabled style="opacity:.45"' : ''}>${esc(o.sistema)}</button>`).join('')}</div>`;
  }
  const erroEm = (m, msg) => { const e = $('#pdErr', m); if (e) e.innerHTML = msg ? `<div class="msg">${esc(msg)}</div>` : ''; };
  async function enviar(m, botao, corpo, fim) {
    erroEm(m, ''); const tx = botao.innerHTML; botao.disabled = true; botao.textContent = 'Enviando…';
    try {
      const r = await api('pedidos', { acao: 'novo', ...corpo });
      PD.em = 0; await carregar(true).catch(() => null);
      $('.corpo', m).innerHTML = `<div class="msg ok">${IC.ok} Pedido ${esc(r.pedido.numero)} enviado. ${teste() ? 'No modo de teste nada vai para a equipe.' : `A equipe NEXUM responde até ${esc(fmtDh(r.pedido.prazoEm))}. Você acompanha em Meus pedidos e recebe a resposta por e-mail.`}</div>
        <button class="bt bloco" id="pdVer">Ver o pedido</button><button class="bt sec bloco" id="pdFim" style="margin-top:10px">Fechar</button>`;
      $('#pdVer', m).onclick = () => { m.remove(); abrirPedido(r.pedido); };
      $('#pdFim', m).onclick = () => m.remove();
      if (typeof fim === 'function') fim(r);
      if (S.aba === 'inicio') { $('#pdCard')?.remove(); cardPedidos(); }
    } catch (e) { erroEm(m, e.message); botao.disabled = false; botao.innerHTML = tx; }
  }
  const cab = (t, s) => `<div class="cab"><div><h3>${esc(t)}</h3><p>${esc(s)}</p></div><button class="x" aria-label="Fechar">${I.xis}</button></div>`;

  async function abrirNovo(tipo, pre = {}) {
    const m = folha(`${cab(TIPOS[tipo], 'A equipe NEXUM confere antes de mudar qualquer coisa.')}<div class="corpo pd-f"><div class="carregando" style="min-height:160px"><div><div class="giro"></div>Carregando…</div></div></div>`);
    try { await carregar(); } catch (e) { $('.corpo', m).innerHTML = `<div class="msg">${esc(e.message)}</div>`; return; }
    const filtro = { acordo: (o) => o.vencidas.length, comprovante: (o) => o.abertas.length, adiantado: (o) => o.adiantado.length }[tipo];
    let mat = pre.matricula && opDe(pre.matricula)?.matricula === pre.matricula ? pre.matricula : ((filtro ? opcoes().find(filtro) : null) || opcoes().find((o) => o.matricula === S.dados.cliente.matricula) || opcoes()[0])?.matricula;
    const desenhar = () => { const o = opDe(mat); if (!o) { $('.corpo', m).innerHTML = '<div class="msg">Nenhuma contratação liberada para pedir.</div>'; return; } FORM[tipo](m, o, pre); $$('[data-pdm]', m).forEach((b) => (b.onclick = () => { mat = b.dataset.pdm; desenhar(); })); };
    const FORM = { acordo: formAcordo, plano: formPlano, dados: formDados, comprovante: formComprovante, vencimento: formVencimento, adiantado: formAdiantado };
    FORM.__sel = (o) => seletorEmpresa(tipo, o.matricula, filtro);
    PD.sel = FORM.__sel; desenhar();
  }
  const sel = (o) => (PD.sel ? PD.sel(o) : '');

  function formAcordo(m, o) {
    const max = PD.r?.maxParcelas || 6;
    if (!o.vencidas.length) { $('.corpo', m).innerHTML = `${sel(o)}<div class="msg ok">Não há faturas vencidas no ${esc(o.sistema)}. O acordo é para quem está com mensalidades em atraso.</div>`; return; }
    $('.corpo', m).innerHTML = `${sel(o)}<p class="pd-info">Escolha as faturas vencidas e em quantas vezes quer pagar. A equipe NEXUM monta a proposta e ela aparece aqui para você aceitar. <b>Nada muda até você aceitar.</b></p>
      <label class="t">Faturas vencidas</label><div class="pd-ops">${o.vencidas.map((f) => `<label class="pd-op on"><input type="checkbox" data-pdf="${esc(f.id)}" checked><span><b>${esc(f.descricao)}</b><small>Venceu em ${dataBr(f.vencimento)}</small></span><span class="v"><b>${brl(f.valor)}</b></span></label>`).join('')}</div>
      <div class="pd-res"><div><span>Total das faturas</span><b id="pdTot"></b></div></div>
      <label class="t" for="pdParc">Quero pagar em</label><label class="campo"><select id="pdParc">${Array.from({ length: max }, (_, i) => `<option value="${i + 1}">${i + 1 === 1 ? 'Uma vez (à vista)' : `${i + 1} vezes`}</option>`).join('')}</select></label>
      <label class="t" for="pdObs">Quer contar algo para a equipe? (opcional)</label><label class="campo"><textarea id="pdObs" maxlength="500" placeholder="Por exemplo: consigo pagar a primeira parcela no dia 15"></textarea></label>
      <div id="pdErr"></div><button class="bt bloco" id="pdOk">${IC.enviar} Pedir o acordo</button>`;
    const calc = () => { const ids = $$('[data-pdf]', m).filter((c) => c.checked).map((c) => c.dataset.pdf); $$('[data-pdf]', m).forEach((c) => c.closest('.pd-op').classList.toggle('on', c.checked)); $('#pdTot', m).textContent = brl(o.vencidas.filter((f) => ids.includes(f.id)).reduce((t, f) => t + f.valor, 0)); return ids; };
    $$('[data-pdf]', m).forEach((c) => (c.onchange = calc)); calc();
    $('#pdOk', m).onclick = (e) => { const ids = calc(); if (!ids.length) return erroEm(m, 'Escolha pelo menos uma fatura.'); enviar(m, e.currentTarget, { tipo: 'acordo', matricula: o.matricula, faturas: ids, parcelas: +$('#pdParc', m).value, obs: $('#pdObs', m).value.trim() }); };
  }

  function formPlano(m, o) {
    if (o.planos) {
      const atual = o.planos.find((p) => p.atual), outros = o.planos.filter((p) => !p.atual);
      $('.corpo', m).innerHTML = `${sel(o)}<p class="pd-info">Hoje: <b>${esc(atual?.nome || o.planoNome)}</b>, ${brl(o.valorMensal)} por mês.${o.fidelidade ? ' Você está no Plano Fidelidade: o valor do plano novo já vem com o preço da fidelidade.' : ''}</p>
        <label class="t">Plano novo</label><div class="pd-ops">${outros.map((p, i) => `<label class="pd-op ${i === 0 ? 'on' : ''}"><input type="radio" name="pdpl" value="${esc(p.k)}" ${i === 0 ? 'checked' : ''}><span><b>${esc(p.nome)}</b><small>${esc(p.limite)}</small></span><span class="v"><b>${brl(p.preco)}</b><small>por mês</small></span></label>`).join('')}</div>
        <div class="pd-res" id="pdDif"></div>
        <p class="pd-info">Quem muda o plano é a equipe NEXUM. Depois da aprovação, a mensalidade nova vale a partir da próxima fatura.</p>
        <label class="t" for="pdObs">Observação (opcional)</label><label class="campo"><textarea id="pdObs" maxlength="500"></textarea></label>
        <div id="pdErr"></div><button class="bt bloco" id="pdOk">${IC.enviar} Pedir a mudança</button>`;
      const calc = () => { const k = ($('[name=pdpl]:checked', m) || {}).value, p = outros.find((x) => x.k === k); $$('[name=pdpl]', m).forEach((r) => r.closest('.pd-op').classList.toggle('on', r.checked)); if (!p) return null; const dif = Math.round((p.preco - o.valorMensal) * 100) / 100;
        $('#pdDif', m).innerHTML = `<div><span>Mensalidade nova</span><b>${brl(p.preco)}</b></div><div><span>Diferença por mês</span><b>${dif >= 0 ? '+ ' : '- '}${brl(Math.abs(dif))}</b></div>`; return p; };
      $$('[name=pdpl]', m).forEach((r) => (r.onchange = calc)); calc();
      $('#pdOk', m).onclick = (e) => { const p = calc(); if (!p) return erroEm(m, 'Escolha o plano novo.'); enviar(m, e.currentTarget, { tipo: 'plano', matricula: o.matricula, plano: p.k, obs: $('#pdObs', m).value.trim() }); };
      return;
    }
    $('.corpo', m).innerHTML = `${sel(o)}<p class="pd-info">Hoje: <b>${esc(o.planoNome || 'plano atual')}</b>, ${brl(o.valorMensal)} por mês. Conte qual plano você quer: a equipe NEXUM responde com o valor e faz a mudança depois da sua confirmação.</p>
      <label class="t" for="pdPl">Plano que você quer</label><label class="campo"><input id="pdPl" maxlength="200" placeholder="Por exemplo: plano com 2 lojas"></label>
      <label class="t" for="pdObs">Observação (opcional)</label><label class="campo"><textarea id="pdObs" maxlength="500"></textarea></label>
      <div id="pdErr"></div><button class="bt bloco" id="pdOk">${IC.enviar} Pedir a mudança</button>`;
    $('#pdOk', m).onclick = (e) => enviar(m, e.currentTarget, { tipo: 'plano', matricula: o.matricula, planoTexto: $('#pdPl', m).value.trim(), obs: $('#pdObs', m).value.trim() });
  }

  function formDados(m, o) {
    const d = o.dados, f = d.financeiro || {};
    const campo = (id, rot, v, extra = '') => `<label class="t" for="${id}">${rot}</label><label class="campo"><input id="${id}" value="${esc(v || '')}" ${extra}></label>`;
    $('.corpo', m).innerHTML = `${sel(o)}<p class="pd-info">Mude o que precisar. A equipe NEXUM confere e aprova antes de valer. Os dados valem para todas as contratações deste CNPJ.</p>
      ${campo('pdRz', 'Razão social', d.razao, 'maxlength="160"')}${campo('pdDoc', 'CNPJ (ou CPF)', docFmt(d.doc), 'inputmode="numeric" maxlength="18"')}${campo('pdEnd', 'Endereço de cobrança', d.endereco, 'maxlength="240" placeholder="Rua, número, bairro, cidade/UF, CEP"')}
      ${campo('pdEm', 'E-mail de cobrança', d.email, 'type="email" maxlength="120"')}
      <label class="t">Responsável financeiro</label>${campo('pdFn', 'Nome', f.nome, 'maxlength="100"')}${campo('pdFe', 'E-mail', f.email, 'type="email" maxlength="120"')}${campo('pdFt', 'Telefone com DDD', f.telefone, 'inputmode="tel" maxlength="16"')}
      <p class="pd-info">Se mudar o CNPJ, depois da aprovação você passa a entrar no Nexum Pay com o CNPJ novo. O e-mail de cobrança também recebe o código de "Esqueci a senha".</p>
      <div id="pdErr"></div><button class="bt bloco" id="pdOk">${IC.enviar} Pedir a alteração</button>`;
    $('#pdOk', m).onclick = (e) => enviar(m, e.currentTarget, { tipo: 'dados', matricula: o.matricula, dados: { razao: $('#pdRz', m).value.trim(), doc: $('#pdDoc', m).value.replace(/\D/g, ''), endereco: $('#pdEnd', m).value.trim(), email: $('#pdEm', m).value.trim(), financeiro: { nome: $('#pdFn', m).value.trim(), email: $('#pdFe', m).value.trim(), telefone: $('#pdFt', m).value.replace(/\D/g, '') } } });
  }

  /* foto: reduz no aparelho (até 1600 px, JPEG) para caber no banco; PDF vai como está (até ~650 KB) */
  function lerArquivo(file) {
    return new Promise((ok, falhou) => {
      if (!file) return falhou(new Error('Escolha a foto ou o PDF do comprovante.'));
      const fr = new FileReader();
      fr.onerror = () => falhou(new Error('Não foi possível ler o arquivo.'));
      if (file.type === 'application/pdf') { if (file.size > 650000) return falhou(new Error('O PDF passou de 650 KB. Mande uma foto ou um print do comprovante.')); fr.onload = () => ok(fr.result); fr.readAsDataURL(file); return; }
      if (!/^image\//.test(file.type)) return falhou(new Error('Mande uma foto (JPG ou PNG) ou um PDF.'));
      fr.onload = () => { const img = new Image(); img.onload = () => { let w = img.width, h = img.height, k = Math.min(1, 1600 / Math.max(w, h)), q = 0.78, out = ''; for (let i = 0; i < 6; i++) { const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', q); if (out.length < 850000) break; k *= 0.8; q = Math.max(0.5, q - 0.08); } ok(out); }; img.onerror = () => falhou(new Error('Não foi possível abrir a foto.')); img.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }
  function formComprovante(m, o, pre) {
    if (!o.abertas.length) { $('.corpo', m).innerHTML = `${sel(o)}<div class="msg ok">Não há faturas em aberto no ${esc(o.sistema)}.</div>`; return; }
    const fsel = o.abertas.find((f) => f.id === pre.fatura) || o.abertas[0];
    $('.corpo', m).innerHTML = `${sel(o)}<p class="pd-info">Pagou por fora (transferência, PIX direto ou agendamento)? Mande a foto do comprovante. A equipe NEXUM confere e dá a baixa na fatura.</p>
      <label class="t" for="pdFat">Fatura que você pagou</label><label class="campo"><select id="pdFat">${o.abertas.map((f) => `<option value="${esc(f.id)}" ${f.id === fsel.id ? 'selected' : ''}>${esc(f.descricao)} · ${brl(f.valor)} · vence ${dataBr(f.vencimento)}</option>`).join('')}</select></label>
      <label class="t">Comprovante</label><label class="pd-arq" id="pdArqL"><input type="file" id="pdArq" accept="image/*,application/pdf"><span class="ic" id="pdArqI">${IC.camera}</span><span id="pdArqT"><b>Tirar foto ou escolher arquivo</b><br><small style="color:var(--mut)">Foto, print ou PDF</small></span></label>
      <div class="grade" style="grid-template-columns:1fr 1fr;gap:10px"><div><label class="t" for="pdVal">Valor pago</label><label class="campo"><input id="pdVal" inputmode="decimal" value="${String(fsel.valor).replace('.', ',')}"></label></div>
        <div><label class="t" for="pdDt">Data do pagamento</label><label class="campo"><input id="pdDt" type="date" max="${hoje()}" value="${hoje()}"></label></div></div>
      <label class="t" for="pdObs">Observação (opcional)</label><label class="campo"><textarea id="pdObs" maxlength="500" placeholder="Por exemplo: paguei pelo PIX da empresa"></textarea></label>
      <div id="pdErr"></div><button class="bt bloco" id="pdOk">${IC.enviar} Enviar o comprovante</button>`;
    let arq = '';
    $('#pdFat', m).onchange = () => { const f = o.abertas.find((x) => x.id === $('#pdFat', m).value); if (f) $('#pdVal', m).value = String(f.valor).replace('.', ','); };
    $('#pdArq', m).onchange = async (e) => { erroEm(m, ''); try { arq = await lerArquivo(e.target.files[0]); $('#pdArqT', m).innerHTML = `<b>${esc(e.target.files[0].name)}</b><br><small style="color:var(--mut)">Pronto para enviar. Toque para trocar.</small>`; const old = $('#pdArqL img', m); if (old) old.remove(); if (/^data:image/.test(arq)) { $('#pdArqL', m).insertAdjacentHTML('afterbegin', `<img alt="" src="${arq}">`); $('#pdArqI', m)?.remove(); } } catch (er) { arq = ''; erroEm(m, er.message); } };
    $('#pdOk', m).onclick = (e) => { if (!arq) return erroEm(m, 'Tire a foto ou escolha o arquivo do comprovante.'); const v = Number(String($('#pdVal', m).value).replace(/\./g, '').replace(',', '.')); if (!(v > 0)) return erroEm(m, 'Informe o valor que você pagou.');
      enviar(m, e.currentTarget, { tipo: 'comprovante', matricula: o.matricula, fatura: $('#pdFat', m).value, valor: v, data: $('#pdDt', m).value, arquivo: arq, obs: $('#pdObs', m).value.trim() }); };
  }

  function proximaData(dia) { const h = hoje(); let [a, mm] = [+h.slice(0, 4), +h.slice(5, 7)], d = `${a}-${String(mm).padStart(2, '0')}-${String(dia).padStart(2, '0')}`; if (d <= h) { mm++; if (mm > 12) { mm = 1; a++; } d = `${a}-${String(mm).padStart(2, '0')}-${String(dia).padStart(2, '0')}`; } return d; }
  function formVencimento(m, o) {
    $('.corpo', m).innerHTML = `${sel(o)}<p class="pd-info">Hoje a mensalidade do ${esc(o.sistema)} vence todo <b>dia ${esc(o.diaVencimento)}</b>.</p>
      <label class="t" for="pdDia">Dia novo do vencimento</label><label class="campo"><select id="pdDia">${Array.from({ length: 28 }, (_, i) => i + 1).filter((d) => d !== +o.diaVencimento).map((d) => `<option value="${d}">Dia ${d}</option>`).join('')}</select></label>
      <div class="pd-res" id="pdPrev"></div>
      <p class="pd-info">A equipe NEXUM aprova e ajusta. As faturas em aberto que ainda não venceram passam para a data nova.</p>
      <label class="t" for="pdObs">Observação (opcional)</label><label class="campo"><textarea id="pdObs" maxlength="500" placeholder="Por exemplo: recebemos no dia 5"></textarea></label>
      <div id="pdErr"></div><button class="bt bloco" id="pdOk">${IC.enviar} Pedir a troca</button>`;
    const prev = () => { const d = +$('#pdDia', m).value; $('#pdPrev', m).innerHTML = `<div><span>Próximo vencimento com o dia ${d}</span><b>${dataBr(proximaData(d))}</b></div>`; };
    $('#pdDia', m).onchange = prev; prev();
    $('#pdOk', m).onclick = (e) => enviar(m, e.currentTarget, { tipo: 'vencimento', matricula: o.matricula, dia: +$('#pdDia', m).value, obs: $('#pdObs', m).value.trim() });
  }

  function formAdiantado(m, o) {
    if (!o.adiantado.length) { $('.corpo', m).innerHTML = `${sel(o)}<div class="msg">${o.vencidas.length ? 'Há faturas vencidas nesta contratação. Pague as vencidas ou peça um acordo antes de adiantar meses.' : 'O pagamento adiantado não está disponível agora.'}</div>`; return; }
    $('.corpo', m).innerHTML = `${sel(o)}<p class="pd-info">Pague vários meses de uma vez e ganhe desconto. A mensalidade hoje é <b>${brl(o.valorMensal)}</b>.</p>
      <div class="pd-ops">${o.adiantado.map((a, i) => `<label class="pd-op ${i === 0 ? 'on' : ''}"><input type="radio" name="pdad" value="${a.meses}" ${i === 0 ? 'checked' : ''}><span><b>${a.meses} meses</b><small>${a.pct ? `${String(a.pct).replace('.', ',')}% de desconto · você economiza ${brl(a.economia)}` : 'sem desconto'}</small></span><span class="v"><b>${brl(a.total)}</b><small>${a.pct ? `<s>${brl(a.cheio)}</s>` : 'à vista'}</small></span></label>`).join('')}</div>
      <p class="pd-info">Depois da aprovação, a cobrança única aparece em Faturas, com PIX, boleto ou cartão. Quando ela é paga, as mensalidades desses meses ficam quitadas.</p>
      <div id="pdErr"></div><button class="bt bloco" id="pdOk">${IC.enviar} Pedir o pagamento adiantado</button>`;
    $$('[name=pdad]', m).forEach((r) => (r.onchange = () => $$('[name=pdad]', m).forEach((x) => x.closest('.pd-op').classList.toggle('on', x.checked))));
    $('#pdOk', m).onclick = (e) => enviar(m, e.currentTarget, { tipo: 'adiantado', matricula: o.matricula, meses: +($('[name=pdad]:checked', m) || {}).value });
  }

  /* ---------- Meus pedidos e o pedido ---------- */
  async function abrirMeus() {
    const m = folha(`${cab('Meus pedidos', 'Tudo o que você pediu à NEXUM e a resposta de cada um.')}<div class="corpo"><div class="carregando" style="min-height:160px"><div><div class="giro"></div>Carregando…</div></div></div>`);
    let r; try { r = await carregar(true); } catch (e) { $('.corpo', m).innerHTML = `<div class="msg">${esc(e.message)}</div>`; return; }
    let filtro = r.itens.some((p) => p.aberto) ? 'abertos' : 'todos';
    const des = () => { const l = r.itens.filter((p) => filtro === 'todos' || p.aberto);
      $('.corpo', m).innerHTML = `<div class="pd-seg">${[['abertos', 'Em andamento'], ['todos', 'Todos']].map(([k, n]) => `<button class="${filtro === k ? 'on' : ''}" data-pdflt="${k}">${n}</button>`).join('')}</div>
        <div class="pd-lst" style="margin-top:0">${l.map(linhaPedido).join('') || '<div class="pd-vazio">Nenhum pedido aqui.</div>'}</div>
        <button class="bt sec bloco" id="pdNovo" style="margin-top:14px">${IC.pedido} Fazer um pedido</button>`;
      $$('[data-pdflt]', m).forEach((b) => (b.onclick = () => { filtro = b.dataset.pdflt; des(); }));
      $$('[data-pdid]', m).forEach((b) => (b.onclick = () => { const p = r.itens.find((x) => x.id === b.dataset.pdid); if (p) { m.remove(); abrirPedido(p); } }));
      $('#pdNovo', m).onclick = () => { m.remove(); escolherTipo(); }; };
    des();
  }
  async function escolherTipo() {
    const m = folha(`${cab('Fazer um pedido', 'Escolha o que você precisa.')}<div class="corpo"><div class="carregando" style="min-height:120px"><div><div class="giro"></div></div></div></div>`);
    try { await carregar(); } catch (e) { $('.corpo', m).innerHTML = `<div class="msg">${esc(e.message)}</div>`; return; }
    $('.corpo', m).innerHTML = `<div class="pd-acs" style="grid-template-columns:1fr 1fr">${botoesAcao(PD.r)}</div>`;
    $$('[data-pdnovo]', m).forEach((b) => (b.onclick = () => { m.remove(); abrirNovo(b.dataset.pdnovo); }));
  }
  function blocoProposta(p) {
    const pr = p.proposta; if (!pr) return '';
    const parc = pr.parcelas === 1 ? `à vista, ${brl(pr.total)} com vencimento em ${dataBr(pr.primeiroVencimento)}` : `${pr.parcelas} parcelas de ${brl(pr.valorParcela)}${pr.ultimaParcela !== pr.valorParcela ? ` (a última de ${brl(pr.ultimaParcela)})` : ''}, a primeira em ${dataBr(pr.primeiroVencimento)} e ${pr.parcelas === 2 ? 'a segunda um mês depois' : 'as outras no mesmo dia dos meses seguintes'}`;
    return `<div class="pd-prop"><h4>Proposta de acordo</h4>
      <div class="pd-res" style="margin:6px 0"><div><span>Total das faturas</span><b>${brl(pr.original)}</b></div><div><span>Total do acordo</span><b>${brl(pr.total)}</b></div>${pr.original > pr.total ? `<div><span>Desconto</span><b>${brl(pr.original - pr.total)}</b></div>` : ''}</div>
      <div class="pd-info" style="margin:8px 2px">Pagamento: <b>${esc(parc)}</b>.</div>
      <div class="pd-info" style="margin:4px 2px">Faturas que saem e dão lugar ao acordo:</div><ul>${pr.faturas.map((f) => `<li>${esc(f.descricao)} · ${brl(f.valor)} · venceu em ${dataBr(f.vencimento)}</li>`).join('')}</ul>
      ${pr.obs ? `<div class="pd-info">Recado da equipe: ${esc(pr.obs)}</div>` : ''}
      ${p.podeAceitar ? `<div class="pd-info">A proposta vale até <b>${dataBr(pr.validade)}</b>. Ao aceitar, as faturas acima são canceladas e as parcelas aparecem em Faturas, com PIX, boleto ou cartão. Se uma parcela atrasar, valem a multa e os juros normais da fatura.</div>
        <label class="pd-aceite"><input type="checkbox" id="pdAceito"><span>Li e aceito as condições deste acordo.</span></label>
        <div id="pdErr2"></div><button class="bt bloco" id="pdAceitar" disabled>${IC.ok} Aceitar o acordo</button><button class="bt sec bloco" id="pdRecusar" style="margin-top:10px">Não aceito, quero outra proposta</button><p class="pd-info">Se não aceitar, conte o que não serve na mensagem abaixo antes de tocar no botão.</p>`
        : pr.vencida ? '<div class="msg">A proposta venceu. Responda abaixo pedindo uma nova.</div>' : ''}</div>`;
  }
  function abrirPedido(p) {
    const m = folha(`${cab(p.tipoNome, `${p.numero}${p.sistema && varios() ? ' · ' + p.sistema : ''}`)}<div class="corpo" id="pdC"></div>`);
    const des = (p) => {
      const vez = p.status === 'AGUARDANDO_CLIENTE';
      $('#pdC', m).innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span class="chip ${CHIP[p.status] || ''}">${esc(p.statusNome)}</span>
          <small style="color:var(--mut)">${p.aberto && !vez && p.prazoEm ? `${IC.relogio} Resposta até ${esc(fmtDh(p.prazoEm))}` : `Atualizado em ${esc(fmtDh(p.atualizadoEm))}`}</small></div>
        <p class="pd-info" style="font-size:14px;color:var(--txt)">${esc(p.resumo || '')}</p>
        ${p.resultado && !p.aberto ? `<div class="msg ${p.status === 'CONCLUIDO' ? 'ok' : ''}">${esc(p.resultado)}</div>` : ''}
        ${p.tipo === 'acordo' ? blocoProposta(p) : ''}
        <label class="t" style="display:block;font-size:12.5px;font-weight:700;color:var(--mut);margin:14px 0 4px;text-transform:uppercase">Andamento</label>
        <ul class="pd-tl">${(p.historico || []).map((h) => `<li><small>${esc(fmtDh(h.em))} · ${esc(h.quem)}</small><p>${esc(h.texto)}</p></li>`).join('')}</ul>
        ${p.aberto ? `<label class="campo" style="margin-top:6px"><textarea id="pdMsg" maxlength="500" placeholder="${vez && p.tipo !== 'acordo' ? 'Responda a equipe' : 'Mandar uma mensagem sobre este pedido'}" style="width:100%;background:transparent;border:0;outline:0;color:var(--txt);font:inherit;padding:12px 0;min-height:56px"></textarea></label>
          <div id="pdErr"></div><button class="bt sec bloco" id="pdResp">${IC.enviar} Enviar mensagem</button>${p.podeCancelar ? `<button class="bt txt bloco" id="pdCanc" style="margin-top:6px;color:var(--bad)">Cancelar este pedido</button>` : ''}` : ''}`;
      const at = async (corpo, msgOk) => { const r = await api('pedidos', corpo); PD.em = 0; carregar(true).catch(() => null); toast(msgOk); des(r.pedido); return r; };
      if ($('#pdResp', m)) $('#pdResp', m).onclick = async (e) => { const t = $('#pdMsg', m).value.trim(); if (t.length < 2) return erroEm(m, 'Escreva a mensagem.'); e.currentTarget.disabled = true; try { await at({ acao: 'responder', id: p.id, texto: t }, 'Mensagem enviada.'); } catch (er) { erroEm(m, er.message); e.currentTarget.disabled = false; } };
      if ($('#pdCanc', m)) $('#pdCanc', m).onclick = async (e) => { if (!confirm('Cancelar este pedido?')) return; e.currentTarget.disabled = true; try { await at({ acao: 'cancelar', id: p.id }, 'Pedido cancelado.'); } catch (er) { erroEm(m, er.message); e.currentTarget.disabled = false; } };
      const ac = $('#pdAceito', m), ba = $('#pdAceitar', m);
      if (ac && ba) {
        ac.onchange = () => (ba.disabled = !ac.checked);
        ba.onclick = async () => { ba.disabled = true; ba.textContent = 'Aceitando…'; const e2 = $('#pdErr2', m);
          try { const r = await api('pedidos', { acao: 'aceitar', id: p.id, aceito: true }); PD.em = 0; await carregar(true).catch(() => null); try { S.dados = await api('eu'); } catch (er) { } toast('Acordo feito. As parcelas estão em Faturas.'); des(r.pedido); if (S.aba === 'inicio' || S.aba === 'faturas') { const aberta = document.querySelector('.fundo-m'); render(); if (aberta && !aberta.isConnected) document.body.appendChild(aberta); } }
          catch (er) { e2.innerHTML = `<div class="msg">${esc(er.message)}</div>`; ba.disabled = false; ba.innerHTML = `${IC.ok} Aceitar o acordo`; } };
        $('#pdRecusar', m).onclick = async (e) => { const motivo = ($('#pdMsg', m)?.value || '').trim(); e.currentTarget.disabled = true; try { await at({ acao: 'recusar', id: p.id, motivo }, 'A equipe vai preparar outra proposta.'); } catch (er) { $('#pdErr2', m).innerHTML = `<div class="msg">${esc(er.message)}</div>`; e.currentTarget.disabled = false; } };
      }
    };
    des(p);
  }
  window.nexumPedidos = { abrirNovo, abrirMeus, abrirPedido, carregar };

  // link direto: pay.nexumdp.com.br/#pedidos (vem no e-mail das respostas). Este arquivo carrega depois do visual novo.
  if (location.hash === '#pedidos') sessionStorage.setItem('npay:pedidos', '1');
  const _render = render;
  render = function () {
    const r = _render.apply(this, arguments);
    if (sessionStorage.getItem('npay:pedidos') && S.dados?.liberado) { sessionStorage.removeItem('npay:pedidos'); history.replaceState(null, '', location.pathname + location.search); setTimeout(abrirMeus, 50); }
    return r;
  };
})();
