/* Portal do Dono do NEXUM PAY · horário de atendimento e Indique e ganhe (27/12/2026)
   Em Integrações e configurações:
   - Horário de atendimento da equipe (o chat do app mostra e, fora do horário, avisa quando a equipe volta) e o tempo médio
     de cada atendimento (estimativa de espera na fila).
   - Indique e ganhe: liga/desliga, % de desconto por indicado que virou cliente e o texto que o cliente vê.
     Embaixo, quem tem desconto de indicação: acumulado, já aplicado e a aplicar, com "Registrar desconto aplicado".
     O servidor não muda fatura sozinho: a equipe aplica o desconto na fatura e registra aqui.
   Precisa do servidor com /saude extrasApp EX-27-dez. Para voltar: tirar a linha <script src="extras-27dez.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof pgConfig !== 'function' || typeof api !== 'function') return;
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const st = document.createElement('style');
  st.textContent = `.ex-hor{display:grid;grid-template-columns:130px 110px 110px;gap:8px;align-items:center;margin-top:6px}.ex-hor label{display:flex;gap:8px;align-items:center;font-size:13.5px}
.ex-tab{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px}.ex-tab th{text-align:left;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;opacity:.7;padding:8px 6px;border-bottom:1px solid var(--borda,#1E3570)}.ex-tab td{padding:9px 6px;border-bottom:1px solid var(--borda,#1E3570)}
@media(max-width:560px){.ex-hor{grid-template-columns:1fr 1fr 1fr}}`;
  document.head.appendChild(st);
  const _cfg = pgConfig;
  pgConfig = async function () {
    await _cfg.apply(this, arguments);
    let at, ind;
    try { [at, ind] = await Promise.all([api('atendimentoConfig'), api('indicacaoConfig')]); } catch (e) { return; }
    const a = at.config, o = ind.config;
    const card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '16px';
    card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="font-size:16px">Horário de atendimento do chat</h3><button class="bt peq" id="exSalH">Salvar</button></div>
      <p class="s">O chat do app mostra este horário. Fora dele, quando a assistente passa a conversa para a equipe, o cliente lê quando a equipe volta. Hoje: ${esc(at.texto)}.</p>
      ${DIAS.map((n, i) => { const h = a.dias[i]; return `<div class="ex-hor"><label><input type="checkbox" data-hd="${i}" ${h ? 'checked' : ''}> ${n}</label><input class="inp" type="time" data-hi="${i}" value="${h ? h[0] : '08:00'}"><input class="inp" type="time" data-hf="${i}" value="${h ? h[1] : '18:00'}"></div>`; }).join('')}
      <div class="campos" style="margin-top:12px"><div><label class="l">Tempo médio de cada atendimento (minutos)</label><input class="inp" type="number" min="1" max="60" id="exMin" value="${a.minutos}"></div></div>
      <p class="s">Com 5 minutos, quem é o 2º da fila lê "cerca de 10 minutos".</p>`;
    const card2 = document.createElement('div'); card2.className = 'card'; card2.style.marginTop = '16px';
    card2.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="font-size:16px">Indique e ganhe (app do cliente)</h3><button class="bt peq" id="exSalI">Salvar</button></div>
      <p class="s">O cliente vê no app o link de indicação (o mesmo código do NEXUM RH), os indicados e o desconto acumulado: a porcentagem abaixo de uma mensalidade para cada indicado que pagou a primeira mensalidade. Atenção: o CRM tem a regra antiga do prêmio "1 mês grátis" (Vendas > Indicações > Prêmio), que o NEXUM RH mostra. As duas regras existem; ajuste o texto das duas para ficarem iguais.</p>
      <div class="campos"><div><label class="l">Programa no app</label><select class="inp" id="exLig"><option value="1" ${o.ligado ? 'selected' : ''}>Ligado</option><option value="0" ${o.ligado ? '' : 'selected'}>Desligado</option></select></div>
        <div><label class="l">Desconto por indicado que virou cliente (%)</label><input class="inp" type="number" min="1" max="100" id="exPct" value="${o.pct}"></div>
        <div class="t"><label class="l">Texto que o cliente vê</label><input class="inp" id="exTxt" maxlength="300" value="${esc(o.texto)}"></div></div>
      <h4 style="font-size:14.5px;margin:16px 0 4px">Desconto de indicação a aplicar</h4><div id="exLista"><p class="s">Carregando…</p></div>`;
    const pg = $('#pg'); pg.appendChild(card); pg.appendChild(card2);
    $('#exSalH').onclick = (ev) => acao(ev.currentTarget, async () => {
      const dias = {}; for (let i = 0; i <= 6; i++) if ($(`[data-hd="${i}"]`).checked) dias[i] = [$(`[data-hi="${i}"]`).value, $(`[data-hf="${i}"]`).value];
      return api('atendimentoConfig', { salvar: { dias, minutos: Number($('#exMin').value) } });
    }, (r) => 'Horário salvo: ' + r.texto);
    $('#exSalI').onclick = (ev) => acao(ev.currentTarget, () => api('indicacaoConfig', { salvar: { ligado: $('#exLig').value === '1', pct: Number($('#exPct').value), texto: $('#exTxt').value.trim() } }), 'Indique e ganhe salvo.');
    async function lista() {
      const el = $('#exLista'); if (!el) return;
      try {
        const r = await api('indicacoesDono');
        el.innerHTML = r.itens.length ? `<table class="ex-tab"><thead><tr><th>Empresa</th><th>Indicados</th><th>Viraram clientes</th><th>Acumulado</th><th>Aplicado</th><th>A aplicar</th><th></th></tr></thead><tbody>${r.itens.map((x) => `<tr><td><b>${esc(x.nome)}</b><div class="s">${esc(x.sistema)} · ${esc(x.matricula)}</div></td><td>${x.indicados}</td><td>${x.convertidos}</td><td>${brl(x.acumulado)} <span class="s">(${x.pctTotal}%)</span></td><td>${brl(x.usado)}</td><td><b>${brl(x.saldo)}</b></td><td>${x.saldo > 0 ? `<button class="bt sec peq" data-exm="${esc(x.matricula)}" data-exs="${x.saldo}">Registrar desconto aplicado</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="s">Nenhuma empresa com indicações ainda.</p>';
        $$('[data-exm]', el).forEach((b) => (b.onclick = async () => {
          const v = prompt(`Valor do desconto que você aplicou na fatura (até ${brl(b.dataset.exs)}):`, String(b.dataset.exs).replace('.', ','));
          if (v === null) return; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); if (!(n > 0)) { toast('Valor inválido.'); return; }
          const ref = prompt('Em qual fatura? (ex.: mensalidade de janeiro)', '') || '';
          await acao(b, () => api('indicacaoUsada', { matricula: b.dataset.exm, valor: n, ref }), 'Desconto registrado.'); lista();
        }));
      } catch (e) { el.innerHTML = `<p class="s">${esc(e.message)}</p>`; }
    }
    lista();
  };
})();
