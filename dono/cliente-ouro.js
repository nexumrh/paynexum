/* Portal do Dono do NEXUM PAY · Cliente Ouro (21/12/2026)
   Em Integrações e configurações: ligar/desligar, níveis (nome, meses seguidos em dia, % de desconto, exige pagamento automático),
   tolerância de atraso, ciclo entre prêmios, sistemas que participam, se vale junto com o Plano Fidelidade e o texto que o cliente vê.
   Embaixo, a lista das empresas: sequência em dia, nível e último prêmio. Vem desligado.
   O desconto entra sozinho numa mensalidade nova (gerada com o valor automático) a cada ciclo; mensalidade com valor digitado à mão não recebe.
   Para voltar: tirar a linha <script src="cliente-ouro.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof pgConfig !== 'function' || typeof api !== 'function') return;
  const SIS = [['NEXUM_RH', 'NEXUM RH'], ['NEXUMCELL', 'NexumCell'], ['DATACON', 'DATACON'], ['AVULSO', 'Avulso']];
  const IC_OURO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6"/><path d="m8.5 14.2-1.5 7.3 5-2.8 5 2.8-1.5-7.3"/><path d="m12 6.3.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/></svg>';
  const st = document.createElement('style');
  st.textContent = `.ou-niv{display:grid;grid-template-columns:1.2fr .8fr .8fr 1fr;gap:8px;align-items:center}.ou-niv.cab{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;opacity:.7;margin-top:6px}
.ou-niv label{display:flex;gap:6px;align-items:center;font-size:13px}.ou-sis{display:flex;flex-wrap:wrap;gap:14px}.ou-sis label{display:flex;gap:6px;align-items:center;font-size:13.5px}
.ou-tab{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px}.ou-tab th{text-align:left;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;opacity:.7;padding:8px 6px;border-bottom:1px solid var(--borda,#1E3570)}
.ou-tab td{padding:9px 6px;border-bottom:1px solid var(--borda,#1E3570)}.ou-chip{display:inline-block;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:700;background:#FEF3C7;color:#92400E}.ou-chip.off{background:#E2E8F0;color:#475569}
.ou-tit{display:flex;align-items:center;gap:10px}.ou-tit span{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:#FEF3C7;color:#B45309}
@media (max-width:700px){.ou-niv{grid-template-columns:1fr 1fr}.ou-niv.cab{display:none}}`;
  document.head.appendChild(st);

  const _cfg = pgConfig;
  pgConfig = async function () {
    await _cfg.apply(this, arguments);
    let r; try { r = await api('clienteOuro'); } catch (e) { return; }
    const o = r.config || {}, niv = [...(o.niveis || []), {}, {}].slice(0, Math.max(3, (o.niveis || []).length));
    const card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '16px';
    card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div class="ou-tit"><span>${IC_OURO}</span><h3 style="font-size:16px">Cliente Ouro</h3></div><button class="bt peq" id="ouSal">Salvar</button></div>
      <p class="s">Desconto numa mensalidade para quem paga em dia, por mérito (sem sorteio). A sequência conta as mensalidades mais recentes pagas até o vencimento mais a tolerância; um atraso zera a contagem. O desconto entra sozinho numa mensalidade nova a cada ciclo, no nível que a empresa tem quando a mensalidade é gerada.</p>
      <div class="campos">
        <div><label class="l">Programa</label><select class="inp" id="ouLig"><option value="0" ${o.ligado ? '' : 'selected'}>Desligado</option><option value="1" ${o.ligado ? 'selected' : ''}>Ligado</option></select></div>
        <div><label class="l">Tolerância de atraso (dias)</label><input class="inp" type="number" min="0" max="15" id="ouTol" value="${o.toleranciaDias ?? 0}"></div>
        <div><label class="l">Um prêmio a cada (meses)</label><input class="inp" type="number" min="1" max="24" id="ouCic" value="${o.cicloMeses ?? 6}"></div>
        <div><label class="l">Junto com o Plano Fidelidade</label><select class="inp" id="ouFid"><option value="0" ${o.comFidelidade ? '' : 'selected'}>Não (quem tem fidelidade fica fora)</option><option value="1" ${o.comFidelidade ? 'selected' : ''}>Sim</option></select></div>
      </div>
      <h4 style="font-size:14.5px;margin:18px 0 2px">Níveis</h4>
      <div class="ou-niv cab"><span>Nome</span><span>Meses seguidos em dia</span><span>Desconto (%)</span><span>Exige pagamento automático</span></div>
      ${niv.map((n, i) => `<div class="ou-niv" style="margin-top:6px"><input class="inp" data-nn="${i}" maxlength="30" value="${esc(n.nome || '')}" placeholder="Nome do nível"><input class="inp" type="number" min="1" max="60" data-nm="${i}" value="${n.meses || ''}"><input class="inp" type="number" min="0" max="50" data-np="${i}" value="${n.pct || ''}"><label><input type="checkbox" data-na="${i}" ${n.exigeAuto ? 'checked' : ''}> cartão ou PIX automático</label></div>`).join('')}
      <p class="s" style="margin-top:6px">Deixe o desconto vazio para tirar um nível. Máximo de 50% por nível.</p>
      <h4 style="font-size:14.5px;margin:16px 0 6px">Sistemas que participam</h4>
      <div class="ou-sis">${SIS.map(([k, n]) => `<label><input type="checkbox" data-sis="${k}" ${(o.sistemas || {})[k] ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <div class="campos" style="margin-top:14px">
        <div style="grid-column:1/-1"><label class="l">Título que o cliente vê</label><input class="inp" id="ouTit" maxlength="80" value="${esc(o.titulo || '')}"></div>
        <div style="grid-column:1/-1"><label class="l">Texto que o cliente vê</label><input class="inp" id="ouTxt" maxlength="300" value="${esc(o.texto || '')}"></div>
      </div>
      <h4 style="font-size:14.5px;margin:18px 0 2px">Empresas no programa</h4>
      <table class="ou-tab"><thead><tr><th>Empresa</th><th>Em dia seguidas</th><th>Nível</th><th>Último prêmio</th></tr></thead><tbody>
      ${(r.itens || []).slice(0, 300).map((x) => `<tr><td>${esc(x.nome || x.matricula)}<div class="s" style="font-size:12px">${esc(x.matricula)}${x.elegivel ? '' : ' · fora: ' + esc(x.motivos.join(', '))}</div></td><td>${x.seguidas}</td><td>${x.nivel ? `<span class="ou-chip">${esc(x.nivel)} ${x.pct}%</span>` : '<span class="ou-chip off">sem nível</span>'}</td><td>${x.ultimoPremio ? `${esc(x.ultimoPremio.nivel)} ${x.ultimoPremio.pct}% em ${esc(x.ultimoPremio.competencia)}` : '-'}</td></tr>`).join('') || '<tr><td colspan="4" class="s">Nenhuma empresa ainda.</td></tr>'}</tbody></table>`;
    const pg = document.getElementById('pg'); if (!pg) return; pg.appendChild(card);
    const v = (id) => document.getElementById(id).value, q = (s) => card.querySelector(s);
    document.getElementById('ouSal').onclick = (e) => {
      const niveis = niv.map((_, i) => ({ nome: q(`[data-nn="${i}"]`).value.trim() || 'Ouro', meses: Number(q(`[data-nm="${i}"]`).value) || 0, pct: Number(q(`[data-np="${i}"]`).value) || 0, exigeAuto: q(`[data-na="${i}"]`).checked }))
        .filter((n) => n.meses > 0 && n.pct > 0).map((n) => ({ ...n, pct: Math.min(50, n.pct), meses: Math.min(60, n.meses) }));
      if (!niveis.length) return toast('Deixe pelo menos um nível com meses e desconto.');
      return acao(e.currentTarget, () => api('config', { salvar: { clienteOuro: {
        ligado: v('ouLig') === '1', toleranciaDias: Math.max(0, Math.min(15, Number(v('ouTol')) || 0)), cicloMeses: Math.max(1, Math.min(24, Number(v('ouCic')) || 6)), comFidelidade: v('ouFid') === '1',
        niveis, sistemas: Object.fromEntries(SIS.map(([k]) => [k, q(`[data-sis="${k}"]`).checked])), titulo: v('ouTit').trim(), texto: v('ouTxt').trim(),
      } } }), 'Cliente Ouro salvo.');
    };
  };
})();
