/* NEXUM PAY · Portal do Dono · Contrato e cancelamento (20/12/2026)
   Na ficha de cada empresa (NEXUM RH, NexumCell e DATACON): situação do contrato e multa de hoje, Enviar contrato,
   Cancelar contrato (multa no Asaas, termo em PDF, e-mail, bloqueio dos acessos, aviso ao suporte), Reenviar quebra e boleto,
   Bloquear e desbloquear, Remover acessos, Excluir dados. Em Integrações e configurações: regras da multa.
   Arquivo à parte para não mexer no index.html (para tirar, apague a linha do script dele no fim do index.html). */
(function () {
  'use strict';
  if (typeof ficha !== 'function' || typeof api !== 'function') return;
  ACESSO.CANCELADO = ['Contrato cancelado', 'bad']; ACESSO.EXCLUIDO = ['Dados excluídos', 'bad'];
  const css = document.createElement('style');
  css.textContent = `.ct-box{border:1px solid var(--linha);border-radius:14px;padding:14px 16px;background:#FBFCFF;margin-bottom:6px}
.ct-box.can{background:#FEF2F2;border-color:#FECACA}.ct-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 16px;margin:8px 0 12px}
.ct-g small{display:block;color:var(--mut);font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.ct-g b{font-size:14px}
.ct-acoes{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.ct-acoes .bt{height:34px;line-height:1;margin:0}.ct-acoes .bt .ico{width:16px;height:16px}.ct-multa{font:700 26px Poppins;color:var(--bad)}
.ct-aviso{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:12px 14px;background:#FFF7ED;border:1px solid #FED7AA;color:#9A3412;margin:10px 0}
.ct-aviso .ico{color:#EA580C;margin-top:2px}.ct-lista{margin:6px 0 0;padding-left:18px;color:var(--mut)}.ct-lista li{margin:2px 0}
@media (max-width:760px){.ct-g{grid-template-columns:1fr 1fr}}`;
  document.head.appendChild(css);
  const IC2 = {
    doc: I('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
    x: I('<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>'),
    mail: I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    cad: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    aberto: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>'),
    pessoas: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 20a6.5 6.5 0 0 0-2.5-5.1"/><path d="m19 9 3 3m0-3-3 3"/>'),
    lixo: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    ajuste: I('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    alerta: I('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
  };
  const fmtD = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const TIPO = { PERMANENCIA: 'Multa pelo prazo que falta', FIDELIDADE: 'Multa do Plano Fidelidade', TESTE: 'Em teste grátis', CUMPRIDO: 'Prazo cumprido', ARREPENDIMENTO: 'Prazo de arrependimento', SEM_MULTA: 'Sem multa', DISPENSADA: 'Multa dispensada' };

  // ---------------------------------------------------------------- ficha da empresa
  const _ficha = ficha;
  ficha = function (m) {
    const r = _ficha.apply(this, arguments);
    const f = [...document.querySelectorAll('.fm')].pop(), fc = f && $('#fc', f); if (!fc) return r;
    let dados = null, carregando = false;
    const colocar = () => {
      if (!document.body.contains(fc) || $('#ctSec', fc)) return;
      const alvo = [...fc.querySelectorAll('.sec')].find((s) => /Faturas/.test(s.textContent)); if (!alvo) return;
      alvo.insertAdjacentHTML('beforebegin', `<div class="sec" id="ctSec"><h3>Contrato</h3></div><div id="ctCorpo">${dados ? '' : '<div class="giro"></div>'}</div>`);
      if (dados) desenhar(); else if (!carregando) carregar();
    };
    const carregar = async () => { carregando = true; try { dados = await api('contratoEmpresa', { matricula: m }); } catch (e) { dados = { erro: e.message }; } carregando = false; desenhar(); };
    // depois de uma ação, abre a ficha de novo (a situação do acesso e as faturas mudam junto)
    const recarregar = () => { f.remove(); ficha(m); };
    const desenhar = () => {
      const el = $('#ctCorpo', fc); if (!el || !dados) return;
      if (dados.erro) { el.innerHTML = `<div class="msg">${esc(dados.erro)}</div>`; return; }
      const p = dados.previa, k = dados.cancelamento, ct = p.contrato, sit = dados.situacaoAcesso;
      const can = !!k, excl = !!dados.dadosExcluidosEm, bloq = sit === 'BLOQUEADO';
      el.innerHTML = `<div class="ct-box ${can ? 'can' : ''}">
        ${can ? `<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><b style="font-size:15px">Contrato cancelado em ${dh(k.em)}</b><div class="s">${k.quem === 'cliente' ? 'Pedido pelo cliente' : 'Feito por ' + esc(k.por)}${k.motivo ? ' · motivo: ' + esc(k.motivo) : ''} · termo ${esc(k.termo)}</div></div><div style="text-align:right"><div class="s">Multa</div><div class="ct-multa" style="${k.multa > 0 ? '' : 'color:var(--ok)'}">${k.multa > 0 ? brl(k.multa) : 'Sem multa'}</div></div></div>
          ${k.origem && k.origem.ok === false ? `<div class="ct-aviso">${IC2.alerta}<div><b>O bloqueio no ${esc(p.sistema)} não foi feito.</b> ${esc(String(k.origem.erro || '').replace(/\.+$/, ''))}. Bloqueie à mão no sistema ou atualize o servidor dele.</div></div>` : ''}
          ${k.emailEm ? `<div class="s" style="margin-top:6px">${k.fatura ? 'Termo e boleto enviados' : 'Termo enviado'} por e-mail em ${dh(k.emailEm)} para ${esc((k.emailPara || []).join(', ') || '—')}${k.emailOk ? '' : ' (o envio falhou: confira o e-mail cadastrado)'}.</div>` : ''}
          ${excl ? `<div class="s" style="margin-top:6px"><b>Dados excluídos em ${dh(dados.dadosExcluidosEm)}.</b> Ficaram guardados as faturas, as notas, os recibos, o contrato e o termo.</div>` : ''}`
        : `<div class="ct-g"><div><small>Contrato</small><b>${ct.permanencia ? `Permanência de ${ct.meses} meses` : 'Sem permanência mínima'}</b></div><div><small>Prazo</small><b>${ct.permanencia ? `${fmtD(ct.inicio)} a ${fmtD(ct.fim)}` : '—'}</b></div><div><small>Se cancelar hoje</small><b style="color:${p.multa > 0 ? 'var(--bad)' : 'var(--ok)'}">${p.multa > 0 ? brl(p.multa) : 'Sem multa'}</b></div><div><small>Situação</small><b>${esc(TIPO[p.tipo] || p.tipo)}</b></div></div>
          <div class="s">${esc(p.explicacao)}</div><div class="s" style="margin-top:4px">Regra: ${esc(ct.regra)}.</div>`}
        <div class="ct-acoes" style="margin-top:12px">
          ${excl ? '' : '<button class="bt sec peq" data-ct="contrato">' + IC2.mail + 'Enviar contrato</button>'}
          ${can || excl ? '' : '<button class="bt bad peq" data-ct="cancelar">' + IC2.x + 'Cancelar contrato</button>'}
          ${can && !excl ? '<button class="bt sec peq" data-ct="quebra">' + IC2.doc + 'Reenviar quebra de contrato e boleto</button>' : ''}
          ${excl ? '' : can || bloq ? '<button class="bt sec peq" data-ct="desbloquear">' + IC2.aberto + (can ? 'Desfazer cancelamento e desbloquear' : 'Desbloquear empresa') + '</button>' : '<button class="bt bad peq" data-ct="bloquear">' + IC2.cad + 'Bloquear empresa</button>'}
          ${excl ? '' : '<button class="bt bad peq" data-ct="acessos">' + IC2.pessoas + 'Remover todos os acessos</button>'}
          ${can && !excl ? '<button class="bt bad peq" data-ct="excluir">' + IC2.lixo + 'Excluir dados da empresa</button>' : ''}
          ${can || excl ? '' : '<button class="bt lnk peq" data-ct="ajustar">' + IC2.ajuste + 'Ajustar contrato</button>'}
        </div></div>`;
      $$('[data-ct]', el).forEach((b) => (b.onclick = () => acaoCt(b.dataset.ct, b)));
    };
    const acaoCt = async (a, b) => {
      const p = dados.previa;
      if (a === 'contrato') return acao(b, () => api('enviarContrato', { matricula: m }), (x) => (x.ok ? `Contrato enviado para ${x.para.join(', ')}.` : 'Não foi possível enviar: confira o e-mail da empresa.'));
      if (a === 'quebra') return acao(b, () => api('reenviarQuebra', { matricula: m }), (x) => (x.ok ? `Termo${x.anexos.length > 1 ? ' e boleto' : ''} reenviados para ${x.para.join(', ')}.` : 'Não foi possível enviar.'));
      if (a === 'cancelar') return modalCancelar(m, p, recarregar);
      if (a === 'excluir') return modalExcluir(m, p, recarregar);
      if (a === 'ajustar') return modalAjustar(m, p, recarregar);
      if (a === 'bloquear') { const motivo = prompt(`Bloquear ${p.empresa} no ${p.sistema} e no Nexum Pay? Os logins deixam de entrar até você desbloquear.\n\nMotivo:`); if (!motivo) return; await acao(b, () => api('bloquearEmpresa', { matricula: m, motivo }), (x) => (x.origem?.ok === false ? `Bloqueada no Nexum Pay. No ${p.sistema} falhou: ${x.origem.erro}` : 'Empresa bloqueada.')); return recarregar(); }
      if (a === 'desbloquear') { if (!confirm(dados.cancelamento ? `Desfazer o cancelamento de ${p.empresa}? O acesso ao ${p.sistema} e ao Nexum Pay volta e a cobrança mensal volta a ser gerada. Se não for cobrar a multa, cancele a fatura dela em Faturas.` : `Desbloquear ${p.empresa}?`)) return; await acao(b, () => api('desbloquearEmpresa', { matricula: m }), (x) => (x.origem?.ok === false ? `Desbloqueada no Nexum Pay. No ${p.sistema} falhou: ${x.origem.erro}` : x.multaContinua ? 'Desbloqueada. A fatura da multa continua em aberto.' : 'Empresa desbloqueada.')); return recarregar(); }
      if (a === 'acessos') { if (!confirm(`Remover todos os acessos de ${p.empresa}? Todos os logins do ${p.sistema} (RH, funcionários e celulares de ponto, quando houver) e do Nexum Pay param de entrar. Para voltar, use Desbloquear empresa.`)) return; await acao(b, () => api('removerAcessos', { matricula: m }), (x) => (x.origem?.ok === false ? `Removido no Nexum Pay. No ${p.sistema} falhou: ${x.origem.erro}` : `Acessos removidos${x.origem?.logins ? ` (${x.origem.logins} login(s))` : ''}.`)); return recarregar(); }
    };
    new MutationObserver(colocar).observe(fc, { childList: true });
    colocar();
    return r;
  };

  const volta = (f) => $$('[data-volta]', f).forEach((b) => (b.onclick = () => f.remove()));
  function modalCancelar(m, p, depois) {
    const f = modal(`<div class="cab"><div><h3>Cancelar contrato</h3><p>${esc(p.empresa)} · ${esc(p.sistema)} · ${esc(m)}</p></div><button class="x" aria-label="Fechar">${I('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div>
      <div class="corpo"><div class="ct-box"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><div><b>${p.multa > 0 ? 'Multa por encerramento antecipado' : 'Sem multa'}</b><div class="s">${esc(p.explicacao)}</div></div><div class="ct-multa" id="cmV">${brl(p.multa)}</div></div></div>
      <div class="s" style="margin:10px 0 4px">Ao confirmar, o Nexum Pay faz tudo de uma vez:</div>
      <ul class="ct-lista"><li>cancela as mensalidades futuras${p.multa > 0 ? ` e cria o boleto da multa no Asaas, com vencimento em ${fmtD(p.vencimentoMulta)}` : ''};</li><li>bloqueia o ${esc(p.sistema)} e cancela todos os logins dele e do Nexum Pay;</li><li>manda por e-mail o termo de encerramento em PDF${p.multa > 0 ? ' e o boleto' : ''};</li><li>avisa o suporte. Depois do pagamento, o recibo e a nota fiscal vão para o mesmo e-mail.</li></ul>
      ${p.multa > 0 ? '<label style="display:flex;gap:8px;align-items:center;margin:12px 0 0"><input type="checkbox" id="cmS"> Dispensar a multa (por exemplo, nas hipóteses sem multa do contrato)</label>' : ''}
      <label class="l" style="margin-top:12px">Motivo</label><textarea class="inp" id="cmM" rows="2" placeholder="O que o cliente disse"></textarea>
      <label class="l" style="margin-top:12px">Para confirmar, digite CANCELAR</label><input class="inp" id="cmC" autocomplete="off">
      <div id="cmErr"></div><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="bt sec" data-volta>Voltar</button><button class="bt" id="cmOk" style="background:var(--bad)" disabled>Cancelar contrato</button></div></div>`);
    volta(f);
    const ok = $('#cmOk', f), conf = $('#cmC', f), sem = $('#cmS', f);
    conf.oninput = () => (ok.disabled = conf.value.trim().toUpperCase() !== 'CANCELAR');
    if (sem) sem.onchange = () => ($('#cmV', f).textContent = sem.checked ? brl(0) : brl(p.multa));
    ok.onclick = async () => {
      const r = await acao(ok, () => api('cancelarContrato', { matricula: m, confirmacao: conf.value, motivo: $('#cmM', f).value.trim(), semMulta: !!sem?.checked }));
      if (!r) return;
      f.remove();
      toast(`Contrato cancelado. Termo ${r.termo}${r.multa > 0 ? `, multa de ${brl(r.multa)}${r.fatura?.invoiceUrl ? ' com boleto no Asaas' : ''}` : ''}${r.origem?.ok === false ? '. Atenção: o bloqueio no sistema falhou' : ''}.`);
      depois();
    };
  }
  function modalExcluir(m, p, depois) {
    const f = modal(`<div class="cab"><div><h3>Excluir dados da empresa</h3><p>${esc(p.empresa)} · ${esc(p.sistema)}</p></div><button class="x" aria-label="Fechar">${I('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div>
      <div class="corpo"><div class="ct-aviso">${IC2.alerta}<div><b>Não tem volta.</b> ${p.origem === 'NEXUM_RH' ? 'Apaga funcionários, ponto, folha, documentos, configurações e logins da empresa no NEXUM RH.' : `Pede ao ${esc(p.sistema)} que apague os dados da empresa.`} No Nexum Pay, apaga e-mail, telefone, responsável, senha, cartão salvo e atendimentos.</div></div>
      <div class="s">Ficam guardados, porque a lei manda: faturas, notas fiscais, recibos, contrato, termo de encerramento e registros, com o nome e o CNPJ da empresa. Se o cliente ainda pode pedir uma cópia dos dados (até 90 dias depois do cancelamento), mande a cópia antes.</div>
      <label class="l" style="margin-top:14px">Para confirmar, digite EXCLUIR e o CNPJ (só os números)</label><input class="inp" id="exC" autocomplete="off" placeholder="EXCLUIR 00000000000000">
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="bt sec" data-volta>Voltar</button><button class="bt" id="exOk" style="background:var(--bad)">Excluir dados</button></div></div>`);
    volta(f);
    $('#exOk', f).onclick = async (e) => { const r = await acao(e.currentTarget, () => api('excluirDados', { matricula: m, confirmacao: $('#exC', f).value })); if (!r) return; f.remove(); toast(r.origem?.ok === false ? `Excluído no Nexum Pay. No ${p.sistema}: ${r.origem.erro}` : r.origem?.terminou === false ? 'Exclusão começou. O restante sai nas próximas horas, sozinho.' : 'Dados excluídos.'); depois(); };
  }
  function modalAjustar(m, p, depois) {
    const ct = p.contrato;
    const f = modal(`<div class="cab"><div><h3>Ajustar contrato</h3><p>${esc(p.empresa)} · ${esc(p.sistema)}</p></div><button class="x" aria-label="Fechar">${I('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div>
      <div class="corpo"><p class="s" style="margin-top:0">Use só quando tiver a prova do aceite (por exemplo, um contrato assinado por fora). A multa só pode ser cobrada de quem aceitou um contrato com a cláusula de permanência.</p>
      <label style="display:flex;gap:8px;align-items:center"><input type="radio" name="ajP" value="1" ${ct.permanencia ? 'checked' : ''}> Tem o contrato com permanência de ${ct.meses} meses</label>
      <label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="radio" name="ajP" value="0" ${ct.permanencia ? '' : 'checked'}> Não tem permanência (cancela sem multa)</label>
      <label class="l" style="margin-top:12px">Início do prazo (opcional)</label><input class="inp" type="date" id="ajI" value="${esc(ct.manual ? ct.inicio : '')}">
      <label class="l" style="margin-top:12px">Observação (onde está a prova do aceite)</label><input class="inp" id="ajO" maxlength="160">
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:14px">${ct.manual ? '<button class="bt sec" id="ajL">Voltar à regra automática</button>' : '<span></span>'}<div style="display:flex;gap:8px"><button class="bt sec" data-volta>Voltar</button><button class="bt" id="ajOk">Salvar</button></div></div></div>`);
    volta(f);
    $('#ajOk', f).onclick = async (e) => { const r = await acao(e.currentTarget, () => api('marcarContrato', { matricula: m, permanencia: $('[name=ajP]:checked', f).value === '1', inicio: $('#ajI', f).value, obs: $('#ajO', f).value.trim() }), 'Contrato ajustado.'); if (r) { f.remove(); depois(); } };
    if ($('#ajL', f)) $('#ajL', f).onclick = async (e) => { const r = await acao(e.currentTarget, () => api('marcarContrato', { matricula: m, limpar: true }), 'Voltou à regra automática.'); if (r) { f.remove(); depois(); } };
  }

  // link direto do Painel do Dono do NEXUM RH: /dono/#rh=<código da empresa> abre a ficha dela
  (function () {
    const h = /^#rh=([\w-]{2,80})$/.exec(location.hash || ''); if (!h) return;
    let n = 0; const tentar = async () => {
      if (typeof S === 'undefined' || !S.eu) { if (++n < 40) setTimeout(tentar, 500); return; }
      try { const l = (await api('clientes')).itens, c = l.find((x) => x.origem === 'NEXUM_RH' && x.origemId === decodeURIComponent(h[1])); history.replaceState(null, '', location.pathname + location.search + '#clientes'); if (c) ficha(c.matricula); else toast('Esta empresa ainda não está no NEXUM PAY. Rode a sincronização em Integrações e configurações.'); } catch (e) { toast(e.message); }
    };
    setTimeout(tentar, 800);
  })();

  // ---------------------------------------------------------------- configurações
  const _cfg = pgConfig;
  pgConfig = async function () {
    await _cfg.apply(this, arguments);
    const { config: c } = await api('config'), k = c.cancelamento || {};
    const card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '16px';
    card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="font-size:16px">Cancelamento de contrato</h3><button class="bt peq" id="ccSal">Salvar</button></div>
      <p class="s">A multa vale só para empresas que aceitaram um contrato com a cláusula de permanência: no NEXUM RH, o contrato ${esc(k.versaoRh || '2.0')} aceito no cadastro; na NexumCell e no DATACON, cadastros feitos a partir da data abaixo. As demais cancelam sem multa (ou com a multa do Plano Fidelidade, se aderiram).</p>
      <div class="campos"><div><label class="l">Multa (% das mensalidades que faltam)</label><input class="inp" type="number" min="0" max="100" data-cc="pctMulta" value="${k.pctMulta ?? 100}"></div>
      <div><label class="l">Vencimento do boleto da multa (dias)</label><input class="inp" type="number" min="1" max="30" data-cc="vencimentoDias" value="${k.vencimentoDias ?? 5}"></div>
      <div><label class="l">Teste grátis sem multa (dias)</label><input class="inp" type="number" min="0" max="30" data-cc="testeDias" value="${k.testeDias ?? 7}"></div>
      <div><label class="l">Prazo do contrato (meses)</label><input class="inp" type="number" min="1" max="36" data-cc="permanenciaMeses" value="${k.permanenciaMeses ?? 12}"></div>
      <div><label class="l">Contrato 2.0 da NexumCell e do DATACON vale desde</label><input class="inp" type="date" data-cc="vigencia" value="${esc(k.vigencia || '')}"></div>
      <div><label class="l">E-mail do suporte (aviso de cada cancelamento)</label><input class="inp" type="email" data-cc="suporteEmail" value="${esc(k.suporteEmail || '')}" placeholder="vazio = o seu e-mail"></div></div>`;
    $('#pg').appendChild(card);
    $('#ccSal').onclick = (e) => acao(e.currentTarget, () => api('config', { salvar: { cancelamento: Object.fromEntries($$('[data-cc]').map((x) => [x.dataset.cc, x.type === 'number' ? Number(x.value) : x.value.trim()])) } }), 'Regras do cancelamento salvas.');
  };
})();
