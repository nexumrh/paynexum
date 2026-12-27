/* Portal do Dono do NEXUM PAY · Solution (27/12/2026, pedido da Wevellen, itens 11, 12, 22 e 24)
   - COBRANÇA > Ligações do dia: vence hoje e não pagou, de 1 a 3 dias de atraso, cartão recusado duas vezes, com o texto
     pronto para o WhatsApp (quem envia é a pessoa) e o botão "Já falei". Os textos mudam aqui. A mesma lista está no
     Portal da Equipe (Financeiro e Coordenador).
   - COBRANÇA > Quem costuma atrasar: lista pelos atrasos das últimas faturas, marcação à mão e o lembrete extra antes do
     vencimento (mesma régua de e-mail e WhatsApp).
   - COBRANÇA > Serviços extras: catálogo com preço fixo e "Cobrar serviço" (fatura avulsa com boleto e PIX); paga, tem o
     recibo e o demonstrativo em PDF. A nota fiscal oficial continua em Notas fiscais.
   - ATENDIMENTO > Histórico do Solution: baixas manuais, descontos, acordos, mudanças de plano, troca de vencimento e de
     dados e ligações, com quem fez e quando.
   Precisa do servidor com /saude solution SOL-27-dez. Voltar: tirar a linha <script src="solution-dono-27dez.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof MENU === 'undefined' || typeof render !== 'function' || typeof api !== 'function') return;
  const add = (g, k, n, depois) => { const grp = MENU.find((x) => x[0] === g); if (!grp || grp[1].some((x) => x[0] === k)) return; const i = depois ? grp[1].findIndex((x) => x[0] === depois) : -1; grp[1].splice(i < 0 ? grp[1].length : i + 1, 0, [k, n]); };
  add('COBRANÇA', 'ligacoes', 'Ligações do dia', 'faturas'); add('COBRANÇA', 'atrasadores', 'Quem costuma atrasar', 'cobranca'); add('COBRANÇA', 'servicos', 'Serviços extras', 'notas'); add('ATENDIMENTO', 'historicoSol', 'Histórico do Solution', 'suporte');
  IC.sol_lig = I('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>');
  IC.sol_atr = I('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6M12 2v3"/>');
  IC.sol_srv = I('<path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>');
  IC.sol_his = I('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>');
  Object.assign(ICP, { ligacoes: 'sol_lig', atrasadores: 'sol_atr', servicos: 'sol_srv', historicoSol: 'sol_his' });
  const PG = { ligacoes: pgLigacoes, atrasadores: pgAtrasadores, servicos: pgServicos, historicoSol: pgHistorico };
  const _g = pgGeral; pgGeral = function () { return PG[S.pg] ? PG[S.pg]() : _g.apply(this, arguments); };
  const st = document.createElement('style');
  st.textContent = `.so-it{border:1px solid var(--linha);border-radius:14px;padding:12px 14px;margin-bottom:8px;background:var(--card,#fff)}.so-it.ok{background:#F0FDF4;border-color:#BBF7D0}
.so-l1{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start}.so-l1>div{flex:1;min-width:220px}.so-nm{font-weight:700}.so-s{font-size:12.5px;color:var(--mut)}.so-v{font-weight:700;white-space:nowrap}
.so-bt{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.so-bt .bt{display:inline-flex;gap:6px;align-items:center}.so-tx{margin-top:8px;font-size:13px;background:#F8FAFC;border:1px dashed var(--linha);border-radius:10px;padding:8px 10px;white-space:pre-wrap}
.so-gt{display:flex;align-items:center;gap:8px;margin:18px 0 8px;font-size:15.5px}.so-gt i{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:#DBEAFE;color:#1E40AF;font-style:normal}.so-gt i.a{background:#FEF3C7;color:#B45309}.so-gt i.c{background:#FEE2E2;color:#B91C1C}
.so-fx{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;font-size:13px;color:#166534}.so-vz{padding:14px;border:1px dashed var(--linha);border-radius:12px;color:var(--mut);font-size:13.5px}
.so-tab{width:100%;border-collapse:collapse;font-size:13.5px}.so-tab th{text-align:left;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--mut);padding:8px 6px;border-bottom:1px solid var(--linha)}.so-tab td{padding:9px 6px;border-bottom:1px solid var(--linha);vertical-align:top}
.so-tab input.inp,.so-tab select.inp{height:36px;padding:4px 8px}.so-av{display:flex;gap:8px;align-items:flex-start;padding:10px 12px;border-radius:12px;background:#FEF3C7;color:#92400E;font-size:13px;margin:10px 0}
.so-chips{display:flex;gap:4px;flex-wrap:wrap}.so-ad{font-size:12px;color:var(--mut);margin-top:3px}`;
  document.head.appendChild(st);
  const X = I('<path d="M6 6l12 12M18 6 6 18"/>'), ICK = I('<path d="M20 6 9 17l-5-5"/>'), IWA = I('<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.6-5.4A8.4 8.4 0 1 1 21 11.5z"/>'), ICP2 = I('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>');
  const precisaServidor = (e) => /Rota não existe|404/.test(e.message) ? 'Esta tela precisa do servidor novo do NEXUM PAY (o /saude mostra solution SOL-27-dez). Cole o item 3 do pacote mais novo no Worker nexumpay.' : e.message;
  const falhou = (e) => { $('#pg').innerHTML = `<div class="msg">${esc(precisaServidor(e))}</div>`; };
  const hora = (t) => (t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
  const num = (v) => Number(String(v || '').replace(/\./g, '').replace(',', '.')) || 0;

  /* ================= Ligações do dia ================= */
  const GR = [['cartao', 'Cartão recusado duas vezes', 'c'], ['atraso', 'De 1 a 3 dias de atraso', 'a'], ['hoje', 'Vence hoje e não pagou', '']];
  async function pgLigacoes() {
    let L; try { L = await api('ligacoesDia'); } catch (e) { return falhou(e); }
    const tudo = [...L.grupos.cartao, ...L.grupos.atraso, ...L.grupos.hoje];
    $('#pg').innerHTML = `<div class="topo"><div><h1>Ligações do dia</h1><p>Quem precisa de uma ligação ou mensagem hoje. O texto vem pronto: confira e envie você mesmo pelo WhatsApp. Depois marque "Já falei". A equipe do Financeiro vê a mesma lista no Portal da Equipe.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="bt sec" id="soTx">Textos prontos</button><button class="bt sec" id="soAt">Atualizar</button></div></div>
      <div class="grade g4" style="margin-bottom:6px"><div class="card kpi azul"><small>Ligações hoje</small><b>${L.total}</b><span>${esc(dataBr(L.dia))}</span></div><div class="card kpi"><small>Faltam</small><b>${L.faltam}</b><span>sem "Já falei"</span></div><div class="card kpi"><small>Já feitas</small><b>${L.feitos}</b><span>pela equipe</span></div><div class="card kpi"><small>Em aberto</small><b>${brl(tudo.reduce((s, x) => s + x.valor, 0))}</b><span>nessas faturas</span></div></div>
      ${GR.map(([k, t, c]) => { const l = [...L.grupos[k]].sort((a, b) => Number(!!a.feito) - Number(!!b.feito)); return `<h3 class="so-gt"><i class="${c}">${IC.sol_lig}</i>${esc(t)} <span class="pill">${l.length}</span></h3>${l.length ? l.map(itemLig).join('') : '<div class="so-vz">Ninguém nesta lista hoje.</div>'}`; }).join('')}`;
    $('#soAt').onclick = () => pgLigacoes(); $('#soTx').onclick = () => textosLig();
    $$('[data-sol]').forEach((b) => (b.onclick = () => acaoLig(b.dataset.sol, tudo.find((x) => x.id === b.dataset.id), b)));
  }
  function itemLig(x) {
    return `<div class="so-it ${x.feito ? 'ok' : ''}"><div class="so-l1"><div><div class="so-nm">${esc(x.nome)} ${orgTag(x.origem)}</div><div class="so-s">${esc(x.responsavel ? x.responsavel + ' · ' : '')}${esc(x.referencia)} · ${esc(x.matricula)} · venceu em ${esc(dataBr(x.vencimento))}${x.dias ? ` · ${x.dias} dia(s) de atraso` : ' · vence hoje'}${x.outras ? ` · mais ${x.outras} em aberto` : ''}</div><div class="so-s">${x.telefone ? esc(telFmt(x.telefone)) : 'sem telefone'}${x.erroCartao ? ' · ' + esc(x.erroCartao) : ''}</div></div><div class="so-v">${brl(x.valor)}</div></div>
      <details><summary class="s" style="cursor:pointer;margin-top:6px">Ver o texto pronto</summary><div class="so-tx">${esc(x.texto)}</div></details>
      ${x.feito ? `<div class="so-fx">${ICK}<span>${esc(x.feito.por)} falou às ${esc(hora(x.feito.em))}${x.feito.nota ? ' · ' + esc(x.feito.nota) : ''}</span><button class="bt sec peq" data-sol="desfazer" data-id="${esc(x.id)}">Desfazer</button></div>` : ''}
      <div class="so-bt">${x.whatsapp ? `<button class="bt peq" data-sol="wa" data-id="${esc(x.id)}">${IWA}Abrir WhatsApp</button>` : ''}<button class="bt sec peq" data-sol="copiar" data-id="${esc(x.id)}">${ICP2}Copiar texto</button>${x.feito ? '' : `<button class="bt sec peq" data-sol="falei" data-id="${esc(x.id)}">${ICK}Já falei</button>`}</div></div>`;
  }
  async function acaoLig(k, x, b) {
    if (!x) return;
    if (k === 'wa') return window.open(`https://wa.me/${x.whatsapp}?text=${encodeURIComponent(x.texto)}`, '_blank', 'noopener');
    if (k === 'copiar') { try { await navigator.clipboard.writeText(x.texto); toast('Texto copiado.'); } catch (e) { toast('Não deu para copiar. Abra o texto e copie.'); } return; }
    if (k === 'desfazer') return acao(b, () => api('ligacaoFeita', { id: x.id, desfazer: true })).then(pgLigacoes);
    const f = modal(`<div class="cab"><div><h3>Já falei com o cliente</h3><p>${esc(x.nome)} · ${esc(x.motivoNome)}</p></div><button class="x" aria-label="Fechar">${X}</button></div><div class="corpo"><label class="l">Anotação (opcional)</label><input class="inp" id="soN" maxlength="300" placeholder="Ex.: vai pagar hoje à tarde"></div><div class="rod"><button class="bt sec x">Cancelar</button><button class="bt" id="soOk">Marcar como feito</button></div>`);
    $('#soN', f).focus();
    $('#soOk', f).onclick = (e) => acao(e.currentTarget, async () => { await api('ligacaoFeita', { id: x.id, fatura: x.fatura, nota: $('#soN', f).value }); f.remove(); pgLigacoes(); }, 'Marcado como feito.');
  }
  async function textosLig() {
    let r; try { r = await api('ligacoesTextos'); } catch (e) { return toast(precisaServidor(e)); }
    const f = modal(`<div class="cab"><div><h3>Textos prontos das ligações</h3><p>Use {nome}, {empresa}, {sistema}, {competencia}, {valor}, {vencimento}, {link}, {atendente} e {dias}.</p></div><button class="x" aria-label="Fechar">${X}</button></div><div class="corpo">${GR.map(([k, t]) => `<label class="l" style="margin-top:10px">${esc(t)}</label><textarea class="inp" rows="4" data-tx="${k}" maxlength="900">${esc(r.textos[k])}</textarea><div style="text-align:right"><button class="bt sec peq" data-pd="${k}">Voltar ao texto padrão</button></div>`).join('')}</div><div class="rod"><button class="bt sec x">Cancelar</button><button class="bt" id="soTs">Salvar</button></div>`, true);
    $$('[data-pd]', f).forEach((b) => (b.onclick = () => { $(`[data-tx="${b.dataset.pd}"]`, f).value = r.padrao[b.dataset.pd]; }));
    $('#soTs', f).onclick = (e) => acao(e.currentTarget, async () => { await api('ligacoesTextos', { salvar: Object.fromEntries(GR.map(([k]) => [k, $(`[data-tx="${k}"]`, f).value])) }); f.remove(); if (S.pg === 'ligacoes') pgLigacoes(); }, 'Textos salvos.');
  }

  /* ================= Quem costuma atrasar ================= */
  async function pgAtrasadores(r) {
    if (!r) { try { r = await api('atrasadores'); } catch (e) { return falhou(e); } }
    const a = r.config, marc = r.itens.filter((x) => x.marcado), choca = (r.reguaAntes || []).includes(a.diasAntes);
    $('#pg').innerHTML = `<div class="topo"><div><h1>Quem costuma atrasar</h1><p>Clientes que atrasaram em pelo menos ${a.minAtrasos} das últimas ${a.ultimas} faturas vencidas. Eles recebem um lembrete extra ${a.diasAntes} dia(s) antes do vencimento, além da cobrança automática de sempre.</p></div></div>
      <div class="grade g3" style="margin-bottom:16px"><div class="card kpi azul"><small>Costumam atrasar</small><b>${marc.length}</b><span>recebem o lembrete extra</span></div><div class="card kpi"><small>Já atrasaram alguma vez</small><b>${r.itens.filter((x) => x.atrasos > 0).length}</b><span>nas últimas ${a.ultimas} faturas</span></div><div class="card kpi"><small>Lembrete extra</small><b>${a.ligado ? 'Ligado' : 'Desligado'}</b><span>${a.diasAntes} dia(s) antes · ${[a.email && 'e-mail', a.whatsapp && 'WhatsApp'].filter(Boolean).join(' e ') || 'sem canal'}</span></div></div>
      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="font-size:16px">Regras do lembrete extra</h3><button class="bt peq" id="soAs">Salvar</button></div>
      ${!r.reguaLigada ? '<div class="so-av">A cobrança automática está desligada em Cobrança automática. Enquanto ela estiver desligada, o lembrete extra também não sai.</div>' : ''}${choca ? `<div class="so-av">A cobrança automática já manda lembrete ${a.diasAntes} dia(s) antes. Escolha outro dia para o extra fazer diferença (hoje a régua avisa ${esc(r.reguaAntes.join(', '))} dia(s) antes).</div>` : ''}
      <div class="campos" style="margin-top:10px"><div><label class="l">Lembrete extra</label><select class="inp" id="soLg"><option value="1" ${a.ligado ? 'selected' : ''}>Ligado</option><option value="0" ${a.ligado ? '' : 'selected'}>Desligado</option></select></div>
        <div><label class="l">Atrasos para entrar na lista</label><input class="inp" type="number" min="1" max="12" id="soMin" value="${a.minAtrasos}"></div><div><label class="l">Últimas faturas olhadas</label><input class="inp" type="number" min="2" max="24" id="soUlt" value="${a.ultimas}"></div>
        <div><label class="l">Atraso conta a partir de (dias)</label><input class="inp" type="number" min="0" max="15" id="soTol" value="${a.toleranciaDias}" title="0 = um dia depois do vencimento já conta"></div><div><label class="l">Dias antes do vencimento</label><input class="inp" type="number" min="1" max="15" id="soDA" value="${a.diasAntes}"></div>
        <div><label class="l">Canais</label><div style="display:flex;gap:14px;align-items:center;height:42px"><label><input type="checkbox" id="soEm" ${a.email ? 'checked' : ''}> E-mail</label><label><input type="checkbox" id="soWa" ${a.whatsapp ? 'checked' : ''}> WhatsApp</label></div></div>
        <div style="grid-column:1/-1"><label class="l">Texto do lembrete extra (vazio = o mesmo do lembrete de vencimento)</label><textarea class="inp" id="soTxA" rows="3" maxlength="900" placeholder="${esc(r.textoPadrao)}">${esc(r.texto)}</textarea><p class="s" style="margin-top:4px">Use {nome}, {empresa}, {sistema}, {competencia}, {valor}, {vencimento} e {link}.</p></div></div></div>
      <div class="card tw" style="margin-top:16px;padding:8px 12px">${r.itens.length ? `<table class="so-tab"><thead><tr><th>Empresa</th><th>Atrasos</th><th>Média e maior atraso</th><th>Próximo vencimento</th><th>Lembrete extra</th><th>Na lista</th></tr></thead><tbody>${r.itens.map((x) => `<tr><td><b>${esc(x.nome)}</b> ${orgTag(x.origem)}<div class="so-ad">${esc(x.matricula)}${x.telefone ? ' · ' + esc(telFmt(x.telefone)) : ''}${x.lembretes ? '' : ' · lembretes desligados para este cliente'}</div></td>
        <td><b>${x.atrasos}</b> de ${x.analisadas}${x.emAbertoAtrasadas ? `<div class="so-ad">${x.emAbertoAtrasadas} vencida(s) em aberto</div>` : ''}</td><td>${x.atrasos ? `${x.mediaDias} dia(s) em média<div class="so-ad">maior: ${x.maiorAtraso} dia(s)${x.ultimoAtraso ? ' · último: ' + esc(dataBr(x.ultimoAtraso)) : ''}</div>` : '—'}</td>
        <td>${x.proximoVenc ? `${esc(dataBr(x.proximoVenc))}<div class="so-ad">${brl(x.proximoValor)}</div>` : '—'}</td><td>${x.marcado && a.ligado ? (x.lembreteExtraEm ? esc(dataBr(x.lembreteExtraEm)) : x.semTempo ? 'próxima fatura já está perto demais' : 'sem fatura em aberto') : '—'}${x.ultimoExtra ? `<div class="so-ad">último: ${esc(dataBr(x.ultimoExtra))}</div>` : ''}</td>
        <td><span class="pill ${x.marcado ? 'warn' : 'mut'}">${x.marcado ? 'Sim' : 'Não'}</span>${x.manual ? '<div class="so-ad">marcado à mão</div>' : ''}<div style="margin-top:6px"><select class="inp" data-mk="${esc(x.matricula)}" style="height:34px;padding:2px 6px;font-size:12.5px"><option value="" ${!x.manual ? 'selected' : ''}>Pela regra</option><option value="sim" ${x.manual === 'sim' ? 'selected' : ''}>Sempre na lista</option><option value="nao" ${x.manual === 'nao' ? 'selected' : ''}>Nunca na lista</option></select></div></td></tr>`).join('')}</tbody></table>` : '<div class="vazio">Nenhum cliente atrasou nas últimas faturas.</div>'}</div>`;
    const v = (id) => $('#' + id).value;
    $('#soAs').onclick = (e) => acao(e.currentTarget, async () => pgAtrasadores(await api('atrasadores', { salvar: { ligado: v('soLg') === '1', minAtrasos: v('soMin'), ultimas: v('soUlt'), toleranciaDias: v('soTol'), diasAntes: v('soDA'), email: $('#soEm').checked, whatsapp: $('#soWa').checked, texto: v('soTxA') } })), 'Regras salvas.');
    $$('[data-mk]').forEach((s) => (s.onchange = () => acao(null, async () => pgAtrasadores(await api('atrasadores', { marcar: { matricula: s.dataset.mk, valor: s.value } }))), 'Lista atualizada.'));
  }

  /* ================= Serviços extras ================= */
  async function pgServicos(r) {
    if (!r) { try { r = await api('servicos'); } catch (e) { return falhou(e); } }
    S.solSv = r; const U = r.unidades, recebido = r.cobrancas.filter((c) => c.situacao === 'PAGA').reduce((s, c) => s + (c.valorPago ?? c.valor), 0), aberto = r.cobrancas.filter((c) => c.situacao === 'ABERTA');
    $('#pg').innerHTML = `<div class="topo"><div><h1>Serviços extras</h1><p>Preços fixos para o que fica fora da mensalidade. Ao cobrar, o Nexum Pay cria uma fatura avulsa com boleto e PIX. Quando o cliente paga, o recibo e o demonstrativo do serviço ficam prontos em PDF; a nota fiscal oficial você anexa em Notas fiscais.</p></div><button class="bt" id="soCob">Cobrar serviço</button></div>
      <div class="grade g3" style="margin-bottom:16px"><div class="card kpi azul"><small>Recebido com serviços extras</small><b>${brl(recebido)}</b><span>${r.cobrancas.filter((c) => c.situacao === 'PAGA').length} cobrança(s) paga(s)</span></div><div class="card kpi"><small>Em aberto</small><b>${brl(aberto.reduce((s, c) => s + c.valor, 0))}</b><span>${aberto.length} cobrança(s)</span></div><div class="card kpi"><small>Serviços no catálogo</small><b>${r.servicos.filter((s) => s.ativo !== false).length}</b><span>ativos</span></div></div>
      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="font-size:16px">Catálogo</h3><div style="display:flex;gap:8px"><button class="bt sec peq" id="soNv">Adicionar serviço</button><button class="bt peq" id="soSv">Salvar catálogo</button></div></div>
      <div class="tw"><table class="so-tab" style="margin-top:8px"><thead><tr><th>Serviço</th><th>Cobrado por</th><th>Preço (R$)</th><th>Descrição (vai no demonstrativo)</th><th>Ativo</th></tr></thead><tbody id="soCat">${r.servicos.map(linhaSv).join('')}</tbody></table></div>
      ${r.servicos.some((s) => !(s.preco > 0)) ? '<p class="s" style="margin-top:8px">Serviço sem preço não pode ser cobrado. Defina o valor e salve.</p>' : ''}</div>
      <div class="card tw" style="margin-top:16px;padding:8px 12px"><h3 style="font-size:16px;margin:6px 0">Cobranças de serviços</h3>${r.cobrancas.length ? `<table class="so-tab"><thead><tr><th>Cliente</th><th>Serviço</th><th class="n">Valor</th><th>Vencimento</th><th>Situação</th><th class="n">Documentos</th></tr></thead><tbody>${r.cobrancas.map((c) => `<tr><td><b>${esc(c.nome || c.matricula)}</b> ${orgTag(c.origem)}<div class="so-ad">${esc(c.matricula)} · por ${esc(c.criadoPor || '—')}</div></td><td>${esc(c.descricao)}</td><td class="n">${brl(c.situacao === 'PAGA' ? c.valorPago ?? c.valor : c.valor)}</td><td>${esc(dataBr(c.vencimento))}</td>
        <td>${pill({ ABERTA: ['Em aberto', 'warn'], PAGA: ['Paga', 'ok'], CANCELADA: ['Excluída', ''] }, c.situacao)}${c.pagoData ? `<div class="so-ad">paga em ${esc(dataBr(c.pagoData))}</div>` : ''}</td>
        <td class="n"><div style="display:flex;gap:6px;flex-direction:column;align-items:flex-end">${c.situacao === 'ABERTA' ? `<button class="bt sec peq" data-sl="${esc(c.id)}">Copiar link de pagamento</button>` : ''}${c.situacao === 'PAGA' ? `<button class="bt sec peq" data-rc="${esc(c.id)}">Recibo</button><button class="bt sec peq" data-dm="${esc(c.id)}">${c.nota && c.nota.situacao === 'AUTORIZADA' ? 'Nota fiscal' : 'Demonstrativo'}</button>` : ''}</div></td></tr>`).join('')}</tbody></table>` : '<div class="vazio">Nenhum serviço cobrado ainda.</div>'}</div>`;
    $('#soNv').onclick = () => $('#soCat').insertAdjacentHTML('beforeend', linhaSv({ id: '', nome: '', unidade: 'servico', preco: 0, descricao: '', ativo: true }));
    $('#soSv').onclick = (e) => acao(e.currentTarget, async () => pgServicos(await api('servicos', { salvar: $$('#soCat tr').map((tr) => ({ id: tr.dataset.id, nome: $('[data-f=n]', tr).value.trim(), unidade: $('[data-f=u]', tr).value, preco: num($('[data-f=p]', tr).value), descricao: $('[data-f=d]', tr).value.trim(), ativo: $('[data-f=a]', tr).checked })).filter((s) => s.nome) })), 'Catálogo salvo.');
    $('#soCob').onclick = () => cobrar();
    $$('[data-sl]').forEach((b) => (b.onclick = async () => { const c = r.cobrancas.find((x) => x.id === b.dataset.sl); try { await navigator.clipboard.writeText(c.link); toast('Link copiado.'); } catch (e) { prompt('Link de pagamento', c.link); } }));
    $$('[data-rc]').forEach((b) => (b.onclick = (e) => acao(e.currentTarget, async () => { const x = await api('recibo', { id: b.dataset.rc }); baixarPdfB64(x.base64, x.nome); })));
    $$('[data-dm]').forEach((b) => (b.onclick = (e) => acao(e.currentTarget, async () => { const c = r.cobrancas.find((x) => x.id === b.dataset.dm); if (c.nota && c.nota.situacao === 'AUTORIZADA') { const x = await api('nota', { id: c.id, acao: 'baixar' }); if (x.base64) return baixarPdfB64(x.base64, x.nome); if (x.url) return window.open(x.url, '_blank', 'noopener'); } const x = await api('nota', { id: c.id, acao: 'modelo' }); baixarPdfB64(x.base64, x.nome); })));
    function linhaSv(s) { return `<tr data-id="${esc(s.id)}"><td><input class="inp" data-f="n" maxlength="80" value="${esc(s.nome)}" placeholder="Nome do serviço"></td><td><select class="inp" data-f="u">${Object.entries(U).map(([k, n]) => `<option value="${k}" ${k === s.unidade ? 'selected' : ''}>${esc(n[0])}</option>`).join('')}</select></td><td><input class="inp" data-f="p" inputmode="decimal" style="width:110px" value="${s.preco ? String(s.preco).replace('.', ',') : ''}" placeholder="definir"></td><td><input class="inp" data-f="d" maxlength="300" value="${esc(s.descricao || '')}"></td><td><input type="checkbox" data-f="a" ${s.ativo !== false ? 'checked' : ''}></td></tr>`; }
  }
  async function cobrar() {
    const r = S.solSv; let cls; try { cls = (await api('clientes')).itens.filter((c) => c.situacaoAcesso !== 'EXCLUIDO'); } catch (e) { return toast(e.message); }
    const svs = r.servicos.filter((s) => s.ativo !== false), d5 = new Date(Date.now() - 3 * 3600e3 + 5 * 864e5).toISOString().slice(0, 10);
    const f = modal(`<div class="cab"><div><h3>Cobrar serviço extra</h3><p>Cria uma fatura avulsa com boleto e PIX. O cliente vê no app do Nexum Pay e recebe pelos avisos de sempre.</p></div><button class="x" aria-label="Fechar">${X}</button></div><div class="corpo"><div class="campos">
      <div class="t"><label class="l">Cliente</label><input class="inp" id="soCb" placeholder="Procure pelo nome, CNPJ ou matrícula" list="soCl"><datalist id="soCl">${cls.map((c) => `<option value="${esc(c.matricula)} · ${esc(c.nome)}">`).join('')}</datalist></div>
      <div class="t"><label class="l">Serviço</label><select class="inp" id="soSs">${svs.map((s) => `<option value="${esc(s.id)}" ${s.preco > 0 ? '' : 'disabled'}>${esc(s.nome)} · ${s.preco > 0 ? brl(s.preco) + ' por ' + esc(r.unidades[s.unidade][0]) : 'sem preço'}</option>`).join('')}</select></div>
      <div><label class="l">Quantidade</label><input class="inp" type="number" min="1" max="500" id="soQ" value="1"></div><div><label class="l">Vencimento</label><input class="inp" type="date" id="soVe" value="${d5}"></div>
      <div class="t"><label class="l">Observação (vai na descrição)</label><input class="inp" id="soOb" maxlength="120" placeholder="Ex.: vaga de vendedor, loja Centro"></div>
      <div class="t"><label><input type="checkbox" id="soBo" checked> Gerar boleto e PIX no Asaas agora</label></div><div class="t"><div class="card" style="background:#F8FAFC"><small class="s">Total</small><b id="soTot" style="display:block;font:700 22px Poppins"></b></div></div></div></div>
      <div class="rod"><button class="bt sec x">Cancelar</button><button class="bt" id="soGo">Cobrar</button></div>`, true);
    const tot = () => { const s = svs.find((x) => x.id === $('#soSs', f).value); $('#soTot', f).textContent = s ? `${brl((s.preco || 0) * Math.max(1, Number($('#soQ', f).value) || 1))} · ${Math.max(1, Number($('#soQ', f).value) || 1)} x ${brl(s.preco || 0)}` : '—'; };
    $('#soSs', f).onchange = tot; $('#soQ', f).oninput = tot; tot();
    $('#soGo', f).onclick = (e) => acao(e.currentTarget, async () => {
      const t = $('#soCb', f).value.trim(), m = (/M\d{7}/.exec(t.toUpperCase()) || [])[0] || (cls.find((c) => c.nome.toLowerCase() === t.toLowerCase() || String(c.doc || '') === t.replace(/\D/g, '')) || {}).matricula;
      if (!m) throw new Error('Escolha o cliente na lista.');
      const x = await api('cobrarServico', { matricula: m, servico: $('#soSs', f).value, quantidade: $('#soQ', f).value, vencimento: $('#soVe', f).value, obs: $('#soOb', f).value, boleto: $('#soBo', f).checked });
      f.remove(); pgServicos(); return x;
    }, (x) => `Cobrança criada: ${brl(x.valor)}, vence em ${dataBr(x.vencimento)}.${x.boleto ? ' Boleto e PIX prontos.' : x.erroBoleto ? ' O boleto não saiu: ' + x.erroBoleto : ''}`);
  }

  /* ================= Histórico do Solution ================= */
  async function pgHistorico() {
    const q = S.solH || (S.solH = { de: new Date(Date.now() - 3 * 3600e3 - 30 * 864e5).toISOString().slice(0, 10), ate: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), tipo: '', pessoa: '', busca: '' });
    let r; try { r = await api('historicoSolution', q); } catch (e) { return falhou(e); }
    const NOMES = { valor: 'valor', valorPago: 'valor pago', forma: 'forma', data: 'data', vencimento: 'vencimento', diaVencimento: 'dia do vencimento', valorMensal: 'mensalidade', plano: 'plano', email: 'e-mail', telefone: 'telefone', responsavel: 'responsável', nome: 'nome', razao: 'razão social', doc: 'CPF/CNPJ' };
    const T = r.tipos, val = (o) => (o ? Object.entries(o).map(([k, v]) => v == null || v === '' ? `${NOMES[k] || k}: padrão` : `${NOMES[k] || k}: ${typeof v === 'number' && /valor/i.test(k) ? brl(v) : /vencimento|data/i.test(k) && /^\d{4}-\d{2}-\d{2}$/.test(v) ? dataBr(v) : v}`).join(', ') : '');
    $('#pg').innerHTML = `<div class="topo"><div><h1>Histórico do Solution</h1><p>O que a equipe e você fizeram na cobrança: baixas manuais, descontos, acordos, mudanças de plano ou valor, troca de vencimento e de dados e ligações, com quem fez e quando.</p></div><button class="bt sec" id="soCsv">Baixar planilha (CSV)</button></div>
      <div class="filtros"><input type="date" class="inp" id="soDe" value="${q.de}" style="width:160px"><span class="s">até</span><input type="date" class="inp" id="soAte" value="${q.ate}" style="width:160px">
        <select class="inp" id="soTp" style="width:230px"><option value="">Todas as ações (${r.total})</option>${Object.entries(T).map(([k, n]) => `<option value="${k}" ${q.tipo === k ? 'selected' : ''}>${esc(n)} (${r.contagem[k] || 0})</option>`).join('')}</select>
        <select class="inp" id="soPs" style="width:200px"><option value="">Todas as pessoas</option>${r.pessoas.map((p) => `<option value="${esc(p.id)}" ${q.pessoa === p.id ? 'selected' : ''}>${esc(p.nome)} (${p.qtd})</option>`).join('')}</select>
        <input class="inp" id="soBs" placeholder="Empresa ou matrícula" value="${esc(q.busca)}" style="width:200px"><button class="bt peq" id="soF">Filtrar</button></div>
      <div class="grade g4" style="margin:10px 0 14px">${['baixa', 'desconto', 'acordo', 'plano', 'vencimento', 'dados', 'ligacao', 'servico'].map((k) => `<button class="card kpi" data-tk="${k}" style="text-align:left;cursor:pointer;font:inherit;color:inherit${q.tipo === k ? ';outline:2px solid var(--azul);outline-offset:-2px' : ''}"><small>${esc(T[k])}</small><b>${r.contagem[k] || 0}</b><span>no período</span></button>`).join('')}</div>
      <div class="card tw" style="padding:8px 12px">${r.itens.length ? `<table class="so-tab"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Empresa</th><th>Detalhe</th></tr></thead><tbody>${r.itens.map((x) => `<tr><td style="white-space:nowrap">${esc(dh(x.em))}</td><td><b>${esc(x.por || '—')}</b><div class="so-ad">${esc(x.origem)}</div></td><td><div class="so-chips">${x.tipos.map((t) => `<span class="pill ${t === 'desconto' ? 'warn' : t === 'baixa' ? 'ok' : t === 'ligacao' ? 'azul' : ''}">${esc(T[t] || t)}</span>`).join('')}</div></td><td>${esc(x.nome || '—')}${x.matricula ? `<div class="so-ad">${esc(x.matricula)}</div>` : ''}</td><td>${esc(x.resumo)}${x.antes || x.depois ? `<div class="so-ad">${x.antes ? 'antes: ' + esc(val(x.antes)) : ''}${x.antes && x.depois ? ' · ' : ''}${x.depois ? 'depois: ' + esc(val(x.depois)) : ''}</div>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="vazio">Nenhuma ação neste filtro.</div>'}</div>`;
    const ler = () => Object.assign(q, { de: $('#soDe').value || q.de, ate: $('#soAte').value || q.ate, tipo: $('#soTp').value, pessoa: $('#soPs').value, busca: $('#soBs').value.trim() });
    $('#soF').onclick = () => { ler(); pgHistorico(); }; $('#soBs').onkeydown = (e) => { if (e.key === 'Enter') { ler(); pgHistorico(); } };
    $$('[data-tk]').forEach((b) => (b.onclick = () => { ler(); q.tipo = q.tipo === b.dataset.tk ? '' : b.dataset.tk; pgHistorico(); }));
    $('#soCsv').onclick = () => { const c = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`; const l = [['Quando', 'Quem', 'Onde', 'Ação', 'Empresa', 'Matrícula', 'Detalhe', 'Antes', 'Depois'].map(c).join(';'), ...r.itens.map((x) => [dh(x.em), x.por, x.origem, x.tipos.map((t) => T[t] || t).join(' + '), x.nome, x.matricula, x.resumo, val(x.antes), val(x.depois)].map(c).join(';'))];
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + l.join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = `historico-solution-${q.de}-a-${q.ate}.csv`; document.body.appendChild(a); a.click(); a.remove(); };
  }
  if (S.eu && PG[S.pg] && document.getElementById('pg')) render();
})();
