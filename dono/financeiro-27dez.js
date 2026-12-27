/* ============================================================ NEXUM PAY · Portal do Dono · Financeiro (27/12/2026)
   Grupo FINANCEIRO no menu: Previsão e meta, Cancelamentos, Cartão recusado, Simular reajuste e Falhas de pagamento.
   Só leitura: usa os clientes, as faturas e as configurações que o Nexum Pay já guarda. Nada aqui cria cobrança,
   muda valor ou fala com o Asaas. A meta do mês fica salva em Configurações (cobranca.metaRecebimento).
   Falhas de pagamento: o que já está nas faturas (boleto que não gerou, cartão recusado) aparece sempre; as falhas do app
   (PIX, cartão e boleto) e o aviso quando atinge muita gente aparecem com o servidor novo (rota falhas, /saude falhas FP-27-dez).
   Para voltar como era: tirar a linha <script src="financeiro-27dez.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof MENU === 'undefined' || typeof render !== 'function' || typeof api !== 'function') return;

  /* ---------- menu e ícones ---------- */
  Object.assign(IC, {
    fprev: I('<path d="M3 3v18h18"/><path d="M7 14l3-3 3 2 5-6"/><path d="M15 7h3v3"/><circle cx="18" cy="17" r="2.5"/>'),
    fcanc: I('<circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>'),
    fcart: I('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/><path d="M16 14.5l3 3M19 14.5l-3 3"/>'),
    freaj: I('<path d="M4 20h16"/><path d="M6 16V11M11 16V7M16 16v-3"/><path d="M14 6l3-3 3 3M17 3v8"/>'),
    ffal: I('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>'),
  });
  const PAGS = [['fin_previsao', 'Previsão e meta', 'fprev'], ['fin_cancelados', 'Cancelamentos', 'fcanc'], ['fin_cartao', 'Cartão recusado', 'fcart'], ['fin_reajuste', 'Simular reajuste', 'freaj'], ['fin_falhas', 'Falhas de pagamento', 'ffal']];
  if (!MENU.some((g) => g[0] === 'FINANCEIRO')) {
    const i = MENU.findIndex((g) => g[0] === 'PAINEL');
    MENU.splice(i + 1, 0, ['FINANCEIRO', PAGS.map(([k, n]) => [k, n])]);
  }
  for (const [k, , ic] of PAGS) ICP[k] = ic;
  const _g = pgGeral;
  pgGeral = function () {
    const fn = { fin_previsao: pgPrevisao, fin_cancelados: pgCancelados, fin_cartao: pgCartao, fin_reajuste: pgReajuste, fin_falhas: pgFalhas }[S.pg];
    return fn ? fn() : _g.apply(this, arguments);
  };

  /* ---------- estilo ---------- */
  const st = document.createElement('style');
  st.textContent = `
.fn-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.fn-k .card{margin:0}
.fn-k small{color:var(--mut);font-weight:600;font-size:12px;display:block}.fn-k b{display:block;font:700 23px Poppins,Inter,sans-serif;margin:2px 0}.fn-k span{font-size:12.5px;color:var(--mut)}
.fn-k .card.azul{background:linear-gradient(135deg,#1663F0,#0B2F86);color:#fff;border:0}.fn-k .card.azul small,.fn-k .card.azul span{color:#CFE0FF}
.fn-h{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}.fn-h h3{font-size:16px}
.fn-b{height:12px;background:var(--linha2,#EEF2F9);border-radius:99px;overflow:hidden;position:relative}.fn-b i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#22C55E,#16A34A)}
.fn-b.alto i{background:linear-gradient(90deg,#1663F0,#2E8BFF)}.fn-b.mal i{background:linear-gradient(90deg,#F59E0B,#D97706)}
.fn-meta{display:grid;grid-template-columns:150px 1fr 220px;gap:14px;align-items:center;padding:12px 0;border-bottom:1px solid var(--linha2,#EEF2F9)}.fn-meta:last-child{border:0}
.fn-meta .nm{display:flex;align-items:center;gap:8px;font-weight:700}.fn-meta .nm i{width:10px;height:10px;border-radius:50%;background:var(--c)}
.fn-meta .vl{text-align:right;font-size:13px}.fn-meta .vl b{font-size:15px}.fn-meta .vl small{display:block;color:var(--mut)}
.fn-tag{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:700;white-space:nowrap}
.fn-tag.ok{background:#DCFCE7;color:#166534}.fn-tag.bad{background:#FEE2E2;color:#991B1B}.fn-tag.warn{background:#FEF3C7;color:#92400E}.fn-tag.azul{background:#DBEAFE;color:#1E40AF}.fn-tag.mut{background:#F1F5F9;color:#475569}
.fn-op{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.fn-op .inp{width:auto}
.fn-seg{display:inline-flex;border:1px solid var(--linha);border-radius:11px;overflow:hidden;background:var(--card)}.fn-seg button{border:0;background:none;padding:8px 13px;font-weight:600;color:var(--mut)}.fn-seg button.on{background:var(--azul);color:#fff}
.fn-vazio{display:flex;gap:12px;align-items:center;padding:18px 4px;color:var(--mut)}.fn-vazio svg{flex:none}
.fn-nota{font-size:12.5px;color:var(--mut);margin:10px 0 0}
.fn-rj{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}.fn-rj label{display:block;font-size:12px;font-weight:700;color:var(--mut);margin-bottom:5px}
.fn-rj .inp{width:100%}.fn-ck{display:flex;gap:8px;align-items:center;font-size:13.5px;margin-top:10px}
.fn-alerta{display:flex;gap:12px;align-items:flex-start;border-radius:14px;padding:14px 16px;margin-bottom:14px;background:#FEF2F2;border:1px solid #FECACA;color:#7F1D1D}
.fn-alerta.ok{background:#F0FDF4;border-color:#BBF7D0;color:#14532D}.fn-alerta b{display:block}
.fn-mot{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--linha2,#EEF2F9)}.fn-mot:last-child{border:0}
td .s,td small{color:var(--mut)}
#pg .tw .org-tag,.fn-nw{white-space:nowrap}.fn-motivo{min-width:200px;max-width:320px}
html.dk .fn-tag.ok{background:#14532D;color:#BBF7D0}html.dk .fn-tag.bad{background:#7F1D1D;color:#FECACA}html.dk .fn-tag.warn{background:#78350F;color:#FDE68A}html.dk .fn-tag.azul{background:#1E3A8A;color:#BFDBFE}html.dk .fn-tag.mut{background:#1E293B;color:#CBD5E1}
html.dk .fn-alerta{background:#3B0D0D;border-color:#7F1D1D;color:#FECACA}html.dk .fn-alerta.ok{background:#052E16;border-color:#14532D;color:#BBF7D0}
@media(max-width:1000px){.fn-k,.fn-rj{grid-template-columns:1fr 1fr}.fn-meta{grid-template-columns:1fr}.fn-meta .vl{text-align:left}}
@media(max-width:560px){.fn-k,.fn-rj{grid-template-columns:1fr}}`;
  document.head.appendChild(st);

  /* ---------- dados e contas ---------- */
  const OK_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#16A34A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>';
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const addDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const difDias = (a, b) => Math.round((new Date(a + 'T12:00:00Z') - new Date(b + 'T12:00:00Z')) / 864e5);
  const addMeses = (comp, n) => { const [a, m] = comp.split('-').map(Number), d = new Date(Date.UTC(a, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const vencimentoDe = (comp, dia) => { const [a, m] = comp.split('-').map(Number), ult = new Date(Date.UTC(a, m, 0)).getUTCDate(); return `${comp}-${String(Math.min(Math.max(1, dia || 10), ult)).padStart(2, '0')}`; };
  const pct = (v, t) => (t > 0 ? Math.round((v / t) * 100) : 0);
  const nomeOrg = (o) => (ORG[o] || ORG.AVULSO)[0];
  const corOrg = (o) => (ORG[o] || ORG.AVULSO)[1];
  const ORGS = Object.keys(ORG);
  const formaDe = (t) => { t = String(t || '').toLowerCase(); return /pix/.test(t) ? 'PIX' : /cart/.test(t) ? 'Cartão' : /bolet/.test(t) ? 'Boleto' : t ? 'Outros' : ''; };
  const num = (v) => String(v ?? 0).replace('.', ',');
  const tag = (txt, k) => `<span class="fn-tag ${k}">${esc(txt)}</span>`;
  const vazio = (t) => `<div class="fn-vazio">${OK_SVG}<div>${t}</div></div>`;
  const ligarFicha = () => $$('[data-fnf]').forEach((b) => (b.onclick = () => (typeof ficha === 'function' ? ficha(b.dataset.fnf) : null)));
  const cliCel = (c) => `<b>${esc(c.nome || c.clienteNome || c.matricula)}</b><div class="s">${esc(c.matricula || '')}</div>`;

  let cache = null;
  async function dados(forcar) {
    if (!forcar && cache && Date.now() - cache.em < 60e3) return cache;
    const [cl, fa, cf] = await Promise.all([api('clientes'), api('faturas'), api('config').catch(() => ({ config: {} }))]);
    cache = { em: Date.now(), clientes: cl.itens || [], faturas: fa.itens || [], config: cf.config || {} };
    cache.porMat = new Map(cache.clientes.map((c) => [c.matricula, c]));
    return cache;
  }
  const cobravel = (c, cfg) => c.cobrar !== false && c.ativoOrigem !== false && +c.valorMensal > 0 && !['EXCLUIDO', 'CANCELADO'].includes(c.situacaoAcesso) && (c.origem === 'AVULSO' || !c.origem || cfg.origens?.[c.origem]?.cobrar);
  /** Forma provável do próximo pagamento: débito automático, senão a forma do último pagamento. */
  function formaProvavel(c, fsCli) {
    if (c?.debitoAuto?.modo === 'CARTAO') return 'Cartão';
    if (c?.debitoAuto?.modo === 'PIX' || c?.pixAuto?.status === 'ACTIVE') return 'PIX';
    const ult = (fsCli || []).filter((f) => f.situacao === 'PAGA').sort((a, b) => String(b.pagoData || '').localeCompare(String(a.pagoData || '')))[0];
    return formaDe(ult?.forma) || 'A definir';
  }
  const topo = (titulo, sub, direita = '') => `<div class="topo"><div><h1>${titulo}</h1><p>${sub}</p></div><div class="fn-op">${direita}</div></div>`;

  /* ================================================================ 8 + 23 · Previsão de recebimentos e meta do mês */
  function previsao(d) {
    const hj = hoje(), fim = addDias(hj, 90), cfg = d.config, porMatF = new Map();
    for (const f of d.faturas) if (f.situacao !== 'CANCELADA') porMatF.set(f.matricula, [...(porMatF.get(f.matricula) || []), f]);
    const ids = new Set(d.faturas.filter((f) => f.situacao !== 'CANCELADA').map((f) => f.id));
    const linhas = [], atrasadas = [];
    for (const f of d.faturas) {
      if (f.situacao !== 'ABERTA') continue;
      const c = d.porMat.get(f.matricula);
      if (c && ['EXCLUIDO', 'CANCELADO'].includes(c.situacaoAcesso) && f.tipo !== 'MULTA') continue;
      const base = { matricula: f.matricula, nome: c?.nome || f.clienteNome, origem: f.origem || c?.origem || 'AVULSO', valor: r2(f.valor), vencimento: f.vencimento, forma: f.cartaoAuto || f.pixAuto?.agendado ? (f.pixAuto?.agendado ? 'PIX' : 'Cartão') : formaProvavel(c, porMatF.get(f.matricula)), fonte: 'Fatura gerada', descricao: f.descricao || '' };
      if (f.vencimento < hj) atrasadas.push({ ...base, dias: difDias(hj, f.vencimento) });
      else if (f.vencimento <= fim) linhas.push(base);
    }
    // mensalidades que ainda não viraram fatura (o Nexum Pay gera alguns dias antes do vencimento)
    for (const c of d.clientes) {
      if (!cobravel(c, cfg)) continue;
      for (let i = 0; i <= 4; i++) {
        const comp = addMeses(hj.slice(0, 7), i), venc = vencimentoDe(comp, c.diaVencimento || cfg.cobranca?.diaPadrao || 10);
        if (venc < hj || venc > fim || ids.has(`${c.matricula}_${comp}`)) continue;
        if (c.fidelidade?.fim && c.fidelidade.fim < venc && c.fidelidade?.cheio) { /* fim da fidelidade: segue o valor do contrato */ }
        linhas.push({ matricula: c.matricula, nome: c.nome, origem: c.origem || 'AVULSO', valor: r2(c.valorMensal), vencimento: venc, forma: formaProvavel(c, porMatF.get(c.matricula)), fonte: 'Estimada', descricao: `Mensalidade ${comp.slice(5)}/${comp.slice(0, 4)}` });
      }
    }
    linhas.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const faixa = (l) => { const n = difDias(l.vencimento, hj); return n <= 30 ? 0 : n <= 60 ? 1 : 2; };
    const soma = (arr) => r2(arr.reduce((s, x) => s + x.valor, 0));
    const ate = [30, 60, 90].map((n, i) => soma(linhas.filter((l) => faixa(l) <= i)));
    const grupo = (chave) => { const m = new Map(); for (const l of linhas) { const k = l[chave], g = m.get(k) || [0, 0, 0, 0]; g[faixa(l)] += l.valor; g[3]++; m.set(k, g); } return [...m.entries()].map(([k, g]) => ({ k, d30: r2(g[0]), d60: r2(g[0] + g[1]), d90: r2(g[0] + g[1] + g[2]), qtd: g[3] })).sort((a, b) => b.d90 - a.d90); };
    return { hj, fim, linhas, atrasadas, ate, estimadas: linhas.filter((l) => l.fonte === 'Estimada').length, porOrg: grupo('origem'), porForma: grupo('forma'), atrasado: soma(atrasadas) };
  }
  function metaDoMes(d, mes) {
    const cfg = d.config, mr = cfg.cobranca?.metaRecebimento || {}, metas = { ...(mr.padrao || {}), ...((mr.meses || {})[mes] || {}) };
    const validas = d.faturas.filter((f) => f.situacao !== 'CANCELADA');
    const linhas = ORGS.map((o) => {
      const rec = r2(validas.filter((f) => (f.origem || 'AVULSO') === o && f.situacao === 'PAGA' && String(f.pagoData || '').slice(0, 7) === mes).reduce((s, f) => s + (f.valorPago || f.valor), 0));
      const esp = r2(validas.filter((f) => (f.origem || 'AVULSO') === o && String(f.vencimento).slice(0, 7) === mes && f.tipo !== 'MULTA').reduce((s, f) => s + f.valor, 0));
      const definida = +metas[o] > 0, meta = definida ? r2(metas[o]) : esp;
      return { o, rec, esp, meta, definida, falta: r2(Math.max(0, meta - rec)) };
    }).filter((x) => x.meta > 0 || x.rec > 0);
    const tot = linhas.reduce((s, x) => ({ rec: s.rec + x.rec, meta: s.meta + x.meta, falta: s.falta + x.falta }), { rec: 0, meta: 0, falta: 0 });
    return { linhas, tot: { rec: r2(tot.rec), meta: r2(tot.meta), falta: r2(tot.falta) }, algumaDefinida: linhas.some((x) => x.definida), mr };
  }
  const barraMeta = (rec, meta) => { const p = pct(rec, meta); return `<div class="fn-b ${p >= 100 ? 'alto' : p < 50 ? 'mal' : ''}"><i style="width:${Math.min(100, p)}%"></i></div>`; };

  async function pgPrevisao(forcar) {
    const d = await dados(forcar === true), p = previsao(d), mes = S.mes, m = metaDoMes(d, mes);
    const tabela = (rows, rotulo, cor) => rows.length ? `<div class="tw"><table><thead><tr><th>${rotulo}</th><th class="n">Próximos 30 dias</th><th class="n">60 dias</th><th class="n">90 dias</th><th class="n">Cobranças</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${cor ? orgTag(r.k) : `<b class="fn-nw">${esc(r.k)}</b>`}</td><td class="n">${brl(r.d30)}</td><td class="n">${brl(r.d60)}</td><td class="n"><b>${brl(r.d90)}</b></td><td class="n">${r.qtd}</td></tr>`).join('')}</tbody></table></div>` : '<p class="s">Nada previsto para os próximos 90 dias.</p>';
    $('#pg').innerHTML = topo('Previsão e meta', `Quanto deve entrar nos próximos 90 dias e como está o mês de ${esc(nomeComp(mes))}. Só leitura.`,
      `<input type="month" class="inp" id="fnMes" value="${mes}" style="width:170px"><button class="bt sec" id="fnCsv">Exportar previsão (CSV)</button><button class="bt sec" id="fnAt">Atualizar</button>`) + `
      <div class="fn-k"><div class="card azul"><small>Próximos 30 dias</small><b>${brl(p.ate[0])}</b><span>até ${dataBr(addDias(p.hj, 30))}</span></div>
        <div class="card"><small>Próximos 60 dias</small><b>${brl(p.ate[1])}</b><span>até ${dataBr(addDias(p.hj, 60))}</span></div>
        <div class="card"><small>Próximos 90 dias</small><b>${brl(p.ate[2])}</b><span>${p.linhas.length} cobrança(s), ${p.estimadas} ainda sem fatura</span></div>
        <div class="card"><small>Em atraso, pode entrar</small><b class="bad-t">${brl(p.atrasado)}</b><span>${p.atrasadas.length} fatura(s) vencida(s), fora da previsão</span></div></div>

      <div class="card" style="margin-top:14px"><div class="fn-h"><h3>Meta de recebimento de ${esc(nomeComp(mes))}</h3><button class="bt sec peq" id="fnMeta">Definir metas</button></div>
        <div class="fn-meta" style="border-bottom:2px solid var(--linha)"><div class="nm">Total</div><div>${barraMeta(m.tot.rec, m.tot.meta)}</div><div class="vl"><b>${brl(m.tot.rec)}</b> de ${brl(m.tot.meta)}<small>${m.tot.falta > 0 ? `faltam ${brl(m.tot.falta)} · ${pct(m.tot.rec, m.tot.meta)}%` : m.tot.meta > 0 ? `meta batida · ${pct(m.tot.rec, m.tot.meta)}%` : 'sem meta e sem cobranças no mês'}</small></div></div>
        ${m.linhas.map((x) => `<div class="fn-meta"><div class="nm" style="--c:${corOrg(x.o)}"><i></i>${esc(nomeOrg(x.o))}</div><div>${barraMeta(x.rec, x.meta)}</div><div class="vl"><b>${brl(x.rec)}</b> de ${brl(x.meta)}<small>${x.falta > 0 ? `faltam ${brl(x.falta)}` : 'meta batida'}${x.definida ? '' : ' · meta = esperado do mês'}</small></div></div>`).join('')}
        <p class="fn-nota">${m.algumaDefinida ? 'Recebido = faturas pagas com data de pagamento neste mês.' : 'Você ainda não definiu metas: a barra usa o esperado do mês (mensalidades com vencimento no mês). Toque em Definir metas para pôr os seus valores.'}</p></div>

      <div class="grade g2" style="margin-top:14px"><div class="card"><div class="fn-h"><h3>Por sistema</h3></div>${tabela(p.porOrg, 'Sistema', true)}</div>
        <div class="card"><div class="fn-h"><h3>Por forma de pagamento</h3></div>${tabela(p.porForma, 'Forma')}<p class="fn-nota">Forma provável: o débito automático do cliente ou a forma do último pagamento dele. "A definir" é quem ainda não pagou nenhuma vez.</p></div></div>

      <div class="card" style="margin-top:14px"><div class="fn-h"><h3>Próximos 30 dias, cobrança por cobrança</h3><span class="s">${p.linhas.filter((l) => difDias(l.vencimento, p.hj) <= 30).length} cobrança(s)</span></div>
        ${(() => { const l30 = p.linhas.filter((l) => difDias(l.vencimento, p.hj) <= 30); return l30.length ? `<div class="tw"><table><thead><tr><th>Vence</th><th>Cliente</th><th>Sistema</th><th>Forma provável</th><th>Origem do valor</th><th class="n">Valor</th></tr></thead><tbody>${l30.slice(0, 200).map((l) => `<tr><td>${dataBr(l.vencimento)}</td><td>${cliCel(l)}</td><td>${orgTag(l.origem)}</td><td class="fn-nw">${esc(l.forma)}</td><td>${l.fonte === 'Estimada' ? tag('Estimada', 'mut') : tag('Fatura gerada', 'azul')}</td><td class="n"><b>${brl(l.valor)}</b></td></tr>`).join('')}</tbody></table></div>${l30.length > 200 ? '<p class="fn-nota">Mostrando 200. O CSV traz todas.</p>' : ''}` : '<p class="s">Nada vence nos próximos 30 dias.</p>'; })()}
        <p class="fn-nota">"Estimada" é a mensalidade que ainda não virou fatura, pelo valor do contrato e o dia de vencimento do cliente. Descontos (Cliente Ouro) entram quando a fatura é gerada. Faturas vencidas ficam fora da previsão e aparecem no quadro "Em atraso".</p></div>`;
    $('#fnMes').onchange = (e) => { S.mes = e.target.value; pgPrevisao(); };
    $('#fnAt').onclick = () => pgPrevisao(true);
    $('#fnCsv').onclick = () => baixarCsv(`previsao-90-dias-${p.hj}.csv`, [['Vencimento', 'Cliente', 'Matrícula', 'Sistema', 'Forma provável', 'Origem do valor', 'Valor'], ...p.linhas.map((l) => [dataBr(l.vencimento), l.nome, l.matricula, nomeOrg(l.origem), l.forma, l.fonte, num(l.valor)]), [], ['Em atraso'], ...p.atrasadas.map((l) => [dataBr(l.vencimento), l.nome, l.matricula, nomeOrg(l.origem), l.forma, `${l.dias} dia(s) de atraso`, num(l.valor)])]);
    $('#fnMeta').onclick = () => modalMeta(d, mes, m);
  }
  function modalMeta(d, mes, m) {
    const mr = m.mr || {}, padrao = mr.padrao || {}, doMes = (mr.meses || {})[mes] || {};
    const temMes = Object.keys(doMes).length > 0;
    const f = modal(`<div class="cab"><div><h3>Metas de recebimento</h3><p>Valor que você quer receber por mês em cada sistema. Deixe vazio para usar o esperado do mês.</p></div><button class="x" aria-label="Fechar">${IC.xis || '×'}</button></div>
      <div class="corpo"><div class="fn-seg" style="margin-bottom:14px"><button data-esc="padrao" class="${temMes ? '' : 'on'}">Todos os meses</button><button data-esc="mes" class="${temMes ? 'on' : ''}">Só ${esc(nomeComp(mes))}</button></div>
        <div class="campos">${ORGS.map((o) => `<div><label class="l">${esc(nomeOrg(o))}</label><input class="inp" type="number" min="0" step="0.01" data-meta="${o}" placeholder="esperado do mês" value="${(temMes ? doMes[o] : padrao[o]) || ''}"></div>`).join('')}</div>
        <p class="fn-nota" id="fnMetaInfo">${temMes ? `Este mês tem meta própria. As metas de todos os meses continuam valendo para os outros.` : 'Vale para todos os meses que não tiverem meta própria.'}</p></div>
      <div class="rod">${temMes ? '<button class="bt bad" id="fnMetaTirar">Tirar a meta deste mês</button>' : ''}<button class="bt sec x">Cancelar</button><button class="bt" id="fnMetaSal">Salvar metas</button></div>`);
    let escopo = temMes ? 'mes' : 'padrao';
    $$('[data-esc]', f).forEach((b) => (b.onclick = () => {
      escopo = b.dataset.esc; $$('[data-esc]', f).forEach((x) => x.classList.toggle('on', x === b));
      const fonte = escopo === 'mes' ? doMes : padrao; $$('[data-meta]', f).forEach((i) => (i.value = fonte[i.dataset.meta] || ''));
      $('#fnMetaInfo', f).textContent = escopo === 'mes' ? `Meta só para ${nomeComp(mes)}. Os outros meses usam as metas de todos os meses.` : 'Vale para todos os meses que não tiverem meta própria.';
    }));
    const salvar = async (novoMr) => { await api('config', { salvar: { cobranca: { metaRecebimento: novoMr } } }); cache = null; };
    $('#fnMetaSal', f).onclick = (e) => acao(e.currentTarget, async () => {
      const vals = Object.fromEntries($$('[data-meta]', f).map((i) => [i.dataset.meta, r2(i.value)]).filter(([, v]) => v > 0));
      const novo = { padrao: { ...padrao }, meses: { ...(mr.meses || {}) } };
      if (escopo === 'mes') novo.meses[mes] = vals; else novo.padrao = vals;
      for (const k of Object.keys(novo.meses)) if (!Object.keys(novo.meses[k] || {}).length || k < addMeses(hoje().slice(0, 7), -24)) delete novo.meses[k];
      await salvar(novo); f.remove(); pgPrevisao(true);
    }, 'Metas salvas.');
    const tirar = $('#fnMetaTirar', f);
    if (tirar) tirar.onclick = (e) => acao(e.currentTarget, async () => { const meses = { ...(mr.meses || {}) }; delete meses[mes]; await salvar({ padrao: { ...padrao }, meses }); f.remove(); pgPrevisao(true); }, 'Meta do mês retirada.');
  }

  /* ================================================================ 9 · Cancelamentos e receita perdida */
  const QUEM = { dono: 'Portal do Dono', cliente: 'Cliente (app)', rh: 'Cliente (NEXUM RH)', origem: 'Sistema de origem' };
  async function pgCancelados(forcar) {
    const d = await dados(forcar === true), dias = Number(S.fnCancDias || 90), hj = hoje(), desde = dias ? Date.now() - dias * 864e5 : 0;
    const todos = d.clientes.filter((c) => c.cancelamento?.em && !c.cancelamento.andamento).map((c) => ({ c, em: c.cancelamento.em, mensal: r2(c.cancelamento.previa?.mensal ?? c.valorMensal), motivo: String(c.cancelamento.motivo || '').trim(), multa: r2(c.cancelamento.multa), quem: QUEM[c.cancelamento.quem] || c.cancelamento.quem || '—', plano: c.plano || '' })).sort((a, b) => b.em - a.em);
    const lista = todos.filter((x) => x.em >= desde);
    const perdida = r2(lista.reduce((s, x) => s + x.mensal, 0)), multas = r2(lista.reduce((s, x) => s + x.multa, 0));
    const porOrg = ORGS.map((o) => { const l = lista.filter((x) => (x.c.origem || 'AVULSO') === o); return { o, n: l.length, v: r2(l.reduce((s, x) => s + x.mensal, 0)) }; }).filter((x) => x.n);
    const mot = new Map(); for (const x of lista) { const k = (x.motivo || 'Sem motivo informado').replace(/\s+/g, ' ').slice(0, 80), cur = mot.get(k.toLowerCase()) || { t: k, n: 0, v: 0 }; cur.n++; cur.v += x.mensal; mot.set(k.toLowerCase(), cur); }
    const motivos = [...mot.values()].sort((a, b) => b.n - a.n || b.v - a.v).slice(0, 8);
    const mrr = r2(d.clientes.filter((c) => cobravel(c, d.config)).reduce((s, c) => s + +c.valorMensal, 0));
    const inativos = d.clientes.filter((c) => c.ativoOrigem === false && !c.cancelamento?.em && +c.valorMensal > 0 && c.situacaoAcesso !== 'EXCLUIDO');
    const seg = [[30, '30 dias'], [90, '90 dias'], [365, '12 meses'], [0, 'Tudo']].map(([v, t]) => `<button data-fnd="${v}" class="${v === dias ? 'on' : ''}">${t}</button>`).join('');
    $('#pg').innerHTML = topo('Cancelamentos', 'Quem cancelou, quando, de qual plano, o motivo e quanto deixa de entrar por mês. Só leitura.', `<div class="fn-seg">${seg}</div><button class="bt sec" id="fnCsv">Exportar (CSV)</button>`) + `
      <div class="fn-k"><div class="card azul"><small>Cancelamentos</small><b>${lista.length}</b><span>${dias ? `nos últimos ${dias === 365 ? '12 meses' : dias + ' dias'}` : 'desde o começo'}</span></div>
        <div class="card"><small>Deixa de entrar por mês</small><b class="bad-t">${brl(perdida)}</b><span>${mrr ? `${num((perdida / (mrr + perdida) * 100).toFixed(1))}% da receita mensal` : 'mensalidade de quem cancelou'}</span></div>
        <div class="card"><small>Deixa de entrar por ano</small><b class="bad-t">${brl(perdida * 12)}</b><span>mensalidades × 12</span></div>
        <div class="card"><small>Multas de cancelamento</small><b>${brl(multas)}</b><span>cobradas no cancelamento</span></div></div>
      <div class="grade g21" style="margin-top:14px"><div class="card"><div class="fn-h"><h3>Quem cancelou</h3></div>
        ${lista.length ? `<div class="tw"><table><thead><tr><th>Empresa</th><th>Sistema</th><th>Plano</th><th>Quando</th><th>Pedido por</th><th>Motivo</th><th class="n">Por mês</th></tr></thead><tbody>${lista.map((x) => `<tr><td><button class="bt lnk" data-fnf="${esc(x.c.matricula)}" style="padding:0;text-align:left;display:block">${cliCel(x.c)}</button></td><td>${orgTag(x.c.origem)}</td><td>${esc(x.plano || '—')}</td><td>${dh(x.em)}</td><td>${esc(x.quem)}</td><td class="fn-motivo">${esc(x.motivo || 'Sem motivo informado')}</td><td class="n"><b class="bad-t">${brl(x.mensal)}</b></td></tr>`).join('')}</tbody></table></div>` : vazio('Nenhum cancelamento neste período.')}</div>
        <div class="card"><div class="fn-h"><h3>Motivos</h3></div>${motivos.length ? motivos.map((x) => `<div class="fn-mot"><span>${esc(x.t)}</span><span class="s" style="white-space:nowrap">${x.n} · ${brl(x.v)}/mês</span></div>`).join('') : '<p class="s">Sem cancelamentos no período.</p>'}
          <h3 style="font-size:16px;margin:18px 0 8px">Por sistema</h3>${porOrg.length ? porOrg.map((x) => `<div class="fn-mot"><span>${orgTag(x.o)}</span><span class="s">${x.n} · ${brl(x.v)}/mês</span></div>`).join('') : '<p class="s">—</p>'}</div></div>
      ${inativos.length ? `<div class="card" style="margin-top:14px"><div class="fn-h"><h3>Inativos no sistema de origem</h3><span class="s">${inativos.length} · ${brl(inativos.reduce((s, c) => s + +c.valorMensal, 0))}/mês</span></div><p class="fn-nota" style="margin:0 0 10px">Empresas que o NEXUM RH, a NexumCell ou o DATACON marcaram como canceladas ou inativas, sem cancelamento registrado no Nexum Pay. Não entram nos números acima e não recebem cobrança.</p>
        <div class="tw"><table><thead><tr><th>Empresa</th><th>Sistema</th><th>Situação no sistema</th><th class="n">Mensalidade</th></tr></thead><tbody>${inativos.map((c) => `<tr><td><button class="bt lnk" data-fnf="${esc(c.matricula)}" style="padding:0;text-align:left;display:block">${cliCel(c)}</button></td><td>${orgTag(c.origem)}</td><td>${esc(String(c.situacaoOrigem || 'inativa').toLowerCase())}</td><td class="n">${brl(c.valorMensal)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
    $$('[data-fnd]').forEach((b) => (b.onclick = () => { S.fnCancDias = Number(b.dataset.fnd); pgCancelados(); }));
    $('#fnCsv').onclick = () => baixarCsv(`cancelamentos-${hj}.csv`, [['Empresa', 'Matrícula', 'Sistema', 'Plano', 'Cancelado em', 'Pedido por', 'Motivo', 'Mensalidade perdida', 'Multa'], ...lista.map((x) => [x.c.nome, x.c.matricula, nomeOrg(x.c.origem), x.plano, dh(x.em), x.quem, x.motivo, num(x.mensal), num(x.multa)])]);
    ligarFicha();
  }

  /* ================================================================ 10 · Recuperação de cartão recusado */
  async function pgCartao(forcar) {
    const d = await dados(forcar === true), mes = S.mes, hj = hoje();
    const rec = d.faturas.filter((f) => f.cartaoAuto && (f.cartaoAuto.erro || (+f.cartaoAuto.tentativas || 0) > 1) && String(f.vencimento).slice(0, 7) === mes && f.situacao !== 'CANCELADA').map((f) => {
      const t = +f.cartaoAuto.tentativas || 1, c = d.porMat.get(f.matricula);
      let sit, k;
      if (f.situacao === 'PAGA' && formaDe(f.forma) === 'Cartão') { sit = t > 1 ? `Recuperado na ${t}ª tentativa` : 'Recuperado no cartão'; k = 'ok'; }
      else if (f.situacao === 'PAGA') { sit = `Pago por ${formaDe(f.forma) || 'outro meio'}`; k = 'azul'; }
      else if (t >= 3) { sit = 'Tentativas esgotadas'; k = 'bad'; }
      else { const prox = f.cartaoAuto.ultimaEm ? new Date(f.cartaoAuto.ultimaEm + 2 * 864e5 - 36e5) : null; sit = prox ? `Nova tentativa a partir de ${prox.toLocaleDateString('pt-BR')}` : 'Aguardando nova tentativa'; k = 'warn'; }
      return { f, c, t, sit, k, nome: c?.nome || f.clienteNome, valor: r2(f.situacao === 'PAGA' ? f.valorPago || f.valor : f.valor), motivo: f.cartaoAuto.erro || '' };
    }).sort((a, b) => String(b.f.vencimento).localeCompare(String(a.f.vencimento)));
    const soma = (l) => r2(l.reduce((s, x) => s + x.valor, 0));
    const recup = rec.filter((x) => x.k === 'ok'), outro = rec.filter((x) => x.k === 'azul'), aberto = rec.filter((x) => x.k === 'warn' || x.k === 'bad');
    const comFalha = d.clientes.filter((c) => c.falhaCartao?.em && c.situacaoAcesso !== 'EXCLUIDO').sort((a, b) => b.falhaCartao.em - a.falhaCartao.em);
    $('#pg').innerHTML = topo('Cartão recusado', `Cobranças no cartão (débito automático) que foram recusadas em ${esc(nomeComp(mes))}, o que entrou nas novas tentativas e o valor recuperado.`, `<input type="month" class="inp" id="fnMes" value="${mes}" style="width:170px"><button class="bt sec" id="fnCsv">Exportar (CSV)</button>`) + `
      <div class="fn-k"><div class="card"><small>Recusados no mês</small><b class="bad-t">${rec.length}</b><span>${brl(soma(rec))} em cobranças</span></div>
        <div class="card azul"><small>Recuperado na nova tentativa</small><b>${brl(soma(recup))}</b><span>${recup.length} cobrança(s) · ${pct(recup.length, rec.length)}% das recusadas</span></div>
        <div class="card"><small>Pago por outro meio</small><b>${brl(soma(outro))}</b><span>${outro.length} cliente(s) pagaram com PIX ou boleto</span></div>
        <div class="card"><small>Ainda em aberto</small><b class="warn-t">${brl(soma(aberto))}</b><span>${aberto.filter((x) => x.k === 'bad').length} com as 3 tentativas esgotadas</span></div></div>
      <div class="card" style="margin-top:14px"><div class="fn-h"><h3>Cobranças recusadas</h3><span class="s">O Nexum Pay tenta de novo a cada 2 dias, até 3 vezes</span></div>
        ${rec.length ? `<div class="tw"><table><thead><tr><th>Cliente</th><th>Sistema</th><th>Vencimento</th><th class="n">Tentativas</th><th>Motivo da recusa</th><th>Situação</th><th class="n">Valor</th></tr></thead><tbody>${rec.map((x) => `<tr><td><button class="bt lnk" data-fnf="${esc(x.f.matricula)}" style="padding:0;text-align:left;display:block">${cliCel({ nome: x.nome, matricula: x.f.matricula })}</button></td><td>${orgTag(x.f.origem)}</td><td>${dataBr(x.f.vencimento)}</td><td class="n">${x.t}</td><td style="max-width:260px" class="s">${esc(x.motivo || '—')}</td><td>${tag(x.sit, x.k)}</td><td class="n"><b>${brl(x.valor)}</b></td></tr>`).join('')}</tbody></table></div>` : vazio(`Nenhum cartão recusado em ${esc(nomeComp(mes))}.`)}</div>
      ${comFalha.length ? `<div class="card" style="margin-top:14px"><div class="fn-h"><h3>Clientes com a última cobrança no cartão recusada</h3><span class="s">${comFalha.length}</span></div><div class="tw"><table><thead><tr><th>Cliente</th><th>Sistema</th><th>Cartão</th><th>Quando</th><th>Motivo</th></tr></thead><tbody>${comFalha.map((c) => `<tr><td><button class="bt lnk" data-fnf="${esc(c.matricula)}" style="padding:0;text-align:left;display:block">${cliCel(c)}</button></td><td>${orgTag(c.origem)}</td><td>${c.cartao ? esc(`${c.cartao.bandeira || ''} final ${c.cartao.ultimos4 || ''}`) : '<span class="s">removido</span>'}</td><td>${dh(c.falhaCartao.em)}</td><td class="s">${esc(c.falhaCartao.motivo || '')}</td></tr>`).join('')}</tbody></table></div><p class="fn-nota">Some daqui quando o cliente cadastra um cartão novo.</p></div>` : ''}`;
    $('#fnMes').onchange = (e) => { S.mes = e.target.value; pgCartao(); };
    $('#fnCsv').onclick = () => baixarCsv(`cartao-recusado-${mes}.csv`, [['Cliente', 'Matrícula', 'Sistema', 'Vencimento', 'Tentativas', 'Motivo', 'Situação', 'Valor'], ...rec.map((x) => [x.nome, x.f.matricula, nomeOrg(x.f.origem), dataBr(x.f.vencimento), x.t, x.motivo, x.sit, num(x.valor)])]);
    ligarFicha();
  }

  /* ================================================================ 25 · Simular o reajuste (não aplica nada) */
  async function pgReajuste(forcar) {
    const d = await dados(forcar === true), hj = hoje();
    const P = S.fnReaj || (S.fnReaj = { geral: '', porOrg: {}, fid: true, soCob: true, arred: false });
    const lerPct = (o) => { const v = P.porOrg[o] !== undefined && P.porOrg[o] !== '' ? P.porOrg[o] : P.geral; return Number(String(v).replace(',', '.')) || 0; };
    const base = d.clientes.filter((c) => +c.valorMensal > 0 && !['EXCLUIDO', 'CANCELADO'].includes(c.situacaoAcesso) && (!P.soCob || cobravel(c, d.config)));
    const linhas = base.map((c) => {
      const o = c.origem || 'AVULSO', p = lerPct(o), emFid = !!(c.fidelidade?.fim && c.fidelidade.fim >= hj);
      const fora = P.fid && emFid, atual = r2(c.valorMensal);
      let novo = fora ? atual : r2(atual * (1 + p / 100)); if (!fora && P.arred && p) novo = Math.ceil(novo) - 0.1 >= atual ? r2(Math.ceil(novo) - 0.1) : novo;
      return { c, o, p, emFid, fora, atual, novo, dif: r2(novo - atual) };
    });
    const res = ORGS.map((o) => { const l = linhas.filter((x) => x.o === o); const afet = l.filter((x) => x.dif > 0); return { o, p: lerPct(o), total: l.length, afet: afet.length, fid: l.filter((x) => x.fora).length, antes: r2(l.reduce((s, x) => s + x.atual, 0)), depois: r2(l.reduce((s, x) => s + x.novo, 0)) }; }).filter((x) => x.total);
    const T = res.reduce((s, x) => ({ total: s.total + x.total, afet: s.afet + x.afet, fid: s.fid + x.fid, antes: s.antes + x.antes, depois: s.depois + x.depois }), { total: 0, afet: 0, fid: 0, antes: 0, depois: 0 });
    const dif = r2(T.depois - T.antes);
    const inPct = (o) => `<div><label>${esc(nomeOrg(o))}</label><input class="inp" inputmode="decimal" data-rj="${o}" placeholder="${P.geral !== '' ? esc(P.geral) + '%' : '%'}" value="${esc(P.porOrg[o] ?? '')}"></div>`;
    $('#pg').innerHTML = topo('Simular reajuste', 'Veja o impacto de um reajuste antes de aplicar: quanto muda a receita de cada sistema e quantos clientes são afetados. É só uma simulação: nenhum valor é alterado.', `<button class="bt sec" id="fnCsv">Exportar (CSV)</button>`) + `
      <div class="card"><div class="fn-rj"><div><label>Reajuste para todos (%)</label><input class="inp" inputmode="decimal" id="fnGeral" placeholder="ex.: 4,5" value="${esc(P.geral)}"></div>${ORGS.filter((o) => base.some((c) => (c.origem || 'AVULSO') === o)).map(inPct).join('')}</div>
        <div style="display:flex;gap:22px;flex-wrap:wrap"><label class="fn-ck"><input type="checkbox" id="fnFid" ${P.fid ? 'checked' : ''}> Não reajustar quem está no Plano Fidelidade (até o fim do prazo)</label>
          <label class="fn-ck"><input type="checkbox" id="fnCob" ${P.soCob ? 'checked' : ''}> Só clientes que estão sendo cobrados</label>
          <label class="fn-ck"><input type="checkbox" id="fnArr" ${P.arred ? 'checked' : ''}> Arredondar para ,90</label></div>
        <p class="fn-nota">Deixe o campo de um sistema vazio para usar o reajuste para todos. Os percentuais ficam só nesta tela.</p></div>
      <div class="fn-k" style="margin-top:14px"><div class="card azul"><small>Receita mensal depois</small><b>${brl(T.depois)}</b><span>hoje ${brl(T.antes)}</span></div>
        <div class="card"><small>A mais por mês</small><b class="${dif > 0 ? 'ok-t' : ''}">${brl(dif)}</b><span>${T.antes ? num((dif / T.antes * 100).toFixed(2)) : 0}% sobre a receita mensal</span></div>
        <div class="card"><small>A mais em 12 meses</small><b class="${dif > 0 ? 'ok-t' : ''}">${brl(dif * 12)}</b><span>se todos continuarem</span></div>
        <div class="card"><small>Clientes afetados</small><b>${T.afet}</b><span>de ${T.total}${T.fid ? ` · ${T.fid} na fidelidade ficam de fora` : ''}</span></div></div>
      <div class="card" style="margin-top:14px"><div class="fn-h"><h3>Impacto por sistema</h3></div><div class="tw"><table><thead><tr><th>Sistema</th><th class="n">Reajuste</th><th class="n">Clientes</th><th class="n">Afetados</th><th class="n">Na fidelidade</th><th class="n">Hoje por mês</th><th class="n">Depois por mês</th><th class="n">Diferença</th></tr></thead><tbody>
        ${res.map((x) => `<tr><td>${orgTag(x.o)}</td><td class="n">${num(x.p)}%</td><td class="n">${x.total}</td><td class="n"><b>${x.afet}</b></td><td class="n">${x.fid}</td><td class="n">${brl(x.antes)}</td><td class="n">${brl(x.depois)}</td><td class="n ${x.depois > x.antes ? 'ok-t' : ''}"><b>${brl(x.depois - x.antes)}</b></td></tr>`).join('')}
        <tr><td><b>Total</b></td><td></td><td class="n">${T.total}</td><td class="n"><b>${T.afet}</b></td><td class="n">${T.fid}</td><td class="n">${brl(T.antes)}</td><td class="n">${brl(T.depois)}</td><td class="n ok-t"><b>${brl(dif)}</b></td></tr></tbody></table></div></div>
      <div class="card" style="margin-top:14px"><div class="fn-h"><h3>Cliente por cliente</h3><span class="s">${linhas.length} cliente(s)</span></div>
        ${linhas.length ? `<div class="tw"><table><thead><tr><th>Cliente</th><th>Sistema</th><th>Plano</th><th class="n">Hoje</th><th class="n">Depois</th><th class="n">Diferença</th><th></th></tr></thead><tbody>${linhas.sort((a, b) => b.dif - a.dif || b.atual - a.atual).slice(0, 300).map((x) => `<tr><td>${cliCel(x.c)}</td><td>${orgTag(x.o)}</td><td>${esc(x.c.plano || '—')}</td><td class="n">${brl(x.atual)}</td><td class="n"><b>${brl(x.novo)}</b></td><td class="n">${x.dif > 0 ? '+' + brl(x.dif) : '—'}</td><td>${x.fora ? tag(`Fidelidade até ${dataBr(x.c.fidelidade.fim)}`, 'mut') : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="s">Nenhum cliente com mensalidade.</p>'}</div>`;
    const reler = () => pgReajuste();
    $('#fnGeral').onchange = (e) => { P.geral = e.target.value.trim(); reler(); };
    $$('[data-rj]').forEach((i) => (i.onchange = () => { P.porOrg[i.dataset.rj] = i.value.trim(); reler(); }));
    $('#fnFid').onchange = (e) => { P.fid = e.target.checked; reler(); };
    $('#fnCob').onchange = (e) => { P.soCob = e.target.checked; reler(); };
    $('#fnArr').onchange = (e) => { P.arred = e.target.checked; reler(); };
    $('#fnCsv').onclick = () => baixarCsv(`simulacao-reajuste-${hj}.csv`, [['Cliente', 'Matrícula', 'Sistema', 'Plano', 'Reajuste %', 'Hoje', 'Depois', 'Diferença', 'Fidelidade até'], ...linhas.map((x) => [x.c.nome, x.c.matricula, nomeOrg(x.o), x.c.plano || '', x.fora ? '0' : num(x.p), num(x.atual), num(x.novo), num(x.dif), x.emFid ? dataBr(x.c.fidelidade.fim) : ''])]);
  }

  /* ================================================================ 26 · Falhas de pagamento */
  const TIPO = { PIX: 'PIX', CARTAO: 'Cartão', BOLETO: 'Boleto', PIX_BOLETO: 'PIX ou boleto', DEBITO: 'Débito automático', OUTRO: 'Outro' };
  const CAT = { RECUSADO: ['Recusado', 'warn'], SISTEMA: ['Erro do sistema', 'bad'], CONFIG: ['Falta liberar no Asaas', 'bad'], DADOS: ['Dado digitado errado', 'mut'], REDE: ['Sem internet no app', 'mut'] };
  async function pgFalhas(forcar) {
    const dias = Number(S.fnFalDias || 7), desde = Date.now() - dias * 864e5;
    const [d, srv] = await Promise.all([dados(forcar === true), api('falhas', { dias }).catch((e) => ({ erro: e.message }))]);
    const semServidor = !!srv.erro;
    // do que já está nas faturas: boleto/PIX que não gerou e cartão do débito automático recusado
    const daFatura = [];
    for (const f of d.faturas) {
      const c = d.porMat.get(f.matricula);
      if (f.erroBoleto && (f.criadoEm || 0) >= desde) daFatura.push({ em: f.criadoEm, matricula: f.matricula, nome: c?.nome || f.clienteNome, origem: f.origem, tipo: 'PIX_BOLETO', categoria: 'SISTEMA', mensagem: f.erroBoleto, onde: 'Geração da cobrança', fatura: f.id });
      if (f.cartaoAuto?.erro && (f.cartaoAuto.ultimaEm || 0) >= desde) daFatura.push({ em: f.cartaoAuto.ultimaEm, matricula: f.matricula, nome: c?.nome || f.clienteNome, origem: f.origem, tipo: 'CARTAO', categoria: 'RECUSADO', mensagem: f.cartaoAuto.erro, onde: 'Débito automático', fatura: f.id });
    }
    const doApp = (srv.itens || []).map((x) => ({ ...x, nome: d.porMat.get(x.matricula)?.nome || x.nome || x.matricula, origem: x.origem || d.porMat.get(x.matricula)?.origem, onde: x.onde === 'app' ? 'App (aparelho do cliente)' : 'App', }));
    const todas = [...doApp, ...daFatura].sort((a, b) => b.em - a.em);
    const clientes = new Set(todas.map((x) => x.matricula)).size;
    const porTipo = (t) => todas.filter((x) => (t === 'PIX' ? ['PIX', 'PIX_BOLETO'].includes(x.tipo) : t === 'CARTAO' ? ['CARTAO', 'DEBITO'].includes(x.tipo) : x.tipo === t));
    const grupos = new Map(); for (const x of todas) { const k = `${x.tipo}|${String(x.mensagem || '').toLowerCase().replace(/\d+/g, '#').slice(0, 90)}`, g = grupos.get(k) || { x, n: 0, cli: new Set(), ult: 0 }; g.n++; g.cli.add(x.matricula); g.ult = Math.max(g.ult, x.em); grupos.set(k, g); }
    const repet = [...grupos.values()].filter((g) => g.cli.size > 1).sort((a, b) => b.cli.size - a.cli.size).slice(0, 6);
    const cfgF = srv.config || { limite: 5, janelaMin: 60, ligado: true }, alerta = srv.alerta || null;
    const seg = [[1, 'Hoje'], [7, '7 dias'], [30, '30 dias']].map(([v, t]) => `<button data-fnd="${v}" class="${v === dias ? 'on' : ''}">${t}</button>`).join('');
    const ev = (x) => `<tr><td>${dh(x.em)}</td><td><button class="bt lnk" data-fnf="${esc(x.matricula)}" style="padding:0;text-align:left;display:block">${cliCel(x)}</button></td><td>${x.origem ? orgTag(x.origem) : ''}</td><td><b>${esc(TIPO[x.tipo] || x.tipo)}</b><div class="s">${esc(x.onde || '')}</div></td><td>${tag(...(CAT[x.categoria] || [x.categoria || '—', 'mut']))}</td><td style="max-width:300px" class="s">${esc(x.mensagem || '')}</td></tr>`;
    $('#pg').innerHTML = topo('Falhas de pagamento', 'Erros de PIX, cartão e boleto: no app dos clientes, no débito automático e na geração das cobranças.', `<div class="fn-seg">${seg}</div><button class="bt sec" id="fnCsv">Exportar (CSV)</button>${semServidor ? '' : '<button class="bt sec" id="fnCfg">Aviso de falhas</button>'}`) + `
      ${alerta?.ativo ? `<div class="fn-alerta">${IC.ffal}<div><b>Muitos clientes com falha agora: ${alerta.clientes} em ${alerta.janelaMin} minutos (${esc(TIPO[alerta.tipo] || alerta.tipo)})</b>${esc(alerta.mensagem || '')}${alerta.avisadoEm ? ` · aviso enviado em Notificações às ${new Date(alerta.avisadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</div></div>` : !semServidor ? `<div class="fn-alerta ok">${OK_SVG}<div><b>Nenhum problema atingindo muita gente agora.</b>Você recebe um aviso em Notificações quando ${cfgF.limite} ou mais clientes tiverem falha do mesmo tipo em ${cfgF.janelaMin} minutos.</div></div>` : ''}
      ${semServidor ? `<div class="msg info">As falhas que acontecem no app dos clientes (PIX, cartão e boleto) e o aviso quando um problema atinge muita gente aparecem depois de colar o servidor novo do Nexum Pay (item 3 do pacote mais novo). Por enquanto esta tela mostra o que já fica nas faturas: cobranças que não geraram e cartões recusados no débito automático.</div>` : ''}
      <div class="fn-k"><div class="card azul"><small>Falhas no período</small><b>${todas.length}</b><span>${clientes} cliente(s) afetado(s)</span></div>
        <div class="card"><small>PIX e boleto</small><b>${porTipo('PIX').length + porTipo('BOLETO').length}</b><span>${new Set([...porTipo('PIX'), ...porTipo('BOLETO')].map((x) => x.matricula)).size} cliente(s)</span></div>
        <div class="card"><small>Cartão</small><b>${porTipo('CARTAO').length}</b><span>${new Set(porTipo('CARTAO').map((x) => x.matricula)).size} cliente(s)</span></div>
        <div class="card"><small>Erros do sistema</small><b class="${todas.some((x) => ['SISTEMA', 'CONFIG'].includes(x.categoria)) ? 'bad-t' : ''}">${todas.filter((x) => ['SISTEMA', 'CONFIG'].includes(x.categoria)).length}</b><span>não dependem do cliente</span></div></div>
      ${repet.length ? `<div class="card" style="margin-top:14px"><div class="fn-h"><h3>Problemas que se repetem</h3><span class="s">mesmo erro em mais de um cliente</span></div>${repet.map((g) => `<div class="fn-mot"><span><b>${esc(TIPO[g.x.tipo] || g.x.tipo)}</b> · ${esc(g.x.mensagem || '')}</span><span class="s" style="white-space:nowrap">${g.cli.size} cliente(s) · ${g.n} vez(es) · último ${dh(g.ult)}</span></div>`).join('')}</div>` : ''}
      <div class="card" style="margin-top:14px"><div class="fn-h"><h3>Todas as falhas</h3><span class="s">${todas.length}</span></div>
        ${todas.length ? `<div class="tw"><table><thead><tr><th>Quando</th><th>Cliente</th><th>Sistema</th><th>Pagamento</th><th>Tipo</th><th>O que aconteceu</th></tr></thead><tbody>${todas.slice(0, 300).map(ev).join('')}</tbody></table></div>` : vazio('Nenhuma falha de pagamento neste período.')}
        <p class="fn-nota">Recusado: o banco ou a operadora não aprovou. Erro do sistema: o Asaas ou o Nexum Pay não respondeu. Dado digitado errado: número do cartão, CPF ou CEP inválido. Cartão recusado no débito automático também aparece em Cartão recusado.</p></div>`;
    $$('[data-fnd]').forEach((b) => (b.onclick = () => { S.fnFalDias = Number(b.dataset.fnd); pgFalhas(); }));
    $('#fnCsv').onclick = () => baixarCsv(`falhas-pagamento-${hoje()}.csv`, [['Quando', 'Cliente', 'Matrícula', 'Sistema', 'Pagamento', 'Onde', 'Tipo', 'Mensagem'], ...todas.map((x) => [dh(x.em), x.nome, x.matricula, x.origem ? nomeOrg(x.origem) : '', TIPO[x.tipo] || x.tipo, x.onde || '', (CAT[x.categoria] || [x.categoria])[0], x.mensagem || ''])]);
    const bc = $('#fnCfg');
    if (bc) bc.onclick = () => {
      const f = modal(`<div class="cab"><div><h3>Aviso de falhas</h3><p>Quando muita gente tiver falha do mesmo tipo de pagamento ao mesmo tempo, chega um aviso em Notificações.</p></div><button class="x" aria-label="Fechar">${IC.xis || '×'}</button></div>
        <div class="corpo"><label class="fn-ck" style="margin:0 0 14px"><input type="checkbox" id="fcLig" ${cfgF.ligado !== false ? 'checked' : ''}> Avisar</label>
          <div class="campos"><div><label class="l">Quantos clientes</label><input class="inp" type="number" min="2" max="100" id="fcLim" value="${cfgF.limite}"></div><div><label class="l">Em quantos minutos</label><input class="inp" type="number" min="10" max="1440" id="fcJan" value="${cfgF.janelaMin}"></div></div>
          <p class="fn-nota">Dados digitados errados (número do cartão, CPF) não contam. Depois de um aviso, o próximo do mesmo tipo só sai depois do mesmo tempo.</p></div>
        <div class="rod"><button class="bt sec x">Cancelar</button><button class="bt" id="fcSal">Salvar</button></div>`);
      $('#fcSal', f).onclick = (e) => acao(e.currentTarget, async () => { await api('falhas', { salvar: { ligado: $('#fcLig', f).checked, limite: Number($('#fcLim', f).value), janelaMin: Number($('#fcJan', f).value) } }); f.remove(); pgFalhas(); }, 'Aviso de falhas salvo.');
    };
    ligarFicha();
  }

  window.__nxFinanceiro = { previsao, metaDoMes, dados: () => dados(true) };
})();
