/* ============================================================ NEXUM PAY · Linha do tempo do contrato (27/12/2026)
   Perfil > Linha do tempo: tudo o que mudou no contrato, com data (início, liberação, plano, valor, reajuste,
   vencimento, fidelidade e descontos), do mais novo para o mais antigo. Precisa do servidor com /saude extrasApp EX-27-dez.
   Para voltar: tirar a linha <script src="linha-tempo-27dez.js"> do index.html. */
'use strict';
(function () {
  const NPX = window.NPX; if (!NPX) return;
  const IC = NPX.svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
  const P = {
    inicio: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>', acesso: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0"/>',
    plano: '<path d="M12 19V6"/><path d="m6 11 6-6 6 6"/>', reajuste: '<path d="M3 17 9 11l4 4 8-8"/><path d="M15 7h6v6"/>', valor: '<path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
    vencimento: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', fidelidade: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    fim: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', desconto: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>', acordo: '<path d="M8 12l3 3 5-6"/><rect x="3" y="4" width="18" height="16" rx="2"/>',
  };
  const COR = { inicio: '#64748B', acesso: '#0EA5A4', plano: '#7C3AED', reajuste: '#F59E0B', valor: '#22C55E', vencimento: '#0EA5E9', fidelidade: '#EAB308', fim: '#EAB308', desconto: '#22C55E', acordo: '#1F7BFF' };
  const st = document.createElement('style');
  st.textContent = `.npx-lt{position:relative;margin-top:14px;padding-left:4px}.npx-lt:before{content:'';position:absolute;left:21px;top:6px;bottom:6px;width:2px;background:var(--borda,#1E3570)}
.npx-ev{position:relative;display:grid;grid-template-columns:36px 1fr;gap:12px;padding:8px 0}.npx-ev .bo{width:36px;height:36px;border-radius:12px;display:grid;place-items:center;color:#fff;position:relative;z-index:1}
.npx-ev .tp{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}.npx-ev b{font-size:14.5px}.npx-ev time{font-size:12.5px;color:var(--mut)}.npx-ev p{margin:2px 0 0;font-size:13.5px;color:var(--mut)}
.npx-ev.fut{opacity:.75}.npx-ev.fut .bo{background:transparent!important;border:2px dashed #EAB308;color:#EAB308}.npx-ev .sis{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#1F7BFF26;color:#8EC2FF}
.npx-contr{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-top:10px}.npx-contr div{padding:12px;border-radius:14px;background:var(--sup2,#0C1D48);border:1px solid var(--borda,#1E3570)}.npx-contr small{display:block;color:var(--mut);font-size:12px}`;
  document.head.appendChild(st);

  async function dados() {
    if (NPX.teste()) {
      const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
      return { contratos: [{ matricula: 'M8756300', sistema: 'NEXUM RH (exemplo)', plano: 'profissional', valorMensal: 89.91, diaVencimento: 10, fidelidade: { meses: 12, fim: d(300), mensal: 89.91 } }],
        eventos: [{ data: d(300), tipo: 'fim', titulo: 'Fim da fidelidade (previsto)', texto: '', futuro: true, sistema: 'NEXUM RH (exemplo)' }, { data: d(-20), tipo: 'desconto', titulo: 'Desconto Cliente Ouro (Prata)', texto: '5% na mensalidade: R$ 4,50 a menos.', sistema: 'NEXUM RH (exemplo)' },
          { data: d(-60), tipo: 'fidelidade', titulo: 'Plano Fidelidade', texto: '12 meses, mensalidade de R$ 99,90 para R$ 89,91.', sistema: 'NEXUM RH (exemplo)' }, { data: d(-120), tipo: 'reajuste', titulo: 'Mensalidade reajustada', texto: 'De R$ 94,90 para R$ 99,90.', sistema: 'NEXUM RH (exemplo)' },
          { data: d(-200), tipo: 'acesso', titulo: 'Acesso liberado', texto: 'A empresa passou a pagar as mensalidades pelo app.', sistema: 'NEXUM RH (exemplo)' }, { data: d(-201), tipo: 'inicio', titulo: 'Entrada no Nexum Pay', texto: 'Plano profissional, mensalidade de R$ 94,90, vencimento todo dia 10.', sistema: 'NEXUM RH (exemplo)' }] };
    }
    return api('linhaTempo', {});
  }
  NPX.secao({ k: 'linhaTempo', nome: 'Linha do tempo', ic: IC, desenhar: async (el) => {
    el.innerHTML = '<div class="card pv-bloco"><div class="carregando" style="min-height:120px"><div class="giro"></div></div></div>';
    let r; try { r = await dados(); } catch (e) { el.innerHTML = `<div class="card pv-bloco"><h3>Linha do tempo do contrato</h3><div class="msg">${esc(NPX.erroRota(e))}</div></div>`; return; }
    const varios = (r.contratos || []).length > 1;
    el.innerHTML = `<div class="card pv-bloco npx-card"><h3>${IC}Seu contrato hoje</h3><div class="npx-contr">${(r.contratos || []).map((c) => `<div><small>${esc(c.sistema)}${c.plano ? ' · plano ' + esc(c.plano) : ''}</small><b>${brl(c.valorMensal)}/mês</b><small>vence todo dia ${esc(c.diaVencimento || '')}${c.fidelidade?.fim ? ' · fidelidade até ' + dataBr(c.fidelidade.fim) : ''}</small></div>`).join('')}</div></div>
      <div class="card pv-bloco npx-card"><h3>${IC}Linha do tempo do contrato</h3><p class="s">Tudo o que mudou no contrato, com a data: plano, valor, reajuste, vencimento, fidelidade e descontos.</p>
      ${(r.eventos || []).length ? `<div class="npx-lt">${r.eventos.map((e) => `<div class="npx-ev ${e.futuro ? 'fut' : ''}"><span class="bo" style="background:${COR[e.tipo] || '#475569'}">${NPX.svg(P[e.tipo] || P.inicio, 18)}</span><div><div class="tp"><b>${esc(e.titulo)}</b><time>${dataBr(e.data)}</time>${varios ? `<span class="sis">${esc(e.sistema)}</span>` : ''}</div>${e.texto ? `<p>${esc(e.texto)}</p>` : ''}</div></div>`).join('')}</div>` : '<div class="npx-vazio">Ainda não há mudanças registradas no contrato.</div>'}</div>`;
  } });
})();
