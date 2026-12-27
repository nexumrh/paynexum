/* ============================================================ NEXUM PAY · app do cliente · novidades de 27/12/2026
   1. Cartão sem susto: aviso no Início e em Pagamento a partir de 15 dias antes de o cartão salvo vencer, com o botão
      "Trocar o cartão" (o número vai direto para o Asaas; o app guarda só bandeira e final). Link do e-mail: ?cartao=1.
   2. Acesso do financeiro: Perfil > Usuários (o responsável cria, gera senha nova e remove). O financeiro entra com o
      e-mail dele, vê e paga as faturas; o que mexe no contrato fica escondido aqui e bloqueado no servidor.
   3. Digital ou rosto: Perfil > Segurança ativa neste aparelho (WebAuthn/passkey). A digital/o rosto nunca sai do celular.
   4. Atalho "Pagar agora": segurar o ícone do app (Android) abre ?pagar=1, que leva direto ao PIX da fatura em aberto.
   5. Falha no pagamento vira ajuda: erro no PIX, no boleto ou no cartão mostra o que fazer; a equipe recebe o aviso.
   Precisa do servidor com /saude appCliente APP-27-dez. Para voltar: tirar a linha <script src="app-cliente-27dez.js"> do index.html. */
'use strict';
(function () {
  if (typeof render !== 'function' || typeof api !== 'function') return;
  const teste = () => typeof ehTeste === 'function' && ehTeste();
  const fin = () => S.dados?.papel === 'FINANCEIRO';
  window.npayFinanceiro = fin; // outros módulos: esconder o que mexe no contrato quando quem entrou é o financeiro
  const ehEmail = (v) => String(v || '').includes('@');
  const IC = {
    digital: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 11v3.5c0 2-.6 3.9-1.7 5.5"/><path d="M8.6 9.4A4 4 0 0 1 16 11v2.4c0 1.6-.3 3.2-.9 4.6"/><path d="M5.2 15.6c.5-1.4.8-2.9.8-4.6a6 6 0 0 1 10.8-3.6"/><path d="M18.4 9.6c.4.9.6 1.9.6 2.9v.8c0 2-.3 3.9-1 5.6"/><path d="M4.6 7.6A8 8 0 0 1 12 3c1.8 0 3.4.6 4.8 1.6"/></svg>',
    alerta: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>',
    grupo: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><path d="M16 4.6a3 3 0 0 1 0 6M18 15c1.6.6 2.6 2.2 3 5"/></svg>',
    lixo: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    chave: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3M14 9l2 2"/></svg>',
    ajuda: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17h.01"/></svg>',
  };
  const st = document.createElement('style');
  st.textContent = `
  body.papel-fin #fidCard,body.papel-fin .of-pay,body.papel-fin #canAbrir,body.papel-fin .pv-bloco:has(#canAbrir),body.papel-fin [data-npx="indique"],body.papel-fin .npx-ind-ini{display:none!important}
  .ac27{display:flex;gap:12px;align-items:flex-start;border-radius:16px;padding:14px 16px;margin:0 0 16px;background:#3A2A06;border:1px solid #8A6A20;color:#FDE68A}
  .ac27.vermelho{background:#2B1320;border-color:#7F1D1D;color:#FECACA}.ac27.azul{background:#0A1A44;border-color:#2A4FA8;color:var(--txt)}
  .ac27>.ico{flex:none;width:22px;height:22px;margin-top:2px}.ac27 .m{flex:1;min-width:0}.ac27 b{display:block;font-size:14.5px;margin-bottom:2px}.ac27 p{margin:0;font-size:13.5px;line-height:1.45;opacity:.95}
  .ac27 .bts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.ac27 .bt{padding:9px 14px;border-radius:11px;font-size:13.5px}
  .fin27{display:flex;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--linha)}.fin27:first-of-type{border-top:0}
  .fin27 .av{width:38px;height:38px;border-radius:50%;background:#12306E;color:#8EC2FF;display:grid;place-items:center;font-weight:700;flex:none}
  .fin27 .m{flex:1;min-width:0}.fin27 .m b{display:block;font-size:14.5px}.fin27 .m small{color:var(--mut);font-size:12.5px;word-break:break-all}
  .fin27 .bts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .senha27{font:700 22px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.06em;text-align:center;padding:12px;border-radius:12px;background:#06102F;border:1px dashed #2F6BFF;margin:8px 0}
  .pk27{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:1px solid var(--linha)}.pk27 .m{flex:1}.pk27 small{color:var(--mut)}
  .aj27 ol{margin:6px 0 12px;padding-left:20px}.aj27 li{margin:6px 0;line-height:1.45}
  .aj27 .ic{width:58px;height:58px;border-radius:16px;display:grid;place-items:center;margin:0 auto 10px;background:#3A2A06;color:#FDE68A}.aj27 .ic .ico{width:30px;height:30px}
  .bt-pk27{margin:0 0 14px;background:#0A1A44!important;border:1.5px solid #2F6BFF!important;box-shadow:none!important}
  html.claro .ac27.azul,html.claro .bt-pk27{background:#EEF4FF!important;color:#0B1A44}html.claro .senha27{background:#F4F7FF;color:#0B1A44}`;
  document.head.appendChild(st);
  const pedido = { pagar: Q.has('pagar'), cartao: Q.has('cartao') };
  if (pedido.pagar || pedido.cartao) { const u = new URL(location.href); u.searchParams.delete('pagar'); u.searchParams.delete('cartao'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }

  // as novidades só aparecem quando o servidor já tem esta versão (/saude appCliente)
  let novo = null;
  const servidorNovo = async () => { if (novo !== null) return novo; try { await descobrirApi(); const j = await (await fetch(API + '/saude', { cache: 'no-store' })).json(); novo = !!j.appCliente; } catch (e) { novo = false; } return novo; };
  const AVISO_SERV = 'Esta função fica disponível assim que a NEXUM atualizar o servidor do Nexum Pay.';

  /* ---------- chamadas diretas (para receber o código de ajuda e passar o e-mail do financeiro sem formatar) ---------- */
  async function apiDireto(rota, d = {}) {
    if (!(await descobrirApi())) throw Object.assign(new Error('Não foi possível conectar ao Nexum Pay agora. Confira a internet e tente de novo em instantes.'), { rede: true });
    let r; try { r = await fetch(API + '/api/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) }, body: JSON.stringify(d) }); }
    catch (e) { throw Object.assign(new Error('Sem conexão com o Nexum Pay. Confira a internet e tente de novo.'), { rede: true }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = Object.assign(new Error(j.erro || 'Não foi possível concluir. Tente de novo.'), { codigo: j.codigo, status: r.status, ajuda: j.ajuda, avisado: j.avisado }); if (j.codigo === 'manutencao') telaManutencao({ mensagem: j.erro }); else if (r.status === 401 && j.codigo === 'sessao') sair(true); throw e; }
    return j;
  }
  const ROTAS_PAG = ['pagar', 'pagarCartao', 'cartaoSalvar'];
  const _api = api;
  api = async function (rota, d = {}) {
    if (!teste() && ['entrar', 'esqueci', 'redefinir'].includes(rota) && ehEmail(d.matricula)) return apiDireto(rota, { ...d, matricula: String(d.matricula).trim().toLowerCase() });
    if (teste() || !ROTAS_PAG.includes(rota)) return _api.apply(this, arguments);
    try { return await apiDireto(rota, d); }
    catch (e) { if (e.rede || (e.status && ![400, 401, 403, 404].includes(e.status))) setTimeout(() => mostrarAjuda(e, rota, d), 60); throw e; }
  };

  /* ---------- 5. falha no pagamento vira ajuda ---------- */
  const AJUDA = {
    recusado: ['O cartão não foi aprovado', ['Confira o número, a validade e o código de segurança do cartão.', 'Veja no app do seu banco se o cartão está liberado para compras pela internet e se tem limite para este valor.', 'Tente outro cartão ou pague com PIX, que é confirmado na hora.']],
    limite: ['O cartão está sem limite para este valor', ['Use outro cartão ou pague com PIX ou boleto.', 'Se o limite foi liberado agora, tente de novo em alguns minutos.']],
    dados: ['O banco não aceitou os dados do cartão', ['Digite de novo o número, a validade e o código de segurança, como estão no cartão.', 'Confira o CPF ou CNPJ e o CEP do titular, em "Dados do titular".', 'Se continuar, pague com PIX ou boleto.']],
    indisponivel: ['O pagamento online está fora do ar agora', ['Tente de novo em alguns minutos.', 'Se o PIX ou o boleto já tinham sido gerados antes, eles continuam valendo no app do banco.', 'Se a fatura vence hoje, fale com o suporte.']],
    rede: ['Sem conexão com a internet', ['Confira o Wi-Fi ou os dados móveis do celular.', 'Depois toque em Tentar de novo.']],
    outro: ['Não conseguimos concluir o pagamento', ['Tente de novo em alguns minutos.', 'Use outra forma de pagamento: PIX, boleto ou cartão.', 'Se continuar, fale com o suporte.']],
  };
  function mostrarAjuda(e, rota, d) {
    if (document.querySelector('.aj27')) return;
    const cod = e.rede ? 'rede' : AJUDA[e.ajuda] ? e.ajuda : 'outro', [tit, passos] = AJUDA[cod];
    const fatura = d?.id ? (S.dados?.faturas || []).find((f) => f.id === d.id) : null, cartao = rota !== 'pagar';
    const m = folha(`<div class="cab"><div><h3>${esc(tit)}</h3><p>${esc(e.message || '')}</p></div><button class="x" aria-label="Fechar">${I.xis}</button></div><div class="corpo aj27">
      <div class="ic">${IC.ajuda}</div><h3 style="text-align:center;margin:0 0 4px">O que fazer</h3>
      <ol>${passos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
      ${e.avisado ? `<div class="aviso">${I.escudo}<span>A equipe NEXUM já recebeu o aviso desta falha e pode ajudar se precisar.</span></div>` : ''}
      <div style="display:grid;gap:10px;margin-top:12px"><button class="bt bloco" data-aj="de-novo">Tentar de novo</button>
        ${cartao && fatura ? `<button class="bt sec bloco" data-aj="pix">${I.pix} Pagar com PIX</button>` : ''}
        <button class="bt sec bloco" data-aj="suporte">${I.chat} Falar com o suporte</button></div></div>`);
    m.classList.add('aj27-fundo');
    m.querySelector('.folha').classList.add('aj27');
    $$('[data-aj]', m).forEach((b) => (b.onclick = () => {
      const a = b.dataset.aj; m.remove();
      if (a === 'pix') { $$('.fundo-m').forEach((x) => x.remove()); abrirFatura(fatura); }
      if (a === 'suporte') { $$('.fundo-m').forEach((x) => x.remove()); S.aba = 'suporte'; render(); }
    }));
  }

  /* ---------- entrada: e-mail do financeiro e digital/rosto ---------- */
  const PK_K = 'npay:pk', lerPk = () => { try { return JSON.parse(localStorage.getItem(PK_K) || '[]').filter((x) => x && x.id); } catch (e) { return []; } };
  const gravarPk = (l) => localStorage.setItem(PK_K, JSON.stringify(l.slice(0, 6)));
  const pkSuportado = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  const b64u = (buf) => { const b = new Uint8Array(buf); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const deB64u = (s) => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); s += '==='.slice((s.length + 3) % 4); const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const erroPk = (e) => (e && (e.name === 'NotAllowedError' || e.name === 'AbortError') ? 'A digital ou o rosto não foi confirmado. Tente de novo ou entre com a senha.' : e?.name === 'InvalidStateError' ? 'A digital ou o rosto já está ativo neste aparelho.' : e?.message || 'Não foi possível usar a digital ou o rosto agora.');

  async function entrarComDigital(msgEl) {
    const l = lerPk();
    const op = await api('waDesafio', { ids: l.map((x) => x.id) });
    const pk = op.publicKey;
    let cred;
    try { cred = await navigator.credentials.get({ publicKey: { ...pk, challenge: deB64u(pk.challenge), allowCredentials: (pk.allowCredentials || []).map((x) => ({ ...x, id: deB64u(x.id) })) } }); }
    catch (e) { throw new Error(erroPk(e)); }
    if (!cred) throw new Error('A digital ou o rosto não foi confirmado.');
    const r = cred.response;
    try {
      const x = await api('waEntrar', { ticket: op.ticket, id: cred.id, clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.authenticatorData), signature: b64u(r.signature), lembrar: true });
      guardarToken(x.token, true); await iniciar();
    } catch (e) { if (e.codigo === 'passkeyInativa') gravarPk(lerPk().filter((y) => y.id !== cred.id)); throw e; }
  }

  const _telaEntrar = telaEntrar;
  telaEntrar = function () {
    _telaEntrar.apply(this, arguments);
    const mat = $('#mat'), f = $('#f'); if (!mat || !f) return;
    mat.setAttribute('maxlength', '120'); mat.setAttribute('autocapitalize', 'none'); mat.setAttribute('placeholder', 'CNPJ da empresa ou e-mail do financeiro');
    const fmt = mat.oninput; mat.oninput = (e) => { if (!/[@a-ln-z]/i.test(mat.value)) fmt && fmt.call(mat, e); };
    const orig = f.onsubmit;
    f.onsubmit = async (e) => {
      if (!ehEmail(mat.value)) return orig && orig.call(f, e);
      e.preventDefault(); const b = $('#ent'), m = $('#m'); b.disabled = true; b.innerHTML = 'Entrando…';
      try { const r = await api('entrar', { matricula: mat.value, senha: $('#se').value, lembrar: $('#lb')?.checked }); guardarToken(r.token, $('#lb')?.checked); await iniciar(); }
      catch (er) { m.innerHTML = `<div class="msg">${esc(er.message)}</div>`; b.disabled = false; b.innerHTML = 'Entrar ' + I.seta; }
    };
    const dica = f.parentElement?.querySelector('.dica');
    if (dica && !dica.dataset.fin27) { dica.dataset.fin27 = '1'; dica.insertAdjacentHTML('beforeend', ' <b>Financeiro da empresa?</b> Entre com o seu e-mail.'); }
    if (pkSuportado() && lerPk().length && !teste()) {
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'bt bloco bt-pk27'; bt.innerHTML = `${IC.digital} Entrar com a digital ou o rosto`;
      f.before(bt);
      bt.onclick = async () => { const m = $('#m'); bt.disabled = true; try { await entrarComDigital(m); } catch (er) { m.innerHTML = `<div class="msg">${esc(er.message)}</div>`; } bt.disabled = false; };
    }
  };
  const _telaEsqueci = telaEsqueci;
  telaEsqueci = function () {
    _telaEsqueci.apply(this, arguments);
    const mat = $('#mat'); if (!mat) return;
    mat.setAttribute('maxlength', '120'); mat.setAttribute('autocapitalize', 'none'); mat.setAttribute('placeholder', 'CNPJ, matrícula ou e-mail do financeiro');
    const fmt = mat.oninput; mat.oninput = (e) => { if (!/[@a-ln-z]/i.test(mat.value)) fmt && fmt.call(mat, e); };
  };

  /* ---------- 3. digital ou rosto: ativar e listar ---------- */
  async function ativarDigital() {
    const op = await api('waRegistrarOpcoes'), pk = op.publicKey;
    let cred;
    try { cred = await navigator.credentials.create({ publicKey: { ...pk, challenge: deB64u(pk.challenge), user: { ...pk.user, id: deB64u(pk.user.id) }, excludeCredentials: (pk.excludeCredentials || []).map((x) => ({ ...x, id: deB64u(x.id) })) } }); }
    catch (e) { if (e?.name === 'InvalidStateError') { const l = await api('waLista').catch(() => ({ itens: [] })); const meus = lerPk(); for (const x of l.itens || []) if (!meus.some((y) => y.id === x.credId)) meus.push({ id: x.credId, quem: quemSou(), em: Date.now() }); gravarPk(meus); return true; } throw new Error(erroPk(e)); }
    const r = cred.response;
    const x = await api('waRegistrar', { ticket: op.ticket, id: cred.id, clientDataJSON: b64u(r.clientDataJSON), attestationObject: b64u(r.attestationObject) });
    gravarPk([{ id: x.credId, quem: quemSou(), em: Date.now() }, ...lerPk().filter((y) => y.id !== x.credId)]);
    return true;
  }
  const quemSou = () => (fin() ? S.dados.financeiro?.email || 'financeiro' : S.dados?.cliente?.nome || '');
  const ativoAqui = (lista) => { const meus = lerPk().map((x) => x.id); return (lista || []).some((x) => meus.includes(x.credId)); };
  async function plataformaOk() { try { return pkSuportado() && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; } }

  async function cardDigital(antes) {
    if (teste()) return;
    const card = document.createElement('div'); card.className = 'card pv-bloco'; card.id = 'pk27';
    card.innerHTML = `<h3>${IC.digital} Entrar com a digital ou o rosto</h3><p class="s">Depois de ativar, você entra neste aparelho só com a digital ou o rosto, sem digitar a senha. A sua digital e o seu rosto não saem do celular: o Nexum Pay guarda só uma chave de segurança.</p><div id="pk27c"><div class="giro"></div></div>`;
    antes ? antes.before(card) : $('#pg .pv-perfil > div')?.appendChild(card);
    const desenhar = async () => {
      const c = $('#pk27c', card); if (!c) return;
      if (!(await servidorNovo())) { c.innerHTML = `<div class="aviso">${I.relogio}<span>${AVISO_SERV}</span></div>`; return; }
      const ok = await plataformaOk(), l = (await api('waLista').catch(() => ({ itens: [] }))).itens || [], aqui = ativoAqui(l);
      c.innerHTML = `${!ok ? '<div class="aviso">' + I.escudo + '<span>Este aparelho ou navegador não tem a digital ou o rosto liberados para sites. No celular, use o app do Nexum Pay ou o navegador do celular.</span></div>'
        : aqui ? `<div class="msg ok">Ativo neste aparelho.</div><button class="bt sec" id="pkOff">${IC.lixo} Desligar neste aparelho</button>` : `<button class="bt" id="pkOn">${IC.digital} Ativar neste aparelho</button>`}
        ${l.length ? `<div style="margin-top:14px"><small style="color:var(--mut);font-weight:600">APARELHOS COM A DIGITAL OU O ROSTO</small>${l.map((x) => `<div class="pk27"><span class="m"><b>${esc(x.aparelho || 'Aparelho')}</b>${ativoAqui([x]) ? ' <span class="chip ok">este</span>' : ''}<br><small>ativado em ${esc(new Date(x.criadoEm).toLocaleDateString('pt-BR'))}${x.ultimoUso ? ' · último uso ' + esc(new Date(x.ultimoUso).toLocaleDateString('pt-BR')) : ''}</small></span><button class="bt sec peq" data-pkrem="${esc(x.id)}" data-cred="${esc(x.credId)}">Remover</button></div>`).join('')}</div>` : ''}<div id="pk27m"></div>`;
      if ($('#pkOn', c)) $('#pkOn', c).onclick = async (e) => { e.currentTarget.disabled = true; try { await ativarDigital(); toast('Digital ou rosto ativado neste aparelho'); } catch (er) { $('#pk27m', c).innerHTML = `<div class="msg" style="margin-top:12px">${esc(er.message)}</div>`; } desenhar(); };
      const remover = async (id, cred) => { await api('waRemover', { id }); gravarPk(lerPk().filter((y) => y.id !== cred)); toast('Removido'); desenhar(); };
      if ($('#pkOff', c)) $('#pkOff', c).onclick = () => { const x = l.find((y) => ativoAqui([y])); if (x) remover(x.id, x.credId).catch((er) => toast(er.message)); };
      $$('[data-pkrem]', c).forEach((b) => (b.onclick = () => remover(b.dataset.pkrem, b.dataset.cred).catch((er) => toast(er.message))));
    };
    desenhar();
  }

  /* ---------- 2. acesso do financeiro (Perfil > Usuários) ---------- */
  function caixaSenha(r) {
    folha(`<div class="cab"><div><h3>Acesso criado</h3><p>${esc(r.item.nome)} · ${esc(r.item.email)}</p></div><button class="x" aria-label="Fechar">${I.xis}</button></div><div class="corpo">
      <p style="margin:0 0 4px">Senha de primeiro acesso (vale 7 dias):</p><div class="senha27">${esc(r.senha)}</div>
      <button class="bt sec bloco" id="cpS">${I.copiar} Copiar a senha</button>
      <div class="aviso" style="margin-top:12px">${I.escudo}<span>${r.emailEnviado ? `Mandamos também para ${esc(r.item.email)}.` : 'Não conseguimos mandar o e-mail agora. Passe a senha para a pessoa.'} Ela entra no Nexum Pay com o e-mail e esta senha e, no primeiro acesso, cria a senha dela. Esta senha não aparece de novo.</span></div>
      <button class="bt bloco x" style="margin-top:8px">Pronto</button></div>`);
    $('#cpS').onclick = () => copiar(r.senha, 'Senha copiada!');
  }
  async function blocoFinanceiro(el) {
    const card = document.createElement('div'); card.className = 'card pv-bloco'; card.id = 'fin27';
    card.innerHTML = `<h3>${IC.grupo} Acesso do financeiro</h3><p class="s">Um login próprio para quem paga as contas. Ele vê e paga as faturas de todos os sistemas deste CNPJ, baixa recibos e notas, mas não mexe no contrato.</p><div id="fin27l"><div class="giro"></div></div>`;
    el.replaceWith(card);
    const desenhar = async () => {
      const box = $('#fin27l', card); if (!box) return;
      if (!teste() && !(await servidorNovo())) { box.innerHTML = `<div class="aviso">${I.relogio}<span>${AVISO_SERV}</span></div>`; return; }
      let r; try { r = teste() ? { itens: [], max: 3 } : await api('financeiros', { acao: 'listar' }); } catch (e) { box.innerHTML = `<div class="msg">${esc(e.message)}</div>`; return; }
      const l = r.itens || [];
      box.innerHTML = `${l.map((f) => `<div class="fin27"><span class="av">${esc((f.nome || '?').slice(0, 1).toUpperCase())}</span><span class="m"><b>${esc(f.nome)}</b><small>${esc(f.email)} · ${f.senhaCriada ? (f.ultimoAcesso ? 'último acesso ' + esc(new Date(f.ultimoAcesso).toLocaleDateString('pt-BR')) : 'senha criada') : 'aguardando o primeiro acesso'}</small></span>
          <span class="bts"><button class="bt sec peq" data-fs="${esc(f.id)}">${IC.chave} Senha nova</button><button class="bt sec peq" data-fr="${esc(f.id)}" data-fn="${esc(f.nome)}">${IC.lixo} Remover</button></span></div>`).join('') || '<p class="dica" style="margin:0 0 10px">Ninguém do financeiro tem acesso ainda.</p>'}
        ${l.length < (r.max || 3) ? `<form id="finNovo" style="margin-top:12px"><div id="finM"></div><label class="campo">${I.user}<input id="finNome" maxlength="80" placeholder="Nome de quem vai acessar" required></label>
          <label class="campo">${I.chat}<input id="finEmail" type="email" autocapitalize="none" maxlength="120" placeholder="E-mail dessa pessoa" required></label><button class="bt">${I.mais} Criar acesso do financeiro</button></form>` : `<p class="dica" style="margin:10px 0 0">A empresa pode ter até ${r.max || 3} acessos de financeiro.</p>`}`;
      if ($('#finNovo', box)) $('#finNovo', box).onsubmit = async (e) => {
        e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
        try { if (teste()) throw new Error('No modo de teste o acesso do financeiro não é criado.'); const x = await api('financeiros', { acao: 'criar', nome: $('#finNome').value, email: $('#finEmail').value }); caixaSenha(x); desenhar(); }
        catch (er) { $('#finM', box).innerHTML = `<div class="msg">${esc(er.message)}</div>`; b.disabled = false; }
      };
      $$('[data-fs]', box).forEach((b) => (b.onclick = async () => { if (!confirm('Gerar uma senha nova? A senha atual dessa pessoa deixa de valer.')) return; try { caixaSenha(await api('financeiros', { acao: 'novaSenha', id: b.dataset.fs })); desenhar(); } catch (er) { toast(er.message); } }));
      $$('[data-fr]', box).forEach((b) => (b.onclick = async () => { if (!confirm(`Remover o acesso de ${b.dataset.fn}? Ela sai do Nexum Pay na hora.`)) return; try { await api('financeiros', { acao: 'remover', id: b.dataset.fr }); toast('Acesso removido'); desenhar(); } catch (er) { toast(er.message); } }));
    };
    desenhar();
  }

  const _pgPerfil = pgPerfil;
  pgPerfil = function () {
    _pgPerfil.apply(this, arguments);
    const sec = S.perfilSec || 'empresa';
    if (sec === 'usuarios') {
      const bloco = $('#pg .pv-perfil .pv-bloco') || $('#pg .pv-bloco');
      if (!bloco) return;
      if (fin()) {
        const f = S.dados.financeiro || {};
        bloco.innerHTML = `<h3>Quem acessa o Nexum Pay</h3><p class="s">Você entrou com o acesso do financeiro.</p><div class="fin27"><span class="av">${esc((f.nome || '?').slice(0, 1).toUpperCase())}</span><span class="m"><b>${esc(f.nome || '')}</b><small>${esc(f.email || '')}</small></span><span class="chip">Financeiro</span></div>
          <div class="aviso" style="margin-top:12px">${I.escudo}<span>Você vê e paga as faturas, baixa recibos e notas e fala com o suporte. Mudanças no contrato, no plano e nos dados da empresa ficam com o responsável.</span></div>`;
      } else { bloco.querySelector('.aviso')?.remove(); bloco.querySelector('#irSup')?.remove(); blocoFinanceiro(bloco.nextElementSibling?.classList.contains('pv-bloco') ? bloco.nextElementSibling : (() => { const d = document.createElement('div'); bloco.after(d); return d; })()); }
    }
    if (sec === 'seguranca') {
      if (fin()) { const p = $('#pg .pv-bloco .s'); if (p) p.textContent = 'A nova senha vale só para o seu acesso de financeiro.'; }
      const sairCard = [...$$('#pg .pv-bloco')].find((x) => x.querySelector('#sair2'));
      cardDigital(sairCard);
    }
  };

  /* ---------- 1. cartão sem susto (Início e Pagamento) ---------- */
  let cacheAv = null, cacheAvEm = 0;
  const avisos = () => { if (!cacheAv || Date.now() - cacheAvEm > 120000) { cacheAvEm = Date.now(); cacheAv = api('avisosPagamento').catch(() => ({ cartoes: [], falhas: [] })); } return cacheAv; };
  const quando = (x) => (x.situacao === 'vencido' ? 'venceu' : x.dias === 0 ? 'vence hoje' : x.dias === 1 ? 'vence amanhã' : `vence em ${x.dias} dias`);
  function trocarCartao(x) {
    formCartao({ titulo: 'Trocar o cartão', botao: 'Salvar cartão', mostrarSalvar: false, debitoPadrao: !!x?.debitoAuto,
      aoEnviar: async (dados, mm) => { await api('cartaoSalvar', { ...dados, ...(x?.matricula && x.matricula !== S.dados.cliente.matricula ? { matricula: x.matricula } : {}) }); mm.remove(); toast('Cartão trocado!'); cacheAv = null; S.pag = null; render(); } });
  }
  async function avisosInicio() {
    if (teste() || !S.dados?.liberado) return;
    const pg = $('#pg'), topo = $('#pg .topo') || $('#pg .pv-ola'); if (!pg || !topo) return;
    const box = document.createElement('div'); box.id = 'av27'; topo.after(box);
    if (fin()) box.insertAdjacentHTML('beforeend', `<div class="ac27 azul">${IC.grupo}<div class="m"><b>Acesso do financeiro</b><p>Você entrou como ${esc(S.dados.financeiro?.nome || 'financeiro')}. Aqui você vê e paga as faturas de ${esc(S.dados.cliente.nome)}.</p></div></div>`);
    const r = await avisos(); if (!$('#av27')) return;
    const multi2 = (S.dados.empresas || []).length > 1;
    for (const x of r.cartoes || []) {
      const el = document.createElement('div'); el.className = 'ac27' + (x.situacao === 'vencido' ? ' vermelho' : '');
      el.innerHTML = `${IC.alerta}<div class="m"><b>O cartão ${esc(nomeBand(x.bandeira))} final ${esc(x.ultimos4)} ${quando(x)}</b><p>${multi2 ? 'Cartão salvo do ' + esc(x.sistema) + '. ' : ''}${x.debitoAuto ? 'Ele paga a mensalidade no débito automático. ' : ''}Troque agora para não ter susto no próximo pagamento. Leva menos de um minuto.</p><div class="bts"><button class="bt">${I.cartao} Trocar o cartão</button></div></div>`;
      el.querySelector('button').onclick = () => trocarCartao(x);
      box.appendChild(el);
    }
    if (!fin() && (await servidorNovo()) && pkSuportado() && !lerPk().length && localStorage.getItem('npay:pk:nao') !== '1' && (await plataformaOk()) && $('#av27')) {
      const el = document.createElement('div'); el.className = 'ac27 azul';
      el.innerHTML = `${IC.digital}<div class="m"><b>Entre mais rápido no próximo acesso</b><p>Ative a digital ou o rosto do celular e entre sem digitar a senha. A sua digital e o seu rosto ficam só no celular.</p><div class="bts"><button class="bt" data-pk="sim">Ativar agora</button><button class="bt sec" data-pk="nao">Agora não</button></div></div>`;
      el.querySelector('[data-pk="sim"]').onclick = async (e) => { e.currentTarget.disabled = true; try { await ativarDigital(); toast('Pronto! No próximo acesso, entre com a digital ou o rosto.'); el.remove(); } catch (er) { toast(er.message); e.currentTarget.disabled = false; } };
      el.querySelector('[data-pk="nao"]').onclick = () => { localStorage.setItem('npay:pk:nao', '1'); el.remove(); };
      box.appendChild(el);
    }
  }
  const _pgInicio = pgInicio;
  pgInicio = function () { const r = _pgInicio.apply(this, arguments); avisosInicio(); return r; };

  const _pgPagamento = pgPagamento;
  pgPagamento = async function () {
    const r = await _pgPagamento.apply(this, arguments);
    const v = S.pag?.cartaoValidade, k = S.pag?.cartao;
    if (k && v && v.situacao !== 'ok') {
      const alvo = ($('#trocaK') || $('#remK'))?.closest('.card'); if (alvo && !alvo.querySelector('.ac27')) {
        const el = document.createElement('div'); el.className = 'ac27' + (v.situacao === 'vencido' ? ' vermelho' : ''); el.style.margin = '6px 0 12px';
        el.innerHTML = `${IC.alerta}<div class="m"><b>Este cartão ${quando(v)}</b><p>${S.pag.debitoAuto?.modo === 'CARTAO' ? 'Sem a troca, a próxima mensalidade não vai ser cobrada nele. ' : ''}Toque em Trocar cartão.</p></div>`;
        alvo.querySelector('h3')?.parentElement?.after(el);
      }
    }
    return r;
  };

  /* ---------- 4. atalho "Pagar agora" e link do e-mail do cartão ---------- */
  function pagarAgora() {
    const ab = (S.dados.faturas || []).filter((f) => f.situacao === 'ABERTA').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    if (!ab.length) { toast('Nenhuma fatura em aberto. Está tudo pago.'); return; }
    abrirFatura(ab[0]);
  }
  const _render = render;
  render = function () {
    const r = _render.apply(this, arguments);
    document.body.classList.toggle('papel-fin', fin());
    if (S.dados?.liberado && !S.dados.precisaTrocar && $('#raiz .app')) {
      if (pedido.pagar) { pedido.pagar = false; setTimeout(pagarAgora, 80); }
      else if (pedido.cartao) { pedido.cartao = false; pedido.abrirTroca = true; if (S.aba !== 'pagamento') { S.aba = 'pagamento'; setTimeout(render, 0); return r; } }
      if (pedido.abrirTroca && S.aba === 'pagamento') {
        pedido.abrirTroca = false; let n = 0; const t = setInterval(() => { const b = $('#trocaK') || $('#novoK'); if (b || ++n > 40) { clearInterval(t); b && b.click(); } }, 150);
      }
    }
    return r;
  };
  const _sair = sair;
  sair = function () { document.body.classList.remove('papel-fin'); cacheAv = null; S.aba = 'inicio'; S.perfilSec = ''; return _sair.apply(this, arguments); };
})();
