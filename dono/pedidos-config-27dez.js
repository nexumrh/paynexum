/* Portal do Dono do NEXUM PAY · Pedidos dos clientes (27/12/2026)
   Em Integrações e configurações: liga/desliga os pedidos pelo app, o prazo de resposta de cada tipo de pedido,
   o desconto do pagamento adiantado (3, 6 e 12 meses), as parcelas do acordo e o desconto máximo do acordo.
   A fila dos pedidos fica no Portal da Equipe e no Painel do Dono do NEXUM RH (menu Pedidos dos clientes).
   Padrão: adiantado 3 meses 3%, 6 meses 6%, 12 meses 10%; acordo até 6 parcelas, equipe até 20% e você até 50% de desconto.
   Para voltar: tirar a linha <script src="pedidos-config-27dez.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof pgConfig !== 'function' || typeof api !== 'function') return;
  const IC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6M9 2.5h6v3H9z"/><path d="M7 4H5.5A1.5 1.5 0 0 0 4 5.5v15A1.5 1.5 0 0 0 5.5 22h13a1.5 1.5 0 0 0 1.5-1.5v-15A1.5 1.5 0 0 0 18.5 4H17"/><path d="M8 11h8M8 15h8M8 19h5"/></svg>';
  const st = document.createElement('style');
  st.textContent = '.pq-tit{display:flex;align-items:center;gap:10px}.pq-tit span{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:#DBEAFE;color:#1D4ED8}';
  document.head.appendChild(st);
  const _cfg = pgConfig;
  pgConfig = async function () {
    await _cfg.apply(this, arguments);
    let r; try { r = await api('pedidosConfig'); } catch (e) { return; } // servidor antigo: não mostra
    const c = r.config, t = r.tipos || {}, d = c.adiantado.descontos;
    const card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '16px';
    card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div class="pq-tit"><span>${IC}</span><h3 style="font-size:16px">Pedidos dos clientes</h3></div><button class="bt peq" id="pqSal">Salvar</button></div>
      <p class="s">O cliente pede pelo app (acordo, mudança de plano, dados de cobrança, comprovante, troca do vencimento e pagamento adiantado). A equipe responde no Portal da Equipe, em Pedidos dos clientes. Nada muda sem a aprovação de alguém da equipe ou sua.</p>
      <div class="campos">
        <div><label class="l">Pedidos pelo app</label><select class="inp" id="pqLig"><option value="1" ${c.ligado ? 'selected' : ''}>Ligados</option><option value="0" ${c.ligado ? '' : 'selected'}>Desligados</option></select></div>
        <div><label class="l">Pagamento adiantado</label><select class="inp" id="pqAdL"><option value="1" ${c.adiantado.ligado ? 'selected' : ''}>Ligado</option><option value="0" ${c.adiantado.ligado ? '' : 'selected'}>Desligado</option></select></div>
        <div><label class="l">Desconto de 3 meses (%)</label><input class="inp" type="number" min="0" max="30" step="0.5" id="pqD3" value="${d['3'] ?? 3}"></div>
        <div><label class="l">Desconto de 6 meses (%)</label><input class="inp" type="number" min="0" max="30" step="0.5" id="pqD6" value="${d['6'] ?? 6}"></div>
        <div><label class="l">Desconto de 12 meses (%)</label><input class="inp" type="number" min="0" max="30" step="0.5" id="pqD12" value="${d['12'] ?? 10}"></div>
        <div><label class="l">Cobrança do adiantado vence em (dias)</label><input class="inp" type="number" min="1" max="15" id="pqVd" value="${c.adiantado.venceDias}"></div>
        <div><label class="l">Acordo: até quantas parcelas</label><input class="inp" type="number" min="1" max="12" id="pqMp" value="${c.acordo.maxParcelas}"></div>
        <div><label class="l">Proposta de acordo vale (dias)</label><input class="inp" type="number" min="1" max="15" id="pqVa" value="${c.acordo.validadeDias}"></div>
        <div><label class="l">Desconto máximo da equipe no acordo (%)</label><input class="inp" type="number" min="0" max="50" id="pqLe" value="${c.acordo.limiteEquipe}"></div>
        <div><label class="l">Seu desconto máximo no acordo (%)</label><input class="inp" type="number" min="0" max="90" id="pqLd" value="${c.acordo.limiteDono}"></div>
      </div>
      <h4 style="font-size:14.5px;margin:16px 0 6px">Prazo para a equipe responder (horas)</h4>
      <div class="campos">${Object.entries(t).map(([k, n]) => `<div><label class="l">${n}</label><input class="inp" type="number" min="1" max="240" data-pqp="${k}" value="${c.prazoHoras[k]}"></div>`).join('')}</div>`;
    const pg = document.getElementById('pg'); if (!pg) return; pg.appendChild(card);
    const n = (id) => Number(document.getElementById(id).value);
    document.getElementById('pqSal').onclick = (e) => acao(e.currentTarget, () => api('pedidosConfig', { salvar: {
      ligado: document.getElementById('pqLig').value === '1',
      adiantado: { ligado: document.getElementById('pqAdL').value === '1', descontos: { 3: n('pqD3'), 6: n('pqD6'), 12: n('pqD12') }, venceDias: n('pqVd') },
      acordo: { maxParcelas: n('pqMp'), validadeDias: n('pqVa'), limiteEquipe: n('pqLe'), limiteDono: n('pqLd') },
      prazoHoras: Object.fromEntries([...card.querySelectorAll('[data-pqp]')].map((x) => [x.dataset.pqp, Number(x.value)])),
    } }), 'Configuração dos pedidos salva.');
  };
})();
