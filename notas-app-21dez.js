/* ============================================================ NEXUM PAY · nota de serviço no app do cliente (21/12/2026)
   - Toda parcela paga tem a nota de serviço no modelo de formulário, com a logo do sistema (NEXUM RH, NexumCell ou DATACON).
     Com o número da NFS-e registrado, é a nota fiscal; sem o número, é o demonstrativo do serviço, sem valor fiscal.
   - Faturas > Notas fiscais mostra todas as parcelas pagas e, embaixo, as notas que a NEXUM registrou no Painel do Dono do NEXUM RH.
   Para voltar como era: tirar a linha <script src="notas-app-21dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof blocoNota !== 'function' || typeof abrirFatura !== 'function' || typeof pgFaturas !== 'function') return;
  const teste = () => typeof TOKEN_TESTE !== 'undefined' && S.token === TOKEN_TESTE;
  const IC = {
    doc: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 12.5h7M8.5 16h7M8.5 9h3"/></svg>',
    selo: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m8.8 12.2 2.2 2.2 4.3-4.6"/></svg>',
    link: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
  };
  const st = document.createElement('style');
  st.id = 'notas-app-21dez';
  st.textContent = `
.ns-box{display:flex;flex-direction:column;gap:12px;margin-top:12px;padding:14px;border-radius:16px;background:var(--sup2,#0B1A44);border:1px solid var(--borda,#1E3570)}
.ns-top{display:flex;gap:12px;align-items:flex-start}
.ns-top .ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;flex:none;background:var(--azulSu,#13306E);color:var(--azulTx,#9DB7F5)}
.ns-top .ic.ok{background:var(--okBg,#0F3A24);color:var(--okTx,#86EFAC)}
.ns-top .ic .ico{width:20px;height:20px}
.ns-top b{display:block;font-size:14.5px}.ns-top small{display:block;color:var(--mut,#94A3B8);font-size:12.5px;line-height:1.45;margin-top:2px}
.ns-tag{display:inline-block;margin-top:6px;font-size:11px;font-weight:700;letter-spacing:.03em;padding:3px 8px;border-radius:999px;background:#FEF3C7;color:#92400E}
.ns-tag.ok{background:#DCFCE7;color:#166534}
.ns-bts{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ns-bts.um{grid-template-columns:1fr}
.ns-bts .bt{justify-content:center}
.ns-sec{margin-top:16px}.ns-sec h3{font-size:15px;margin:0 0 4px}.ns-sec p.s{color:var(--mut,#94A3B8);font-size:12.5px;margin:0 0 10px}
.ns-it{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--borda,#1E3570)}.ns-it:first-of-type{border-top:0}
.ns-it .ic{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;flex:none;background:var(--okBg,#0F3A24);color:var(--okTx,#86EFAC)}.ns-it .ic .ico{width:18px;height:18px}
.ns-it .m{flex:1;min-width:0}.ns-it .m b{display:block;font-size:14px}.ns-it .m small{display:block;color:var(--mut,#94A3B8);font-size:12px}
.ns-it .v{font-weight:700;white-space:nowrap;margin-right:4px}
.ns-it .acoes{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
@media (max-width:560px){.ns-bts{grid-template-columns:1fr}.ns-it{flex-wrap:wrap}.ns-it .acoes{width:100%;justify-content:stretch}.ns-it .acoes .bt{flex:1}}
`;
  document.head.appendChild(st);

  /* ---------- caixa da nota na fatura paga ---------- */
  blocoNota = function (f) {
    if (!f || f.situacao !== 'PAGA') return '';
    const n = f.nfse, oficial = n && n.situacao === 'AUTORIZADA', emEmissao = n && n.situacao === 'EMISSAO';
    const titulo = oficial ? `Nota fiscal de serviço${n.numero ? ' nº ' + esc(n.numero) : ''}` : 'Demonstrativo do serviço';
    const texto = oficial ? `${n.emitidaEm ? 'Emitida em ' + new Date(n.emitidaEm).toLocaleDateString('pt-BR') + '. ' : ''}Baixe a nota oficial ou a mesma nota no modelo ${esc(sisDe(f))}.`
      : emEmissao ? 'A NFS-e oficial está em emissão e aparece aqui assim que sair. Enquanto isso, o demonstrativo mostra o serviço pago.'
      : 'Mostra o serviço pago, com a logo do sistema. A NFS-e oficial é emitida pela prefeitura e aparece aqui quando for registrada.';
    return `<div class="ns-box"><div class="ns-top"><span class="ic${oficial ? ' ok' : ''}">${oficial ? IC.selo : IC.doc}</span><div><b>${titulo}</b><small>${texto}</small>
      <span class="ns-tag${oficial ? ' ok' : ''}">${oficial ? 'Nota fiscal oficial' : 'Sem valor fiscal'}</span></div></div>
      <div class="ns-bts${oficial ? '' : ' um'}">${oficial ? `<button class="bt peq" id="nfv">${I.baixar} Nota oficial</button>` : ''}<button class="bt ${oficial ? 'sec ' : ''}peq" id="nfm">${I.baixar} ${oficial ? 'Modelo ' + esc(sisDe(f)) : 'Baixar o demonstrativo'}</button></div></div>`;
  };
  async function baixarModelo(f, b) {
    const t = b.innerHTML; b.disabled = true; b.textContent = 'Gerando…';
    try {
      if (teste()) throw new Error('No modo de teste a nota de serviço não é gerada. Com uma matrícula real ela sai em PDF depois do pagamento.');
      const r = await api('notaServico', { id: f.id }); baixarB64(r.base64, r.nome);
    } catch (e) { toast(e.message); }
    b.disabled = false; b.innerHTML = t;
  }
  const _abrirFatura = abrirFatura;
  abrirFatura = async function (f) {
    const v = await _abrirFatura.apply(this, arguments);
    if (f && f.situacao === 'PAGA') { const m = [...document.querySelectorAll('.fundo-m')].pop(), b = m && m.querySelector('#nfm'); if (b) b.onclick = (e) => baixarModelo(f, e.currentTarget); }
    return v;
  };

  /* ---------- Faturas > Notas fiscais ---------- */
  let painel = null;
  async function notasPainel() {
    if (teste()) return [{ id: 'teste1', matricula: MAT_TESTE, empresaNome: 'Empresa de Teste', sistema: 'NEXUM RH', numero: '2026000777', codigo: 'XK9-22', valor: 189, competencia: '08/12/2026 a 07/01/2027', emitidaEm: new Date(Date.now() - 11 * 864e5).toISOString(), temPdf: false, temLink: true }];
    if (!painel) painel = api('notasPainel', {}).then((r) => r.itens || []).catch(() => []);
    return painel;
  }
  const _pgFaturas = pgFaturas;
  pgFaturas = function () {
    const v = _pgFaturas.apply(this, arguments);
    if (S.vista === 'carne' || S.seg !== 'notas') return v;
    const fs = S.dados.faturas.filter((f) => f.situacao === 'PAGA' && (!S.emp || f.matricula === S.emp)).sort((a, b) => String(b.pagoData).localeCompare(String(a.pagoData)));
    const bt = $('#pg [data-seg="notas"]'); if (bt) bt.innerHTML = `Notas fiscais${fs.length ? ` <span style="opacity:.7">${fs.length}</span>` : ''}`;
    const lista = $('#pg .card.lista');
    if (lista) { lista.innerHTML = fs.map(linhaFat).join('') || '<div class="vazio">Nenhuma parcela paga ainda. A nota de serviço aparece aqui assim que a parcela é paga.</div>'; ligarFaturas(lista); }
    const seg = S.emp;
    notasPainel().then((l) => {
      if (S.aba !== 'faturas' || S.seg !== 'notas' || S.emp !== seg || $('#pg .ns-sec')) return;
      const vis = l.filter((n) => !S.emp || n.matricula === S.emp); if (!vis.length) return;
      $('#pg').insertAdjacentHTML('beforeend', `<div class="card ns-sec"><h3>Notas fiscais registradas pela NEXUM</h3><p class="s">Notas de serviço (NFS-e) da assinatura do NEXUM RH, emitidas na prefeitura.</p>
        ${vis.map((n) => `<div class="ns-it"><span class="ic">${IC.selo}</span><span class="m"><b>NFS-e nº ${esc(n.numero)}</b><small>${n.emitidaEm ? 'Emitida em ' + new Date(n.emitidaEm).toLocaleDateString('pt-BR') : ''}${n.competencia ? ' · ' + esc(n.competencia) : ''}${multi() ? ' · ' + esc(n.sistema) : ''}</small></span><span class="v">${brl(n.valor)}</span>
          <span class="acoes">${n.temPdf || n.temLink ? `<button class="bt peq" data-npo="${esc(n.id)}">${n.temPdf ? I.baixar + ' PDF' : IC.link + ' Nota oficial'}</button>` : ''}<button class="bt sec peq" data-npm="${esc(n.id)}">${I.baixar} Modelo NEXUM</button></span></div>`).join('')}</div>`);
      const abrir = async (b, id, modelo) => {
        const t = b.innerHTML; b.disabled = true; b.textContent = 'Abrindo…';
        try { if (teste()) throw new Error('No modo de teste a nota não é aberta. Com uma matrícula real ela abre aqui.'); const r = await api('notaPainel', { id, modelo }); if (r.base64) baixarB64(r.base64, r.nome); else if (r.url) window.open(r.url, '_blank', 'noopener'); }
        catch (e) { toast(e.message); }
        b.disabled = false; b.innerHTML = t;
      };
      $$('#pg [data-npo]').forEach((b) => (b.onclick = () => abrir(b, b.dataset.npo, false)));
      $$('#pg [data-npm]').forEach((b) => (b.onclick = () => abrir(b, b.dataset.npm, true)));
    });
    return v;
  };
})();
