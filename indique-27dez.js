/* ============================================================ NEXUM PAY · Indique e ganhe (27/12/2026)
   Perfil > Indique e ganhe: o link de indicação (o mesmo código do NEXUM RH), os indicados, quem já virou cliente
   e o desconto acumulado (30% de uma mensalidade por indicado que pagou a primeira, configurável no Portal do Dono).
   No Início, um atalho pequeno. Precisa do servidor com /saude extrasApp EX-27-dez.
   Para voltar: tirar a linha <script src="indique-27dez.js"> do index.html. */
'use strict';
(function () {
  const NPX = window.NPX; if (!NPX || typeof pgInicio !== 'function') return;
  const IC = NPX.svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>');
  const IC_PRES = NPX.svg('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v9H5v-9"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>', 22);
  const IC_ZAP = NPX.svg('<path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1z"/><path d="M9 9.5c.3 2 2.5 4.2 4.5 4.5l1.2-1.2 2 .8c-.2 1.3-1.2 2-2.4 1.9-3.3-.3-6.6-3.6-6.9-6.9-.1-1.2.6-2.2 1.9-2.4l.8 2z"/>');
  const ST = { cliente: ['ok', 'Virou cliente'], teste: ['', 'Em teste'], aguardando: ['warn', 'Falta o 1º pagamento'], contato: ['', 'Em contato'], encerrada: ['off', 'Não fechou'] };
  const st = document.createElement('style');
  st.textContent = `.npx-ind-ini{display:flex;align-items:center;gap:14px;margin:16px 0;padding:16px 18px;border-radius:18px;background:linear-gradient(135deg,#0E3A2A,#0B2463);border:1px solid #1E5A46;cursor:pointer;text-align:left;width:100%;color:inherit;font:inherit}
.npx-ind-ini .ic{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg,#34D399,#047857);color:#fff;flex:none}
.npx-ind-ini .m{flex:1}.npx-ind-ini b{display:block;font-size:15px}.npx-ind-ini small{color:#C9D6F2;font-size:12.5px}.npx-ind-ini .seta{color:#8EC2FF}
html.pv.claro .npx-ind-ini{background:linear-gradient(135deg,#E8FBF2,#EAF1FF);border-color:#BFE8D3}html.pv.claro .npx-ind-ini small{color:#33415F}
.npx-ind-regra{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:14px;background:#16A34A14;border:1px solid #16A34A40;font-size:13.5px;margin-top:10px}.npx-ind-regra .ico{color:#4ADE80;flex:none;margin-top:1px}`;
  document.head.appendChild(st);

  let cache = null, quando = 0;
  async function dados(forcar) {
    if (NPX.teste()) return { ligado: true, codigo: 'teste123', link: 'https://vendas.nexumdp.com.br/?ind=teste123', texto: 'Indique uma empresa para a NEXUM. Quando ela virar cliente (primeira mensalidade paga), você ganha 30% de desconto numa mensalidade. Os descontos se somam.',
      itens: [{ id: 'a', empresa: 'Loja de exemplo Um', desde: '2026-11-20', situacao: 'cliente', clienteDesde: '2026-12-09' }, { id: 'b', empresa: 'Mercado de exemplo', desde: '2026-12-20', situacao: 'teste' }, { id: 'c', empresa: 'Padaria de exemplo', desde: '2026-12-21', situacao: 'contato' }],
      resumo: { total: 3, convertidos: 1, pct: 30, pctTotal: 30, mensal: 99.9, acumulado: 29.97, usado: 0, saldo: 29.97 } };
    if (forcar || !cache || Date.now() - quando > 120000) { quando = Date.now(); cache = api('indicacoes', {}); cache.catch(() => { cache = null; }); }
    return cache;
  }
  const textoConvite = (r) => `Uso o NEXUM para ${S.dados?.cliente?.sistema === 'NEXUM RH' ? 'o RH da empresa (ponto, folha e holerite no celular)' : 'a gestão da empresa'} e recomendo. Teste grátis por este link: ${r.link}`;

  NPX.secao({ k: 'indique', nome: 'Indique e ganhe', ic: IC, desenhar: async (el) => {
    el.innerHTML = '<div class="card pv-bloco"><div class="carregando" style="min-height:120px"><div class="giro"></div></div></div>';
    let r; try { r = await dados(true); } catch (e) { el.innerHTML = `<div class="card pv-bloco"><h3>Indique e ganhe</h3><div class="msg">${esc(NPX.erroRota(e))}</div></div>`; return; }
    if (!r.ligado) { el.innerHTML = '<div class="card pv-bloco"><h3>Indique e ganhe</h3><p class="s">O programa de indicação não está aberto no momento.</p></div>'; return; }
    const z = r.resumo || {};
    el.innerHTML = `<div class="card pv-bloco npx-card"><h3>${IC}Indique e ganhe</h3><p class="s">${esc(r.texto)}</p>
      <div class="npx-linha"><div class="npx-link" id="indLink">${esc(r.link)}</div></div>
      <div class="npx-linha"><button class="bt" id="indCop">${I.copiar} Copiar link</button><button class="bt sec" id="indZap">${IC_ZAP} Mandar pelo WhatsApp</button>${navigator.share ? `<button class="bt sec" id="indSh">${I.seta} Compartilhar</button>` : ''}</div>
      <p class="dica" style="margin-top:10px">Código de indicação: <b>${esc(r.codigo)}</b>. Quem contratar pelo site pode digitar este código no campo "Código de indicação".</p></div>
      <div class="card pv-bloco npx-card"><h3>${IC_PRES.replace('width="22" height="22"', 'width="18" height="18"')}Seu desconto</h3>
      <div class="npx-kpis"><div><small>Indicados</small><b>${z.total || 0}</b></div><div><small>Viraram clientes</small><b>${z.convertidos || 0}</b></div><div><small>Desconto acumulado</small><b>${z.pctTotal || 0}%</b></div></div>
      ${z.convertidos ? `<div class="info"><div><small>Valor do desconto</small><b>${brl(z.acumulado)}</b></div><div><small>Já usado</small><b>${brl(z.usado)}</b></div><div><small>A usar</small><b style="color:var(--ok,#22C55E)">${brl(z.saldo)}</b></div><div><small>Base</small><b>${z.pct}% de ${brl(z.mensal)} por indicado</b></div></div>
        <div class="npx-ind-regra">${I.check}<span>O desconto entra nas próximas mensalidades. A equipe NEXUM confere cada indicação antes de aplicar, e a fatura já vem com o valor menor.</span></div>` : '<p class="s">Assim que uma empresa indicada pagar a primeira mensalidade, o desconto aparece aqui.</p>'}</div>
      <div class="card pv-bloco npx-card"><h3>${IC}Seus indicados</h3>${(r.itens || []).length ? `<div class="npx-lista">${r.itens.map((x) => { const [cl, nm] = ST[x.situacao] || ['', x.situacao]; return `<div class="npx-it"><span class="m"><b>${esc(x.empresa)}</b><small>${x.desde ? 'Indicada em ' + dataBr(x.desde) : 'Indicada'}${x.clienteDesde ? ' · cliente desde ' + dataBr(x.clienteDesde) : ''}</small></span><span class="npx-chip ${cl}">${esc(nm)}</span></div>`; }).join('')}</div>` : '<div class="npx-vazio">Você ainda não tem indicados. Mande o seu link para outras empresas.</div>'}</div>`;
    $('#indCop').onclick = () => copiar(r.link, 'Link copiado!');
    $('#indZap').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(textoConvite(r)), '_blank', 'noopener');
    if ($('#indSh')) $('#indSh').onclick = () => navigator.share({ title: 'NEXUM', text: textoConvite(r) }).catch(() => {});
  } });

  const _pgInicio = pgInicio;
  pgInicio = function () {
    const v = _pgInicio.apply(this, arguments);
    if (!S.dados?.liberado || !S.dados?.cliente?.senhaTrocada) return v;
    dados().then((r) => {
      const pg = $('#pg'); if (!r?.ligado || S.aba !== 'inicio' || !pg || pg.querySelector('.npx-ind-ini')) return;
      const z = r.resumo || {}, sub = z.convertidos ? `${z.convertidos} indicado${z.convertidos === 1 ? '' : 's'} já ${z.convertidos === 1 ? 'virou' : 'viraram'} cliente · ${z.pctTotal}% de desconto acumulado` : `Ganhe ${z.pct || 30}% de desconto para cada empresa indicada que virar cliente`;
      const html = `<button class="npx-ind-ini" type="button"><span class="ic">${IC_PRES}</span><span class="m"><b>Indique e ganhe</b><small>${esc(sub)}</small></span><span class="seta">${I.seta}</span></button>`;
      const alvo = pg.querySelector('.of-pay') || pg.querySelector('.pv-topo2') || pg.querySelector('.grade.g2');
      if (alvo) alvo.insertAdjacentHTML('afterend', html); else pg.insertAdjacentHTML('beforeend', html);
      pg.querySelector('.npx-ind-ini').onclick = () => NPX.abrir('indique');
    }).catch(() => {});
    return v;
  };
})();
