/* Portal do Dono do NEXUM PAY: as janelas (modais) não voltam mais para o topo sozinhas.
   1) Em toda janela, se a rolagem sobe de uma vez sem a pessoa ter rolado (o conteúdo foi redesenhado,
      ficou mais curto por um instante, a ficha foi reaberta etc.), a posição volta para onde estava.
   2) Quando a ficha do cliente é fechada e aberta de novo pelo próprio sistema depois de uma ação
      (bloquear, desbloquear, cancelar contrato, ajustar contrato, remover acessos), ela reabre na mesma altura.
   Para voltar ao jeito antigo: tirar a linha <script src="janelas-rolagem-29dez.js..."> do dono/index.html. */
(function () {
  if (window.__nxRolagem) return; window.__nxRolagem = true;
  const GESTO_MS = 500, SESSAO_MS = 160, PULO_MIN = 120;

  function guardar(corpo, yInicial) {
    const voltar0 = () => corpo.__nxRol.voltar && corpo.__nxRol.voltar();
    if (!corpo) return;
    const st = corpo.__nxRol || (corpo.__nxRol = { y: 0, gesto: 0, ultScroll: 0, usuario: false, alvo: 0, alvoAte: 0 });
    if (yInicial) { st.y = yInicial; st.alvo = yInicial; st.alvoAte = Date.now() + 10000; }
    if (st.ligado) { voltar0(); return; }
    st.ligado = true;
    const gesto = () => { st.gesto = Date.now(); };
    corpo.addEventListener('wheel', gesto, { passive: true });
    corpo.addEventListener('touchmove', gesto, { passive: true });
    corpo.addEventListener('keydown', gesto);
    // arrastar a barra de rolagem conta como a pessoa rolando; um clique comum no conteúdo não
    corpo.addEventListener('pointerdown', (e) => { if (e.offsetX > corpo.clientWidth || e.offsetY > corpo.clientHeight) gesto(); });
    const voltar = () => {
      if (st.usuario || Date.now() - st.gesto < GESTO_MS) { st.alvo = 0; return; }
      if (st.alvo) {
        // ficha reaberta: fica na mesma altura até o conteúdo terminar de carregar (sem rodinhas de carregando)
        const max = corpo.scrollHeight - corpo.clientHeight;
        if (max > 0) corpo.scrollTop = Math.min(st.alvo, max);
        if (!corpo.querySelector('.giro') && max >= st.alvo) { st.y = corpo.scrollTop; st.alvo = 0; }
        else if (Date.now() > st.alvoAte) st.alvo = 0;
        return;
      }
      if (corpo.scrollTop >= st.y - 2) return;
      const max = corpo.scrollHeight - corpo.clientHeight;
      if (max <= 0) return;
      corpo.scrollTop = Math.min(st.y, max);
    };
    corpo.addEventListener('scroll', () => {
      const agora = Date.now(), y = corpo.scrollTop;
      // uma rolagem da pessoa continua enquanto os eventos chegam seguidos (inclui o embalo do dedo no celular)
      if (agora - st.gesto < GESTO_MS) st.usuario = true;
      else if (agora - st.ultScroll > SESSAO_MS) st.usuario = false;
      st.ultScroll = agora;
      if (st.alvo && !st.usuario) { voltar(); return; }
      if (st.usuario || y >= st.y || st.y - y < PULO_MIN) { st.y = y; return; }
      voltar();
    }, { passive: true });
    st.voltar = voltar;
    new MutationObserver(voltar).observe(corpo, { childList: true, subtree: true, characterData: true });
    if (st.y) voltar();
  }

  const ver = (fm, y) => { const c = fm && fm.querySelector('.corpo'); if (c) guardar(c, y); };
  // marca quando a própria pessoa fecha a janela (X, Cancelar ou clique fora)
  document.addEventListener('click', (e) => {
    const fm = e.target.closest && e.target.closest('.fm'); if (!fm) return;
    if (e.target === fm || e.target.closest('.x')) fm.__nxFechouPessoa = true;
  }, true);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('fm')) ver(n); })
    .observe(document.body, { childList: true });
  document.querySelectorAll('.fm').forEach((f) => ver(f));

  // ficha do cliente reaberta pelo sistema depois de uma ação: volta para a mesma altura
  if (typeof ficha === 'function') {
    const _ficha = ficha; let ult = null;
    ficha = function (m) {
      const antes = ult;
      const r = _ficha.apply(this, arguments);
      const fm = [...document.querySelectorAll('.fm')].pop();
      const yAntes = antes && antes.m === m && !antes.fm.isConnected && !antes.fm.__nxFechouPessoa ? (antes.fm.querySelector('.corpo')?.__nxRol?.y || 0) : 0;
      if (fm) ver(fm, yAntes);
      ult = fm ? { m, fm } : null;
      return r;
    };
  }
})();
