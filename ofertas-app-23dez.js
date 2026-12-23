/* ============================================================ NEXUM PAY · Ofertas da NEXUM no app do cliente (23/12/2026)
   A equipe manda pelo CRM (ficha do cliente > Ofertas para o cliente): Plano Fidelidade, upgrade de plano ou proposta com link.
   No Início aparece o quadro "Ofertas da NEXUM" com o resumo, a validade e o botão para abrir a oferta.
   Só mostra links da própria NEXUM (pay, vendas e rh .nexumdp.com.br). Precisa do servidor com ofertas (/saude ofertas OF-23-dez).
   Para voltar: tirar a linha <script src="ofertas-app-23dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof pgInicio !== 'function') return;
  const teste = () => typeof TOKEN_TESTE !== 'undefined' && S.token === TOKEN_TESTE;
  const IC = {
    fidelidade: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    upgrade: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V6"/><path d="m6 11 6-6 6 6"/><path d="M5 21h14"/></svg>',
    proposta: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/><path d="M8.5 13h7M8.5 16.5h5"/></svg>',
    abrir: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5H10"/></svg>',
    fechar: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  const NOME = { fidelidade: 'Plano Fidelidade', upgrade: 'Upgrade de plano', proposta: 'Proposta' };
  const st = document.createElement('style');
  st.textContent = `
.of-pay{margin:16px 0;padding:18px;border-radius:18px;background:linear-gradient(135deg,#0B2463,#0A1A49 60%,#081538);border:1px solid #2A4A92}
.of-pay .of-h{display:flex;align-items:center;gap:10px;margin-bottom:12px}.of-pay .of-h h3{margin:0;font-size:16px}.of-pay .of-h small{color:var(--mut);font-size:12.5px;display:block}
.of-pay .of-h .n{margin-left:auto;font-size:12px;font-weight:700;padding:4px 10px;border-radius:99px;background:#1F7BFF33;color:#BFD8FF}
.of-it{display:grid;grid-template-columns:auto 1fr;gap:12px;padding:14px;border-radius:14px;background:#0C1D48;border:1px solid #1E3570;position:relative}.of-it+.of-it{margin-top:10px}
.of-it .ic{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg,#2E8BFF,#1663F0);color:#fff}
.of-it.fidelidade .ic{background:linear-gradient(135deg,#FCD34D,#B45309);color:#1C1404}.of-it.upgrade .ic{background:linear-gradient(135deg,#34D399,#047857)}
.of-it .tp{font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#8EC2FF}.of-it .tp .novo{margin-left:6px;padding:2px 7px;border-radius:99px;background:#22C55E;color:#04210F;letter-spacing:0}
.of-it h4{margin:2px 30px 4px 0;font-size:15px}.of-it .emp{font-size:12.5px;color:var(--mut)}
.of-it .vl{display:flex;flex-wrap:wrap;gap:6px 14px;margin:8px 0;font-size:13px;color:#CFE0FF}.of-it .vl b{color:#fff}.of-it .vl s{color:var(--mut)}
.of-it .tx{font-size:13px;color:#C9D6F2;white-space:pre-line;max-height:4.6em;overflow:hidden;position:relative}.of-it .tx.aberto{max-height:none}
.of-it .mais{background:none;border:0;color:#8EC2FF;font-weight:600;font-size:12.5px;padding:4px 0}
.of-it .ac{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.of-it .ac .bt{padding:11px 16px;font-size:14px;text-decoration:none}
.of-it .x{position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:9px;border:0;background:transparent;color:var(--mut);display:grid;place-items:center}.of-it .x:hover{background:#ffffff14;color:#fff}
.of-it .sem{font-size:12.5px;color:var(--mut)}
@media(max-width:560px){.of-it{grid-template-columns:1fr}.of-it .ic{width:38px;height:38px}}
`;
  document.head.appendChild(st);

  const OCULTAS = 'npay:ofx';
  const ocultas = () => { try { return JSON.parse(localStorage.getItem(OCULTAS) || '[]'); } catch (e) { return []; } };
  const ocultar = (id) => { const l = ocultas().filter((x) => x !== id); l.push(id); localStorage.setItem(OCULTAS, JSON.stringify(l.slice(-40))); };
  const dt = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '');
  const LINK_OK = /^https:\/\/(pay|vendas|rh)\.nexumdp\.com\.br\//;

  let cache = null, quando = 0;
  async function dados() {
    if (teste()) return { itens: [{ id: 'demo', tid: 'demo', tipo: 'fidelidade', titulo: 'Plano Fidelidade com mensalidade menor', empresa: 'Empresa de Teste', texto: 'Olá! Com o Plano Fidelidade de 12 meses a sua mensalidade passa de R$ 349,00 para R$ 299,00.\nÉ só abrir o link e assinar.', link: 'https://pay.nexumdp.com.br/?fidelidade=1&plano=profissional', mensal: 299, cheio: 349, meses: 12, validade: '2027-01-06', vista: false }] };
    if (!cache || Date.now() - quando > 120000) { quando = Date.now(); cache = api('ofertas', {}).catch(() => ({ itens: [] })); }
    return cache;
  }
  function item(o, varias) {
    const tipo = NOME[o.tipo] ? o.tipo : 'proposta', link = LINK_OK.test(o.link || '') ? o.link : '';
    const valores = [];
    if (o.mensal) valores.push(`Mensalidade <b>${brl(o.mensal)}</b>${o.cheio && o.cheio > o.mensal ? ` <s>${brl(o.cheio)}</s>` : ''}`);
    if (o.meses > 1) valores.push(`${o.meses} meses`);
    if (o.desconto) valores.push(`${o.desconto}% de desconto`);
    if (o.validade) valores.push(`Vale até ${dt(o.validade)}`);
    return `<div class="of-it ${tipo}" data-of="${esc(o.id)}" data-ot="${esc(o.tid)}"><span class="ic">${IC[tipo]}</span><div>
      <div class="tp">${NOME[tipo]}${o.vista ? '' : '<span class="novo">Nova</span>'}</div>
      <h4>${esc(o.titulo || NOME[tipo])}</h4>${varias && o.empresa ? `<div class="emp">${esc(o.empresa)}</div>` : ''}
      ${valores.length ? `<div class="vl">${valores.map((v) => `<span>${v}</span>`).join('')}</div>` : ''}
      ${o.texto ? `<div class="tx">${esc(o.texto)}</div>${o.texto.length > 160 || o.texto.split('\n').length > 3 ? '<button class="mais" type="button">Ler tudo</button>' : ''}` : ''}
      <div class="ac">${link ? `<a class="bt" href="${esc(link)}" target="_blank" rel="noopener">${IC.abrir} Abrir a oferta</a>` : '<span class="sem">Fale com a NEXUM pelo suporte para aceitar esta oferta.</span>'}</div>
      </div><button class="x" type="button" title="Esconder esta oferta" aria-label="Esconder esta oferta">${IC.fechar}</button></div>`;
  }
  function montar(pg, l) {
    const varias = new Set(l.map((o) => o.tid)).size > 1;
    const html = `<div class="of-pay"><div class="of-h"><div><h3>Ofertas da NEXUM</h3><small>Enviadas pela nossa equipe para a sua empresa</small></div>${l.length > 1 ? `<span class="n">${l.length} ofertas</span>` : ''}</div>${l.map((o) => item(o, varias)).join('')}</div>`;
    const alvo = pg.querySelector('.pv-topo2') || pg.querySelector('.grade.g2');
    if (alvo) alvo.insertAdjacentHTML('afterend', html); else pg.insertAdjacentHTML('beforeend', html);
    const box = pg.querySelector('.of-pay');
    box.addEventListener('click', (ev) => {
      const it = ev.target.closest('.of-it'); if (!it) return;
      if (ev.target.closest('.mais')) { const tx = it.querySelector('.tx'); tx.classList.toggle('aberto'); ev.target.closest('.mais').textContent = tx.classList.contains('aberto') ? 'Mostrar menos' : 'Ler tudo'; return; }
      if (ev.target.closest('.x')) { ocultar(it.dataset.of); it.remove(); if (!box.querySelector('.of-it')) box.remove(); return; }
    });
    if (!teste()) l.filter((o) => !o.vista).forEach((o) => { o.vista = true; api('ofertaVista', { tid: o.tid, id: o.id }).catch(() => {}); });
  }
  const _pgInicio = pgInicio;
  pgInicio = function () {
    const v = _pgInicio.apply(this, arguments);
    if (S.dados && S.dados.liberado) dados().then((r) => {
      const pg = document.getElementById('pg');
      if (!pg || S.aba !== 'inicio' || pg.querySelector('.of-pay')) return;
      const esc_ = ocultas(), l = ((r && r.itens) || []).filter((o) => !esc_.includes(o.id)); if (!l.length) return;
      montar(pg, l);
    });
    return v;
  };
  window.NPAY_OFERTAS = { recarregar: () => { cache = null; } };
})();
