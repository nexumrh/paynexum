/* ============================================================ NEXUM PAY · chat de suporte do app (27/12/2026)
   - Anexar foto ou print (ou PDF pequeno) no chat: comprovante, boleto ou print do erro. A foto é reduzida no celular antes de ir.
   - Horário de atendimento visível; fora do horário o chat avisa quando a equipe volta.
   - Posição na fila: "Você é o 2º da fila · cerca de 10 minutos".
   - A assistente manda na conversa o PIX copia e cola, o boleto, o recibo, a nota e o carnê (botões embaixo da resposta)
     e abre o pedido para a equipe (Solution) quando o assunto é dela (acordo, plano, vencimento, dados, comprovante).
   - Visto: o cliente vê quando a equipe leu a mensagem.
   Sem botão "Falar com atendente": a equipe entra quando a assistente não entende ou no 3º pedido (regra de 20/12).
   Precisa do servidor com /saude extrasApp EX-27-dez (sem ele, o chat funciona como antes e o clipe avisa).
   Para voltar: tirar a linha <script src="suporte-chat-27dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof pgSuporte !== 'function' || typeof bolhas !== 'function' || typeof desenharChat !== 'function') return;
  const teste = () => typeof TOKEN_TESTE !== 'undefined' && S.token === TOKEN_TESTE;
  const svg = (d, w = 18) => `<svg class="ico" viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    clip: svg('<path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/>', 20),
    visto: svg('<path d="m2 12.5 4 4L14 8.5"/><path d="m10 16.5 1 0L19 8.5"/>', 15),
    foto: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 8"/>'),
    pdf: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    fila: svg('<circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M2.5 20c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5M14 20c.4-2.4 1.7-3.8 3.5-3.8S20.6 17.6 21 20"/>'),
    lua: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  };
  const st = document.createElement('style');
  st.textContent = `
.sx-clip{width:42px;height:42px;flex:none;border-radius:12px;border:1px solid var(--borda,#1E3570);background:transparent;color:var(--mut,#94A3B8);display:grid;place-items:center;cursor:pointer;align-self:flex-end}
.sx-clip:hover{color:var(--azul,#2E8BFF);border-color:var(--azul,#2E8BFF)}.sx-clip[disabled]{opacity:.5}
.sx-faixa{display:flex;gap:10px;align-items:center;margin:0 14px 6px;padding:10px 12px;border-radius:12px;font-size:13px;background:#1F7BFF1F;border:1px solid #1F7BFF55;color:var(--txt,#E2E8F0)}
.sx-faixa .ico{flex:none;color:#8EC2FF}.sx-faixa.fora{background:#F59E0B1A;border-color:#F59E0B55}.sx-faixa.fora .ico{color:#FBBF24}
.b .sx-anx{display:flex;align-items:center;gap:10px;margin:2px 0 6px;padding:8px 10px;border-radius:10px;background:#00000026;border:0;color:inherit;font:inherit;cursor:pointer;text-align:left;max-width:100%}
.b .sx-anx img{width:120px;max-height:120px;object-fit:cover;border-radius:8px;display:block}.b .sx-anx span{font-size:12.5px;opacity:.9;word-break:break-all}
.sx-visto{display:inline-flex;align-items:center;gap:3px;margin-left:6px;color:#7DD3FC}.sx-visto .ico{width:15px;height:15px}
.sx-acs{display:flex;flex-direction:column;gap:6px;margin:6px 0 2px 34px;max-width:min(520px,92%)}
.sx-ac{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:10px 12px;border-radius:12px;background:var(--sup2,#0C1D48);border:1px solid var(--borda,#1E3570)}
.sx-ac .m{flex:1;min-width:150px}.sx-ac .m b{display:block;font-size:13.5px}.sx-ac .m small{font-size:12px;color:var(--mut)}
.sx-ac button{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:10px;border:1px solid var(--borda2,#2A4A92);background:transparent;color:var(--txt,#E2E8F0);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.sx-ac button.p{background:var(--azul,#1663F0);border-color:var(--azul,#1663F0);color:#fff}.sx-ac button[disabled]{opacity:.6}
.sx-ver img{max-width:100%;border-radius:12px;display:block;margin:0 auto}
html.pv.claro .b .sx-anx{background:#0B153014}html.pv.claro .sx-faixa{color:#0B1530}html.pv.claro .sx-visto{color:#0369A1}.b.cli .sx-visto,html.pv.claro .b.cli .sx-visto{color:#E0F2FE;opacity:1}`;
  document.head.appendChild(st);

  /* ---------- estado do atendimento (horário, fila) vindo do servidor ---------- */
  S.atend = null;
  const ANX = new Map(); // miniaturas já baixadas (id -> dataURL)
  const TESTE_ANX = new Map(); let nTeste = 0;
  const _api = api;
  api = async function (rota, d = {}) {
    if (teste() && (rota === 'suporte' || rota === 'suporteAnexo')) {
      if (rota === 'suporteAnexo') { const a = TESTE_ANX.get(d.id); if (!a) throw new Error('Arquivo não encontrado.'); return a; }
      if (d.acao === 'anexo') {
        const ch = testeChat(), id = 'teste' + (++nTeste); TESTE_ANX.set(id, { nome: d.nome, tipo: d.tipo, base64: d.base64 });
        ch.msgs.push({ de: 'cliente', t: d.texto || (d.tipo === 'application/pdf' ? 'Enviei um arquivo PDF.' : 'Enviei uma foto.'), em: Date.now(), anexo: { id, nome: d.nome, tipo: d.tipo } }, { de: 'bot', t: 'Recebi o arquivo (modo de teste). Com uma matrícula real ele vai para a equipe NEXUM conferir.', em: Date.now() });
        await new Promise((r) => setTimeout(r, 300));
        return { chamado: JSON.parse(JSON.stringify(ch)), menu: MENU_TESTE, atendimento: { aberto: true, horario: 'seg a sex, 8h às 18h', volta: '', fila: null } };
      }
      const r = await _api(rota, d);
      if (r && r.chamado) r.atendimento = { aberto: true, horario: 'seg a sex, 8h às 18h', volta: '', fila: r.chamado.status === 'FILA' ? { posicao: 2, total: 3, minutos: 10 } : null };
      return r;
    }
    const r = await _api(rota, d);
    if (rota === 'suporte' && r && d.acao !== 'historico' && d.acao !== 'ver') {
      const antes = JSON.stringify([S.atend, S.chat?.lidoEquipeEm || 0]);
      if (r.atendimento) S.atend = r.atendimento;
      // o servidor de antes não manda o horário: o chat continua como era
      if (r.chamado && S.chat && r.chamado.id === S.chat.id && r.chamado.msgs?.length === S.chat.msgs?.length && (r.chamado.lidoEquipeEm || 0) !== (S.chat.lidoEquipeEm || 0)) S.chat.lidoEquipeEm = r.chamado.lidoEquipeEm;
      if (antes !== JSON.stringify([S.atend, S.chat?.lidoEquipeEm || 0]) && !d.acao && S.aba === 'suporte' && $('#msgs') && !S.enviando) setTimeout(() => { try { desenharChat(); } catch (e) { } }, 0);
    }
    return r;
  };

  /* ---------- bolhas: anexo, visto e botões das respostas ---------- */
  function acoesHtml(l) {
    return `<div class="sx-acs">${l.map((a, i) => {
      const bt = a.tipo === 'pagar' ? `<button class="p" data-sxa="pix" data-sxi="${esc(a.id)}">${I.pix} PIX copia e cola</button><button data-sxa="pagar" data-sxi="${esc(a.id)}">${I.boleto} Boleto ou cartão</button>`
        : a.tipo === 'recibo' ? `<button class="p" data-sxa="recibo" data-sxi="${esc(a.id)}">${I.baixar} Baixar o recibo</button>`
        : a.tipo === 'nota' ? `<button class="p" data-sxa="nota" data-sxi="${esc(a.id)}">${I.nota} Abrir a nota</button>`
        : a.tipo === 'carne' ? `<button class="p" data-sxa="carne">${I.carne} Abrir o carnê</button>` : '';
      return bt ? `<div class="sx-ac" data-k="${i}"><span class="m"><b>${esc(a.rotulo || '')}</b>${a.det ? `<small>${esc(a.det)}</small>` : ''}</span>${bt}</div>` : '';
    }).join('')}</div>`;
  }
  function anexoHtml(a) {
    const img = /^image\//.test(a.tipo), mini = ANX.get(a.id);
    return `<button type="button" class="sx-anx" data-sxv="${esc(a.id)}" data-sxt="${esc(a.tipo)}" data-sxn="${esc(a.nome || '')}">${img && mini ? `<img src="${mini}" alt="Foto enviada">` : img ? IC.foto : IC.pdf}<span>${img ? (mini ? '' : 'Ver a foto') : esc(a.nome || 'Arquivo PDF')}</span></button>`;
  }
  bolhas = function (msgs) {
    let dia = '', ant = '';
    const lido = S.chat?.lidoEquipeEm || 0;
    return msgs.map((m) => {
      const dd = diaMsg(m.em), sep = dd !== dia ? `<div class="dia"><span>${dd}</span></div>` : ''; if (sep) { dia = dd; ant = ''; }
      const de = m.de === 'cliente' ? 'cli' : m.de, novo = ant !== de + (m.por || ''); ant = de + (m.por || '');
      if (m.digitando) return `${sep}<div class="lin bot"><span class="mini">${I.robo}</span><div class="b bot dig"><i></i><i></i><i></i></div></div>`;
      const quem = de === 'equipe' ? `${esc(m.por || 'Equipe')} · Equipe NEXUM` : de === 'bot' ? 'BIA · Assistente NEXUM PAY' : '';
      const visto = de === 'cli' && lido && m.em <= lido ? `<span class="sx-visto" title="A equipe leu">${IC.visto}Visto</span>` : '';
      const enviando = m.enviando ? ' · enviando…' : '';
      return `${sep}<div class="lin ${de} ${novo ? '' : 'seq'}">${de !== 'cli' ? `<span class="mini ${de}">${novo ? (de === 'equipe' ? I.fone : I.robo) : ''}</span>` : ''}<div class="b ${de}">${novo && quem ? `<div class="quem">${quem}</div>` : ''}${m.anexo ? anexoHtml(m.anexo) : ''}${esc(de === 'bot' ? String(m.t == null ? '' : m.t).replace('Sou a assistente do Nexum Pay', 'Sou a BIA, assistente do NEXUM PAY') : m.t)}<small>${horaMsg(m.em)}${enviando}${visto}</small></div></div>${de === 'bot' && m.acoes?.length ? acoesHtml(m.acoes) : ''}`;
    }).join('');
  };

  /* ---------- faixa de horário / fila ---------- */
  function faixa() {
    const ch = S.chat, a = S.atend; if (!ch || !a || !$('#msgs')) return;
    let el = $('#sxFaixa'), html = '', cl = '';
    if (ch.status === 'FILA') {
      if (!a.aberto) { cl = 'fora'; html = `${IC.lua}<span>Estamos fora do horário de atendimento (${esc(a.horario)}). A equipe volta ${esc(a.volta || 'no próximo dia útil')} e responde por aqui.</span>`; }
      else if (a.fila) html = `${IC.fila}<span>Você é o <b>${a.fila.posicao}º da fila</b> · cerca de ${a.fila.minutos} minutos. A resposta chega por aqui.</span>`;
    }
    if (!html) { el?.remove(); } else { if (!el) { $('#msgs').insertAdjacentHTML('beforebegin', '<div id="sxFaixa" class="sx-faixa" role="status"></div>'); el = $('#sxFaixa'); } el.className = 'sx-faixa ' + cl; el.innerHTML = html; }
    const s = $('#chs');
    if (s) {
      if (ch.status === 'BOT') s.textContent = `BIA on-line 24 horas · equipe ${a.horario}`;
      else if (ch.status === 'FILA') s.textContent = !a.aberto ? `Fora do horário · a equipe volta ${a.volta || 'no próximo dia útil'}` : a.fila ? `Você é o ${a.fila.posicao}º da fila · cerca de ${a.fila.minutos} min` : 'Aguardando um atendente da equipe NEXUM';
    }
    const hor = $('.pv-hor'); if (hor) { const b = hor.querySelectorAll('b')[1]; if (b) b.textContent = a.horario.charAt(0).toUpperCase() + a.horario.slice(1); }
  }

  /* ---------- ações das bolhas ---------- */
  const fat = (id) => (S.dados?.faturas || []).find((f) => f.id === id);
  async function acao(b) {
    const tipo = b.dataset.sxa, id = b.dataset.sxi, t = b.innerHTML; b.disabled = true;
    try {
      if (tipo === 'carne') { S.aba = 'carne'; render(); return; }
      if (tipo === 'pagar') { const f = fat(id); if (f) abrirFatura(f); else toast('Abra a fatura em Faturas.'); return; }
      if (tipo === 'pix') {
        let f = fat(id), pix = f?.asaas?.pixCopiaCola;
        if (!pix) { b.textContent = 'Gerando o PIX…'; const r = await api('pagar', { id }); pix = r.fatura?.asaas?.pixCopiaCola; if (f && r.fatura) Object.assign(f, r.fatura); }
        if (pix) await copiar(pix, 'Código PIX copiado! Cole no app do seu banco.'); else toast('O PIX desta fatura ainda não está pronto. Toque em "Boleto ou cartão".');
        return;
      }
      if (tipo === 'recibo') { b.textContent = 'Gerando…'; const r = await api('recibo', { id }); baixarB64(r.base64, r.nome); return; }
      if (tipo === 'nota') {
        b.textContent = 'Abrindo…'; let r;
        try { r = await api('nota', { id }); } catch (e) { r = await api('notaServico', { id }); }
        if (r.base64) baixarB64(r.base64, r.nome || 'Nota-fiscal.pdf'); else if (r.url && /^https:\/\//.test(r.url)) window.open(r.url, '_blank', 'noopener'); else toast('A nota ainda está sendo emitida.');
      }
    } catch (e) { toast(e.message); } finally { b.disabled = false; b.innerHTML = t; }
  }
  async function verAnexo(b) {
    const id = b.dataset.sxv, tipo = b.dataset.sxt;
    try {
      const r = await api('suporteAnexo', { acao: 'ver', id });
      if (/^image\//.test(r.tipo)) {
        const url = `data:${r.tipo};base64,${r.base64}`; ANX.set(id, url);
        const m = folha(`<div class="cab"><div><h3>Foto enviada</h3><p>${esc(r.nome || '')}</p></div><button class="x" aria-label="Fechar">${I.xis}</button></div><div class="corpo sx-ver"><img src="${url}" alt="Foto enviada"></div>`);
        b.querySelector('span') && (b.innerHTML = `<img src="${url}" alt="Foto enviada">`); return m;
      }
      baixarB64(r.base64, r.nome || 'arquivo.pdf');
    } catch (e) { toast(/Rota não existe/i.test(e.message) ? 'A NEXUM ainda está ligando os anexos no servidor.' : e.message); }
  }

  /* ---------- foto: reduz no celular antes de mandar ---------- */
  const MAX_B64 = 880000;
  function lerArquivo(f) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Não foi possível ler o arquivo.')); r.readAsDataURL(f); }); }
  async function reduzir(f) {
    const url = await lerArquivo(f);
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Esta imagem não abriu. Tente um print ou outra foto.')); i.src = url; });
    for (const [lado, q] of [[1600, 0.82], [1280, 0.72], [1024, 0.62], [800, 0.55]]) {
      const k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', q), b64 = out.split(',')[1];
      if (b64.length <= MAX_B64) return { b64, tipo: 'image/jpeg', mini: out };
    }
    throw new Error('A foto ficou grande demais. Tente um print da tela.');
  }
  async function mandarArquivo(f) {
    if (!f) return;
    const tx = $('#tx'), legenda = (tx?.value || '').trim();
    let dados;
    try {
      if (f.type === 'application/pdf') { const u = await lerArquivo(f), b64 = u.split(',')[1]; if (b64.length > MAX_B64) throw new Error('O PDF é grande demais (até 650 KB). Mande um print da tela.'); dados = { b64, tipo: 'application/pdf' }; }
      else if (/^image\//.test(f.type)) dados = await reduzir(f);
      else throw new Error('Mande uma foto, um print ou um PDF.');
    } catch (e) { toast(e.message); return; }
    if (!S.chat || S.enviando) return;
    if (tx) { tx.value = ''; tx.oninput && tx.oninput(); }
    S.enviando = true;
    const nome = (f.name || 'foto').replace(/\.[^.]+$/, '') + (dados.tipo === 'application/pdf' ? '.pdf' : '.jpg');
    const tmp = { de: 'cliente', t: legenda || (dados.tipo === 'application/pdf' ? 'Enviei um arquivo PDF.' : 'Enviei uma foto.'), em: Date.now(), anexo: { id: 'tmp', nome, tipo: dados.tipo }, enviando: true };
    if (dados.mini) ANX.set('tmp', dados.mini);
    S.chat.msgs.push(tmp); desenharChat();
    try {
      const r = await api('suporte', { acao: 'anexo', nome, tipo: dados.tipo, base64: dados.b64, texto: legenda });
      S.chat = r.chamado; const ult = [...S.chat.msgs].reverse().find((m) => m.de === 'cliente' && m.anexo); if (ult && dados.mini) ANX.set(ult.anexo.id, dados.mini);
    } catch (e) { S.chat.msgs = S.chat.msgs.filter((m) => m !== tmp); toast(/Rota não existe|Ação inválida/i.test(e.message) ? 'A NEXUM ainda está ligando os anexos no servidor. Por enquanto, descreva o problema por escrito.' : e.message); }
    S.enviando = false; desenharChat();
  }

  /* ---------- liga tudo no chat ---------- */
  const _desenharChat = desenharChat;
  desenharChat = function () {
    _desenharChat();
    faixa();
    const form = $('#fch');
    if (form && !$('#sxClip')) {
      form.insertAdjacentHTML('afterbegin', `<button type="button" class="sx-clip" id="sxClip" title="Anexar foto, print ou PDF" aria-label="Anexar foto, print ou PDF">${IC.clip}</button><input type="file" id="sxArq" accept="image/*,application/pdf" hidden>`);
      $('#sxClip').onclick = () => { if (S.chat?.status === 'ENCERRADO') { toast('Comece uma conversa nova para mandar um arquivo.'); return; } $('#sxArq').click(); };
      $('#sxArq').onchange = (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; mandarArquivo(f); };
    }
    $$('[data-sxa]').forEach((b) => (b.onclick = () => acao(b)));
    $$('[data-sxv]').forEach((b) => (b.onclick = () => verAnexo(b)));
    miniaturas();
  };
  const PEDINDO = new Set();
  function miniaturas() {
    $$('[data-sxv]').filter((b) => /^image\//.test(b.dataset.sxt) && !ANX.has(b.dataset.sxv) && !PEDINDO.has(b.dataset.sxv) && b.dataset.sxv !== 'tmp').slice(0, 4).forEach((b) => {
      const id = b.dataset.sxv; PEDINDO.add(id);
      api('suporteAnexo', { acao: 'ver', id }).then((r) => { if (/^image\//.test(r.tipo)) { ANX.set(id, `data:${r.tipo};base64,${r.base64}`); $$(`[data-sxv="${id}"]`).forEach((x) => (x.innerHTML = `<img src="${ANX.get(id)}" alt="Foto enviada">`)); } }).catch(() => {}).finally(() => PEDINDO.delete(id));
    });
  }
  const _pgSuporte = pgSuporte;
  pgSuporte = async function () { const r = await _pgSuporte.apply(this, arguments); faixa(); return r; };
  // atendimentos anteriores também mostram as fotos
  const _ver = typeof verAtendimento === 'function' ? verAtendimento : null;
  if (_ver) verAtendimento = async function (id) { const m = await _ver.apply(this, arguments); setTimeout(() => $$('[data-sxv]').forEach((b) => (b.onclick = () => verAnexo(b))), 400); return m; };
})();
