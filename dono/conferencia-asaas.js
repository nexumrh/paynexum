/* Portal do Dono do NEXUM PAY · Conferência com o Asaas (22/12/2026)
   Menu COBRANÇA > Conferência com o Asaas. Mostra a última conferência (a rotina diária roda sozinha e avisa em Notificações
   quando acha diferença) e o botão Conferir agora. Só mostra: nada é corrigido sem você decidir.
   Para voltar: tirar a linha <script src="conferencia-asaas.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof api !== 'function') return;
  const TIPO = {
    PAGO_SEM_BAIXA: ['Pago no Asaas, aberta aqui', 'warn', 'A conferência das faturas abertas dá a baixa sozinha na próxima rodada. Se continuar aqui, abra a fatura e confira.'],
    BAIXA_SEM_PAGAMENTO: ['Baixada aqui, sem pagamento no Asaas', 'bad', 'Confira se foi estorno, cobrança removida ou baixa feita por engano. Se não houve pagamento, reabra a fatura.'],
    VALOR_DIFERENTE: ['Valor diferente', 'warn', 'O valor da baixa não bate com o que o Asaas recebeu (juros, multa ou desconto).'],
    SEM_FATURA: ['Recebido sem fatura no Nexum Pay', 'azul', 'Pagamento no Asaas que não pertence a nenhuma fatura do Nexum Pay. Pode ser cobrança feita direto no Asaas.'],
  };
  const st = document.createElement('style');
  st.textContent = `.cf-res{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:14px}.cf-res .card{margin:0}.cf-res b{display:block;font-size:22px;margin-top:4px}
.cf-it{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:start;padding:12px 0;border-bottom:1px solid var(--borda,#1E3570)}.cf-it:last-child{border-bottom:0}
.cf-tag{display:inline-block;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:700}.cf-tag.bad{background:#FEE2E2;color:#991B1B}.cf-tag.warn{background:#FEF3C7;color:#92400E}.cf-tag.azul{background:#DBEAFE;color:#1E40AF}
.cf-it small{display:block;opacity:.75;margin-top:3px}.cf-ok{display:flex;gap:10px;align-items:center;padding:18px 4px}
@media (max-width:760px){.cf-res{grid-template-columns:1fr 1fr}.cf-it{grid-template-columns:1fr}}`;
  document.head.appendChild(st);
  const ICO_OK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#16A34A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>';
  const quando = (t) => (t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'ainda não rodou');

  function desenhar(r) {
    const pg = document.getElementById('pg'); if (!pg) return;
    const its = r.itens || [];
    const lista = !r.ligado ? '<div class="msg">O Asaas ainda não está configurado no servidor (segredo ASAAS_API_KEY).</div>'
      : !its.length ? `<div class="cf-ok">${ICO_OK}<div><b>Tudo batendo.</b><br><small>Nenhuma diferença entre o Asaas e as baixas do Nexum Pay${r.de ? ` de ${dataBr(r.de)} a ${dataBr(r.ate)}` : ''}.</small></div></div>`
      : its.map((i) => { const t = TIPO[i.tipo] || [i.tipo, 'azul', '']; return `<div class="cf-it"><span class="cf-tag ${t[1]}">${esc(t[0])}</span><div>${esc(i.texto)}<small>${esc(t[2])}</small></div>${i.matricula ? `<button class="bt sec" data-cfm="${esc(i.matricula)}">Ver cliente</button>` : '<span></span>'}</div>`; }).join('');
    pg.innerHTML = `<div class="topo"><div><h1>Conferência com o Asaas</h1><p>Compara o que o Asaas recebeu com as baixas do Nexum Pay. Roda sozinha todo dia e avisa em Notificações quando acha diferença.</p></div>
      <div style="display:flex;gap:8px;align-items:center"><select id="cf-dias" class="in" style="width:auto"><option value="7">Últimos 7 dias</option><option value="15">Últimos 15 dias</option><option value="30">Últimos 30 dias</option></select><button class="bt" id="cf-agora">Conferir agora</button></div></div>
      <div class="cf-res"><div class="card">Última conferência<b style="font-size:16px">${esc(quando(r.em))}</b></div><div class="card">Recebidos no Asaas<b>${Number(r.recebidos || 0)}</b></div><div class="card">Total recebido<b>${brl(r.totalRecebido || 0)}</b></div><div class="card">Diferenças<b style="color:${its.length ? '#DC2626' : '#16A34A'}">${its.length}</b></div></div>
      <div class="card">${lista}</div>`;
    const bt = document.getElementById('cf-agora');
    bt.onclick = async () => { bt.disabled = true; bt.textContent = 'Conferindo…'; try { desenhar(await api('conferenciaAsaas', { agora: true, dias: Number(document.getElementById('cf-dias').value) })); toast('Conferência feita.'); } catch (e) { toast(e.message); bt.disabled = false; bt.textContent = 'Conferir agora'; } };
    pg.querySelectorAll('[data-cfm]').forEach((b) => (b.onclick = () => { S.pg = 'clientes'; location.hash = 'clientes'; S.busca = b.dataset.cfm; render(); }));
  }
  window.pgConferencia = async function () { desenhar(await api('conferenciaAsaas', {})); };
})();
