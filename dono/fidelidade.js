/* NEXUM PAY · Portal do Dono · Plano Fidelidade (15/12/2026)
   - NEXUM RH: mostra os preços com fidelidade (definidos no Painel do Dono do NEXUM RH > Plano Fidelidade).
   - NexumCell e DATACON: liga a fidelidade com o percentual de desconto e o prazo. Desligado, o cliente não vê nada.
   - Lista os clientes em fidelidade e abre o contrato assinado.
   Arquivo à parte para não mexer no index.html (só entra no menu e na tela). */
(function () {
  'use strict';
  if (typeof MENU === 'undefined' || typeof render !== 'function') return;
  const grp = MENU.find((g) => g[0] === 'COBRANÇA'); if (grp && !grp[1].some((x) => x[0] === 'fidelidade')) grp[1].push(['fidelidade', 'Plano Fidelidade']);
  ICP.fidelidade = 'fid'; IC.fid = I('<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-2.6 5 2.6-1.5-7"/>');
  const _g = pgGeral; pgGeral = function () { return S.pg === 'fidelidade' ? pgFidelidade() : _g.apply(this, arguments); };
  const NOMES = { NEXUMCELL: 'NexumCell', DATACON: 'DATACON' }, COR = { NEXUMCELL: '#7C3AED', DATACON: '#0EA5E9' };
  const pct = (v) => String(v).replace('.', ',');
  const dia = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
  async function pgFidelidade() {
    const d = await api('fidelidade', {});
    const rh = d.rh || { planos: [], meses: 12 }, ativos = d.clientes.filter((c) => c.ativa);
    $('#pg').innerHTML = `<div class="topo"><div><h1>Plano Fidelidade</h1><p>Desconto na mensalidade em troca de permanência. O cliente escolhe e assina no app do Nexum Pay, o desconto já vale nas faturas e o contrato vai em PDF por e-mail.</p></div></div>
      <div class="grade g3" style="margin-bottom:16px"><div class="card kpi azul"><small>Clientes em fidelidade</small><b>${ativos.length}</b><span>${d.clientes.length - ativos.length} encerrado(s)</span></div>
        <div class="card kpi"><small>Desconto concedido por mês</small><b>${brl(ativos.reduce((s, c) => s + (c.descontoMensal || 0), 0))}</b><span>soma dos clientes ativos</span></div>
        <div class="card kpi"><small>Receita garantida até o fim</small><b>${brl(ativos.reduce((s, c) => s + c.mensal * Math.max(0, c.meses - (c.mes || 0) + 1), 0))}</b><span>mensalidades que faltam</span></div></div>
      <div class="grade g3">
        <div class="card org" style="--c:#1F7BFF"><h3><i></i>NEXUM RH · ${rh.meses} meses</h3>
          ${rh.planos.length ? `<table style="margin-top:8px"><thead><tr><th>Plano</th><th class="n">Cheio</th><th class="n">Fidelidade</th></tr></thead><tbody>${rh.planos.map((p) => `<tr><td>${esc(p.nome)}</td><td class="n">${brl(p.cheio)}</td><td class="n"><b>${brl(p.fiel)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="s">Sem preços de fidelidade.</p>'}
          <p class="s" style="margin-top:10px">Os preços vêm do Painel do Dono do NEXUM RH, em Plano Fidelidade. ${rh.ligada === false ? '<b>Desligado lá.</b>' : ''}</p></div>
        ${['NEXUMCELL', 'DATACON'].map((o) => { const x = d[o] || {}; return `<div class="card org" style="--c:${COR[o]}"><div style="display:flex;justify-content:space-between;align-items:center"><h3><i></i>${NOMES[o]}</h3>${x.ligada ? '<span class="pill ok">Ligado</span>' : '<span class="pill">Desligado</span>'}</div>
          <label class="l" style="margin-top:12px">Desconto na mensalidade (%)</label><input class="inp" data-pct="${o}" inputmode="decimal" placeholder="Ex.: 10" value="${x.descontoPct ? pct(x.descontoPct) : ''}">
          <label class="l" style="margin-top:10px">Prazo de permanência</label><select class="inp" data-mes="${o}">${[6, 12, 18, 24].map((n) => `<option value="${n}" ${n === (x.meses || 12) ? 'selected' : ''}>${n} meses</option>`).join('')}</select>
          ${o === 'NEXUMCELL' ? (() => { const nb = (x.niveis || [])[0] || {}, np = (x.niveis || [])[1]; return `<label class="l" style="margin-top:10px">Licenças de venda grátis na Básica</label><input class="inp" data-lic="b" inputmode="numeric" value="${nb.licencas ?? 2}">
          <div style="border-top:1px solid var(--linha);margin-top:14px;padding-top:12px"><div style="display:flex;justify-content:space-between;align-items:center"><b>Fidelidade Premium</b><label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-pon ${np || !x.ligada ? 'checked' : ''}> Oferecer</label></div>
          <div class="grade g3" style="gap:8px;margin-top:8px"><div><label class="l">Desconto (%)</label><input class="inp" data-ppct inputmode="decimal" value="${np ? pct(np.descontoPct) : x.descontoPct ? pct(x.descontoPct) : ''}"></div><div><label class="l">Prazo</label><select class="inp" data-pmes>${[12, 18, 24, 36].map((n) => `<option value="${n}" ${n === (np?.meses || 24) ? 'selected' : ''}>${n} meses</option>`).join('')}</select></div><div><label class="l">Licenças</label><input class="inp" data-plic inputmode="numeric" value="${np?.licencas ?? 10}"></div></div></div>`; })() : ''}
          <p class="s" data-ex="${o}" style="margin-top:8px"></p>
          <div style="display:flex;gap:8px;margin-top:10px">${x.ligada ? `<button class="bt" data-sal="${o}" data-on="1">Salvar</button><button class="bt sec" data-sal="${o}" data-on="0">Desligar</button>` : `<button class="bt" data-sal="${o}" data-on="1">Ligar a fidelidade</button>`}</div></div>`; }).join('')}
      </div>
      <div class="card" style="margin-top:16px"><h3 style="margin-bottom:6px">Links para divulgar</h3>
        <p class="s">Dentro dos sistemas: menu Plano Fidelidade no Portal do Gerente da NexumCell (grupo Financeiro) e no DATACON (administrador). O botão Contratar leva ao app já no sistema certo: <a href="https://pay.nexumdp.com.br/?fidelidade=1&sistema=nexumcell" target="_blank" rel="noopener">NexumCell</a> · <a href="https://pay.nexumdp.com.br/?fidelidade=1&sistema=datacon" target="_blank" rel="noopener">DATACON</a>.</p><p class="s" style="margin-top:6px">Página com os preços do NEXUM RH: <a href="https://rh.nexumdp.com.br/fidelidade.html" target="_blank" rel="noopener">rh.nexumdp.com.br/fidelidade.html</a> · App do cliente já na fidelidade: <a href="https://pay.nexumdp.com.br/?fidelidade=1" target="_blank" rel="noopener">pay.nexumdp.com.br/?fidelidade=1</a>. O cliente também vê um cartão "Plano Fidelidade" no Início do app.</p></div>
      <div class="card" style="margin-top:16px;padding:0"><div style="padding:16px 18px 6px"><h3>Clientes em fidelidade</h3></div>
        ${d.clientes.length ? `<div style="overflow:auto"><table><thead><tr><th>Cliente</th><th>Plano</th><th class="n">Cheio</th><th class="n">Com desconto</th><th>Período</th><th>Situação</th><th></th></tr></thead><tbody>
        ${d.clientes.map((c) => `<tr><td><b>${esc(c.nome)}</b><div class="s">${orgTag(c.origem)} ${esc(c.matricula)}</div></td><td>${esc(c.planoNome || '')}${c.descontoPct ? ` · ${pct(c.descontoPct)}%` : ''}${c.licencas ? `<div class="s">${c.licencas} licenças em bônus · ${c.licencasCredito?.ok ? 'creditadas' : '<b style="color:#B45309">ainda não creditadas</b>'}</div>` : ''}</td><td class="n">${brl(c.cheio)}</td><td class="n"><b>${brl(c.mensal)}</b></td><td>${dia(c.inicio)} a ${dia(c.fim)}${c.ativa ? `<div class="s">mês ${c.mes} de ${c.meses}</div>` : ''}</td><td>${c.ativa ? '<span class="pill ok">Ativa</span>' : c.encerradaEm ? '<span class="pill bad">Encerrada</span>' : '<span class="pill">Concluída</span>'}</td><td class="n">${c.licencas && !c.licencasCredito?.ok ? `<button class="bt" data-cred="${esc(c.matricula)}">Creditar licenças</button> ` : ''}<button class="bt sec" data-ct="${esc(c.tok)}">Contrato</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="s" style="padding:0 18px 18px">Nenhum cliente aderiu ainda.</p>'}</div>`;
    const ex = (o) => { const v = Number(String($(`[data-pct="${o}"]`).value).replace(',', '.')) || 0, base = o === 'NEXUMCELL' ? 79.99 : 199.9; $(`[data-ex="${o}"]`).textContent = v > 0 && v < 100 ? `Exemplo: mensalidade de ${brl(base)} passa a ${brl(Math.round(base * (1 - v / 100) * 100) / 100)}. A multa por sair antes é o desconto que faltaria até o fim.` : 'Escreva o percentual para ver um exemplo.'; };
    ['NEXUMCELL', 'DATACON'].forEach((o) => { ex(o); $(`[data-pct="${o}"]`).oninput = () => ex(o); });
    $$('[data-sal]').forEach((b) => (b.onclick = () => {
      const o = b.dataset.sal, on = b.dataset.on === '1', v = Number(String($(`[data-pct="${o}"]`).value).replace(',', '.')) || 0;
      if (on && !(v > 0 && v < 100)) return toast('Escreva o percentual de desconto (entre 0 e 100).');
      if (on && !confirm(`Ligar o Plano Fidelidade do ${NOMES[o]} com ${pct(v)}% de desconto por ${$(`[data-mes="${o}"]`).value} meses? Os clientes passam a ver a oferta no app do Nexum Pay.`)) return;
      const dados = { ligada: on, descontoPct: v, meses: Number($(`[data-mes="${o}"]`).value) };
      if (o === 'NEXUMCELL') { const n = (q) => Number(String($(q).value).replace(',', '.')) || 0; dados.licencas = Math.max(0, Math.floor(n('[data-lic="b"]'))); dados.premium = { ligada: $('[data-pon]').checked, descontoPct: n('[data-ppct]') || v, meses: Number($('[data-pmes]').value), licencas: Math.max(0, Math.floor(n('[data-plic]'))) }; }
      acao(b, () => api('fidelidade', { salvar: { [o]: dados } }), on ? 'Plano Fidelidade salvo.' : 'Plano Fidelidade desligado.').then(pgFidelidade);
    }));
    $$('[data-cred]').forEach((b) => (b.onclick = () => acao(b, () => api('fidelidade', { creditar: b.dataset.cred }), 'Licenças creditadas na loja.').then(pgFidelidade)));
    $$('[data-ct]').forEach((b) => (b.onclick = () => acao(b, async () => {
      const c = await api('fidelidadeContrato', { tok: b.dataset.ct });
      modal(`<div class="cab"><div><h3>Contrato do Plano Fidelidade</h3><p>${esc(c.empresa || '')} · assinado em ${new Date(c.assinadaEm).toLocaleString('pt-BR')}${c.email ? ` · e-mail ${c.email.ok ? 'enviado' : 'não enviado (' + esc(c.email.motivo || '') + ')'}` : ''}</p></div><button class="x" aria-label="Fechar">${I('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div>
        <div class="corpo"><div style="font:14px/1.6 Georgia,serif;color:#111">${c.html}</div>
        <div class="card" style="margin-top:12px;background:#F7F9FF"><b>Certificado de assinatura eletrônica</b><table style="margin-top:6px">${[['Assinado por', c.nome], ['CPF', docFmt(c.cpf)], ['IP', c.ip], ['Aparelho', c.aparelho], ['SHA-256', c.hash]].map(([k, v]) => `<tr><td class="s">${k}</td><td style="word-break:break-all"><b>${esc(v || '')}</b></td></tr>`).join('')}</table>${/^data:image\/png;base64,/.test(c.assinatura || '') ? `<img src="${esc(c.assinatura)}" alt="Assinatura" style="max-width:260px;background:#fff;border:1px solid var(--linha);border-radius:8px;margin-top:8px">` : ''}</div></div>`, true);
    })));
  }
  window.pgFidelidade = pgFidelidade;
  if (S.pg === 'fidelidade' && S.eu) render();
})();
