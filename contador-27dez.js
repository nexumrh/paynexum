/* ============================================================ NEXUM PAY · Pacote do contador (27/12/2026)
   Perfil > Pacote do contador: os pagamentos, recibos e notas do ano (ou de um mês) num PDF só, e o e-mail do contador
   com o envio automático todo mês (o pacote do mês anterior, a partir do dia 5). O e-mail depende do Brevo ligado no servidor.
   Precisa do servidor com /saude extrasApp EX-27-dez.
   Para voltar: tirar a linha <script src="contador-27dez.js"> do index.html. */
'use strict';
(function () {
  const NPX = window.NPX; if (!NPX) return;
  const IC = NPX.svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>');
  const IC_MAIL = NPX.svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>');
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  async function chamar(rota, d) {
    if (NPX.teste()) {
      if (rota === 'contador' && d.acao === 'salvar') return { contador: { email: d.email, mensal: !!d.mensal, ultimoEnvio: '', emailLigado: true } };
      if (rota === 'contador' && d.acao === 'enviar') throw new Error('No modo de teste nada é enviado. Com uma matrícula real o PDF vai para o e-mail do contador.');
      if (rota === 'contador') return { contador: { email: '', mensal: false, ultimoEnvio: '', emailLigado: true } };
      throw new Error('No modo de teste o PDF não é gerado. Com uma matrícula real ele sai com os pagamentos, recibos e notas.');
    }
    return api(rota, d);
  }
  NPX.secao({ k: 'contador', nome: 'Pacote do contador', ic: IC, desenhar: async (el) => {
    const ano = Number(hoje().slice(0, 4)), mesAtual = hoje().slice(0, 7), emps = (S.dados.empresas || []).filter((e) => e.liberado);
    const meses = []; for (let i = 0; i < 14; i++) { const d = new Date(Date.UTC(ano, Number(mesAtual.slice(5)) - 1 - i, 1)); meses.push(d.toISOString().slice(0, 7)); }
    el.innerHTML = `<div class="card pv-bloco npx-card"><h3>${IC}Pacote do contador</h3><p class="s">Os pagamentos, os recibos e as notas fiscais num arquivo só (PDF), para mandar ao contador. Primeiro vem o resumo com o total; depois, o recibo e a nota de cada pagamento.</p><div id="ctMsg"></div>
      <div class="npx-linha"><select class="npx-sel" id="ctPer"><option value="a${ano}">Ano de ${ano}</option><option value="a${ano - 1}">Ano de ${ano - 1}</option>${meses.map((m) => `<option value="m${m}">${MES[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}</option>`).join('')}</select>
        ${emps.length > 1 ? `<select class="npx-sel" id="ctEmp"><option value="">Todos os sistemas</option>${emps.map((e) => `<option value="${esc(e.matricula)}">${esc(e.sistema)}</option>`).join('')}</select>` : ''}
        <button class="bt" id="ctBaixar">${I.baixar} Baixar o PDF</button></div></div>
      <div class="card pv-bloco npx-card"><h3>${IC_MAIL}E-mail do contador</h3><p class="s">Cadastre o e-mail do contador para mandar o pacote por aqui e, se quiser, receber todo mês o pacote do mês anterior (a partir do dia 5).</p><div id="ctMsg2"><div class="s">Carregando…</div></div>
      <form id="ctForm" autocomplete="off" hidden><label class="campo">${IC_MAIL}<input id="ctEmail" type="email" placeholder="contador@escritorio.com.br" maxlength="120"></label>
        <label style="display:flex;gap:10px;align-items:center;margin:6px 0 12px;font-size:14px"><input type="checkbox" id="ctMensal"> Mandar todo mês, sozinho, o pacote do mês anterior</label>
        <div class="npx-linha"><button class="bt" id="ctSalvar">Salvar</button><button class="bt sec" type="button" id="ctEnviar">${IC_MAIL} Mandar o período escolhido agora</button></div></form></div>`;
    const periodo = () => { const v = $('#ctPer').value; return v[0] === 'a' ? { ano: Number(v.slice(1)) } : { mes: v.slice(1) }; };
    const alvo = () => ($('#ctEmp') ? $('#ctEmp').value : '') || undefined;
    $('#ctBaixar').onclick = async (ev) => {
      const b = ev.currentTarget, t = b.innerHTML; b.disabled = true; b.textContent = 'Montando o PDF…'; $('#ctMsg').innerHTML = '';
      try { const r = await chamar('contadorPacote', { ...periodo(), matricula: alvo() }); if (!r.pagamentos) $('#ctMsg').innerHTML = '<div class="msg">Nenhum pagamento confirmado neste período. O PDF sai só com o resumo.</div>'; baixarB64(r.base64, r.nome); toast(`PDF com ${r.pagamentos} pagamento${r.pagamentos === 1 ? '' : 's'} baixado.`); }
      catch (e) { $('#ctMsg').innerHTML = `<div class="msg">${esc(NPX.erroRota(e))}</div>`; }
      b.disabled = false; b.innerHTML = t;
    };
    let ct;
    const mostrar = () => {
      $('#ctForm').hidden = false; $('#ctEmail').value = ct.email || ''; $('#ctMensal').checked = !!ct.mensal;
      $('#ctMsg2').innerHTML = (!ct.emailLigado ? '<div class="aviso">' + I.relogio + '<span>O envio por e-mail ainda está sendo ligado pela NEXUM. Você já pode salvar o e-mail; até lá, baixe o PDF e mande ao contador.</span></div>' : '')
        + (ct.ultimoEnvio ? `<p class="dica">Último envio automático: ${MES[Number(ct.ultimoEnvio.slice(5)) - 1]} de ${ct.ultimoEnvio.slice(0, 4)}.</p>` : '') + (ct.ultimoErro ? `<div class="msg">O último envio não foi: ${esc(ct.ultimoErro)}</div>` : '');
    };
    try { ct = (await chamar('contador', {})).contador; mostrar(); } catch (e) { $('#ctMsg2').innerHTML = `<div class="msg">${esc(NPX.erroRota(e))}</div>`; return; }
    $('#ctForm').onsubmit = async (ev) => {
      ev.preventDefault(); const b = $('#ctSalvar'); b.disabled = true;
      try { ct = (await chamar('contador', { acao: 'salvar', email: $('#ctEmail').value.trim(), mensal: $('#ctMensal').checked })).contador; mostrar(); toast(ct.email ? 'E-mail do contador salvo.' : 'E-mail do contador apagado.'); }
      catch (e) { $('#ctMsg2').innerHTML = `<div class="msg">${esc(NPX.erroRota(e))}</div>`; }
      b.disabled = false;
    };
    $('#ctEnviar').onclick = async (ev) => {
      const b = ev.currentTarget, t = b.innerHTML;
      if (!ct.email) { toast('Salve o e-mail do contador primeiro.'); return; }
      if (!confirm(`Mandar o pacote (${$('#ctPer').selectedOptions[0].textContent.toLowerCase()}) para ${ct.email}?`)) return;
      b.disabled = true; b.textContent = 'Mandando…';
      try { const r = await chamar('contador', { acao: 'enviar', ...periodo(), matricula: alvo() }); toast(`Pacote com ${r.pagamentos} pagamento${r.pagamentos === 1 ? '' : 's'} mandado para ${r.para}.`); }
      catch (e) { toast(NPX.erroRota(e)); }
      b.disabled = false; b.innerHTML = t;
    };
  } });
})();
