/* ============================================================ NEXUM PAY · Cliente Ouro no app do cliente (21/12/2026)
   Só aparece com o programa ligado no Portal do Dono. No Início: nível, mensalidades seguidas em dia e quanto falta para o próximo nível.
   Na fatura com desconto: a linha "Desconto Cliente Ouro".
   Para voltar: tirar a linha <script src="cliente-ouro-app.js"> do index.html. */
'use strict';
(function () {
  if (typeof pgInicio !== 'function' || typeof abrirFatura !== 'function') return;
  const teste = () => typeof TOKEN_TESTE !== 'undefined' && S.token === TOKEN_TESTE;
  const IC = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6"/><path d="m8.5 14.2-1.5 7.3 5-2.8 5 2.8-1.5-7.3"/><path d="m12 6.3.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/></svg>';
  const st = document.createElement('style');
  st.textContent = `
.ouro-card{margin-top:16px;padding:18px;border-radius:18px;background:linear-gradient(135deg,#2A1E05,#3D2A06 55%,#1C1404);border:1px solid #A16207;color:#FDF6E3}
.ouro-card .t{display:flex;align-items:center;gap:12px}.ouro-card .ic{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg,#FCD34D,#B45309);color:#1C1404;flex:none}
.ouro-card h3{margin:0;font-size:16px;color:#FDE68A}.ouro-card .t small{display:block;color:#E9D5A6;font-size:12.5px;margin-top:2px}
.ouro-card .nv{margin-left:auto;font:700 13px Poppins,Inter,sans-serif;padding:5px 11px;border-radius:99px;background:#FCD34D;color:#1C1404;white-space:nowrap}.ouro-card .nv.off{background:#ffffff1f;color:#FDE68A}
.ouro-card .barra{height:8px;border-radius:99px;background:#ffffff1f;overflow:hidden;margin:14px 0 8px}.ouro-card .barra i{display:block;height:100%;background:linear-gradient(90deg,#F59E0B,#FDE68A)}
.ouro-card .lin{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:#F5E7C4}.ouro-card .lin b{color:#FDE68A}
.ouro-card .niveis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:14px}
.ouro-card .niveis div{border:1px solid #A1620766;border-radius:12px;padding:9px 10px;font-size:12.5px;color:#F5E7C4}.ouro-card .niveis div b{display:block;font-size:15px;color:#FDE68A}
.ouro-card .niveis div.on{background:#FCD34D1f;border-color:#FCD34D}
.ouro-card .s{font-size:12px;color:#D6C49A;margin-top:10px}
.ouro-fat{display:flex;justify-content:space-between;gap:10px;margin-top:10px;padding:10px 12px;border-radius:12px;background:#3D2A0640;border:1px solid #A1620766;font-size:13px}.ouro-fat b{color:#B45309}
html.pv .ouro-fat b{color:#D97706}
`;
  document.head.appendChild(st);

  let cache = null;
  async function dados() {
    if (teste()) return { ligado: true, empresas: [{ matricula: MAT_TESTE, sistema: 'NEXUM RH (exemplo)', elegivel: true, motivos: [], seguidas: 7, nivel: { nome: 'Ouro', meses: 6, pct: 10 }, proximo: { nome: 'Ouro Plus', meses: 12, pct: 20, faltam: 5 }, niveis: [{ nome: 'Ouro', meses: 6, pct: 10 }, { nome: 'Ouro Plus', meses: 12, pct: 20 }, { nome: 'Ouro Max', meses: 24, pct: 30, exigeAuto: true }], cicloMeses: 6, toleranciaDias: 0, titulo: 'Cliente Ouro NEXUM', texto: 'Pague as mensalidades em dia e ganhe desconto numa mensalidade a cada 6 meses: 10%, 20% ou 30%.' }] };
    if (!cache) cache = api('clienteOuro', {}).catch(() => ({ ligado: false }));
    return cache;
  }
  function cartao(e, multi) {
    const meta = e.proximo ? e.proximo.meses : (e.nivel ? e.nivel.meses : 1), pct = Math.min(100, Math.round((e.seguidas / meta) * 100));
    const falta = !e.elegivel ? `Fora do programa agora: ${esc(e.motivos.join(', '))}.` : e.proximo ? `Faltam <b>${e.proximo.faltam}</b> mensalidade${e.proximo.faltam === 1 ? '' : 's'} em dia para o <b>${esc(e.proximo.nome)} (${e.proximo.pct}%)</b>${e.proximo.precisaAuto ? ', com pagamento automático ligado' : ''}.` : 'Você está no nível mais alto.';
    return `<div class="card ouro-card"><div class="t"><span class="ic">${IC}</span><div><h3>${esc(e.titulo || 'Cliente Ouro')}${multi ? ' · ' + esc(e.sistema) : ''}</h3><small>${esc(e.texto || '')}</small></div><span class="nv${e.nivel ? '' : ' off'}">${e.nivel ? esc(e.nivel.nome) + ' ' + e.nivel.pct + '%' : 'Sem nível ainda'}</span></div>
      <div class="barra"><i style="width:${pct}%"></i></div>
      <div class="lin"><span><b>${e.seguidas}</b> mensalidade${e.seguidas === 1 ? '' : 's'} seguida${e.seguidas === 1 ? '' : 's'} em dia</span><span>${falta}</span></div>
      <div class="niveis">${(e.niveis || []).map((n) => `<div class="${e.nivel && e.nivel.nome === n.nome ? 'on' : ''}"><b>${n.pct}%</b>${esc(n.nome)} · ${n.meses} meses${n.exigeAuto ? ' + pagamento automático' : ''}</div>`).join('')}</div>
      <p class="s">O desconto entra sozinho numa mensalidade a cada ${e.cicloMeses} meses. Pagar depois do vencimento${e.toleranciaDias ? ` (mais ${e.toleranciaDias} dia${e.toleranciaDias === 1 ? '' : 's'} de tolerância)` : ''} zera a contagem.</p></div>`;
  }
  const _pgInicio = pgInicio;
  pgInicio = function () {
    const v = _pgInicio.apply(this, arguments);
    if (S.dados && S.dados.liberado) dados().then((r) => {
      if (!r || !r.ligado || S.aba !== 'inicio' || document.querySelector('#pg .ouro-card')) return;
      const l = (r.empresas || []).filter((e) => !S.emp || e.matricula === S.emp); if (!l.length) return;
      const pg = document.getElementById('pg'), alvo = pg && pg.querySelector('.fid-of, .fid-on');
      const html = l.map((e) => cartao(e, l.length > 1)).join('');
      if (alvo) alvo.insertAdjacentHTML('beforebegin', html); else if (pg) pg.insertAdjacentHTML('beforeend', html);
    });
    return v;
  };
  const _abrirFatura = abrirFatura;
  abrirFatura = async function (f) {
    const v = await _abrirFatura.apply(this, arguments);
    if (f && f.descontoOuro) { const m = [...document.querySelectorAll('.fundo-m')].pop(), info = m && m.querySelector('.info');
      if (info && !m.querySelector('.ouro-fat')) info.insertAdjacentHTML('afterend', `<div class="ouro-fat"><span>Desconto Cliente Ouro · ${esc(f.descontoOuro.nivel)} ${f.descontoOuro.pct}% (de ${brl(f.descontoOuro.valorCheio)})</span><b>- ${brl(f.descontoOuro.desconto)}</b></div>`); }
    return v;
  };
})();
