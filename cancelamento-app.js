/* NEXUM PAY · app do cliente · Cancelar contrato (20/12/2026)
   No Perfil: "Cancelar contrato" mostra a multa de hoje (quando o contrato tem prazo mínimo), pede o motivo e a palavra CANCELAR.
   Ao confirmar, o Nexum Pay manda o termo e o boleto por e-mail e encerra os acessos. O link pay.nexumdp.com.br/#cancelar abre direto aqui
   (é o botão "Cancelar contrato" do NEXUM RH, da NexumCell e do DATACON). Para tirar, apague a linha do script dele no index.html. */
(function () {
  'use strict';
  if (typeof pgPerfil !== 'function' || typeof folha !== 'function') return;
  const dMes = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
  const IX = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/></svg>';
  const IA = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>';
  const teste = () => typeof ehTeste === 'function' && ehTeste();
  const exemplo = () => ({ previa: { matricula: S.dados.cliente.matricula, empresa: S.dados.cliente.nome, sistema: S.dados.cliente.sistema, mensal: S.dados.cliente.valorMensal || 99.9, multa: 1098.9, tipo: 'PERMANENCIA', mesesRestantes: 11, diasRestantes: 330, mesesRestantes: 11, vencimentoMulta: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10),
    contrato: { permanencia: true, meses: 12, inicio: '2026-11-15', fim: '2027-11-14' }, explicacao: 'Exemplo: fidelidade de 12 meses, de 15/11/2026 a 14/11/2027. Faltam 11 mensalidades: R$ 99,90 x 11 = R$ 1.098,90.' }, empresas: [] });

  const _perfil = pgPerfil;
  pgPerfil = function () {
    _perfil.apply(this, arguments);
    if (!S.dados?.liberado || (S.perfilSec && S.perfilSec !== 'empresa')) return;
    const c = S.dados.cliente, card = document.createElement('div');
    card.className = 'card'; card.style.marginTop = '16px';
    card.innerHTML = `<h3 style="margin-bottom:6px">Contrato</h3><p class="dica" style="margin:0 0 12px">Contrato de uso do ${esc(c.sistema)}. Para encerrar, veja antes se há multa das mensalidades que faltam da fidelidade.</p>
      <button class="bt sec" id="canAbrir" style="color:#FCA5A5;border-color:#7F1D1D">${IX} Cancelar contrato</button>`;
    const ult = [...document.querySelectorAll('#pg .pv-bloco')].pop();
    if (ult) { card.className = 'card pv-bloco'; card.style.marginTop = ''; ult.after(card); } else $('#pg').appendChild(card);
    $('#canAbrir').onclick = () => abrirCancelamento();
  };

  async function abrirCancelamento(mat) {
    const m = folha(`<div class="cab"><div><h3>Cancelar contrato</h3><p>Confira antes de confirmar.</p></div><button class="x" aria-label="Fechar">${I.xis}</button></div><div class="corpo" id="canC"><div class="giro"></div></div>`);
    $$('.x', m).forEach((b) => (b.onclick = () => m.remove()));
    let r;
    try { r = teste() ? exemplo() : await api('cancelamento', { matricula: mat || S.dados.cliente.matricula }); } catch (e) { $('#canC', m).innerHTML = `<div class="msg">${esc(e.message)}</div>`; return; }
    const p = r.previa, outras = (r.empresas || []).filter((x) => x.matricula !== p.matricula);
    $('#canC', m).innerHTML = `${outras.length ? `<div class="seg" style="margin-bottom:14px">${(r.empresas || []).map((x) => `<button class="${x.matricula === p.matricula ? 'on' : ''}" data-canm="${esc(x.matricula)}">${esc(x.sistema)}</button>`).join('')}</div>` : ''}
      <div class="card" style="padding:16px;margin-bottom:14px;${p.multa > 0 ? 'border-color:#7F1D1D' : ''}"><small style="color:var(--mut)">${esc(p.sistema)} · ${esc(p.empresa)}</small>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:6px"><b>${p.multa > 0 ? 'Multa por encerramento antecipado' : 'Sem multa'}</b><b style="font:700 24px Poppins;color:${p.multa > 0 ? '#FCA5A5' : '#86EFAC'}">${p.multa > 0 ? brl(p.multa) : 'R$ 0,00'}</b></div>
        <p class="dica" style="margin:8px 0 0">${esc(p.explicacao)}</p></div>
      <div class="dica" style="margin:0 0 6px">Ao confirmar:</div>
      <ul style="margin:0 0 14px;padding-left:18px;color:var(--mut);font-size:13.5px;line-height:1.6"><li>o acesso ao ${esc(p.sistema)} e ao Nexum Pay desta empresa é encerrado na hora;</li>${p.multa > 0 ? `<li>o boleto da multa chega no e-mail da empresa, com vencimento em ${dMes(p.vencimentoMulta)};</li>` : ''}<li>o termo de encerramento em PDF chega no mesmo e-mail;</li><li>mensalidades já vencidas continuam devidas.</li></ul>
      <label class="dica" style="display:block;margin:0 0 6px 4px">Por que está cancelando? (opcional)</label>
      <label class="campo"><input id="canMot" maxlength="300" placeholder="Conte para a gente"></label>
      <label class="dica" style="display:block;margin:0 0 6px 4px">Para confirmar, digite CANCELAR</label>
      <label class="campo">${IA}<input id="canConf" autocomplete="off" placeholder="CANCELAR"></label>
      <div id="canErr"></div>
      <button class="bt bloco" id="canOk" disabled style="background:linear-gradient(90deg,#DC2626,#B91C1C);box-shadow:none">Cancelar contrato</button>
      <button class="bt sec bloco" id="canVolta" style="margin-top:10px">Voltar</button>`;
    $$('[data-canm]', m).forEach((b) => (b.onclick = () => { m.remove(); abrirCancelamento(b.dataset.canm); }));
    const ok = $('#canOk', m), conf = $('#canConf', m);
    conf.oninput = () => (ok.disabled = conf.value.trim().toUpperCase() !== 'CANCELAR');
    $('#canVolta', m).onclick = () => m.remove();
    ok.onclick = async () => {
      ok.disabled = true; ok.textContent = 'Cancelando…';
      try {
        if (teste()) throw new Error('No modo de teste o contrato não é cancelado. Com uma matrícula real, o termo e o boleto vão por e-mail.');
        const x = await api('cancelamento', { acao: 'cancelar', matricula: p.matricula, confirmacao: conf.value, motivo: $('#canMot', m).value.trim() });
        $('#canC', m).innerHTML = `<div class="msg ok">Contrato cancelado. Enviamos para o e-mail da empresa o termo de encerramento${x.multa > 0 ? ' e o boleto da multa' : ''}.</div>
          ${x.fatura?.invoiceUrl ? `<a class="bt bloco" href="${esc(x.fatura.invoiceUrl)}" target="_blank" rel="noopener">Pagar a multa agora</a>` : ''}<button class="bt sec bloco" id="canFim" style="margin-top:10px">Sair</button>`;
        $('#canFim', m).onclick = () => { m.remove(); sair(); };
      } catch (e) { $('#canErr', m).innerHTML = `<div class="msg">${esc(e.message)}</div>`; ok.disabled = false; ok.textContent = 'Cancelar contrato'; }
    };
  }
  window.abrirCancelamento = abrirCancelamento;

  // link direto: pay.nexumdp.com.br/#cancelar (depois de entrar, abre o Perfil e o cancelamento).
  // Este arquivo carrega depois do app-visual-20dez.js, para valer também no visual novo.
  if (location.hash === '#cancelar') sessionStorage.setItem('npay:cancelar', '1');
  const _render = render;
  render = function () {
    _render.apply(this, arguments);
    if (sessionStorage.getItem('npay:cancelar') && S.dados?.liberado) {
      sessionStorage.removeItem('npay:cancelar'); history.replaceState(null, '', location.pathname + location.search);
      S.aba = 'perfil'; _render.apply(this, arguments); abrirCancelamento();
    }
  };
})();
