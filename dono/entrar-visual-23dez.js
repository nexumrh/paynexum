/* Portal do Dono do NEXUM PAY · tela de entrada de alto padrão (23/12/2026)
   Só muda a aparência das telas "Entrar" e "Endereço do servidor": o formulário, o login do Firebase,
   o "Esqueci a senha" e as mensagens continuam os mesmos (ids f, em, se, b, esq, m).
   Para voltar como era: tirar a linha <script src="entrar-visual-23dez.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof telaEntrar !== 'function') return;
  const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    grafico: ic('<path d="M4 19V5M4 19h16"/><path d="m7 15 4-4 3 3 5-6"/>'),
    sino: ic('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>'),
    escudo: ic('<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m8.8 12.2 2.2 2.2 4.3-4.6"/>'),
    email: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/>'),
    cadeado: ic('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    olho: ic('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>'),
    olhoX: ic('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
    seta: ic('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    servidor: ic('<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>'),
  };
  const st = document.createElement('style');
  st.id = 'entrar-visual-23dez';
  st.textContent = `
.ent.ev{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);background:#F4F6FB}
.ent.ev .arte{position:relative;overflow:hidden;padding:56px 64px;background:radial-gradient(1200px 600px at 110% 110%,#1663F055,transparent 60%),radial-gradient(700px 500px at -10% -10%,#2E8BFF22,transparent 60%),linear-gradient(160deg,#030A20 0%,#061A4A 55%,#0A2A78 100%)}
.ent.ev .arte::before{content:"";position:absolute;inset:0;background-image:linear-gradient(#ffffff0a 1px,transparent 1px),linear-gradient(90deg,#ffffff0a 1px,transparent 1px);background-size:44px 44px;mask-image:radial-gradient(ellipse at 30% 40%,#000 0%,transparent 75%);-webkit-mask-image:radial-gradient(ellipse at 30% 40%,#000 0%,transparent 75%);pointer-events:none}
.ent.ev .arte>*{position:relative}
.ent.ev .marca{display:flex;align-items:center;gap:10px}.ent.ev .marca img{height:28px}.ent.ev .marca b{font:700 14px Poppins,Inter,sans-serif;letter-spacing:.32em;color:#7FB5FF}
.ent.ev .marca small{margin-left:8px;padding-left:12px;border-left:1px solid #ffffff33;font-size:11.5px;letter-spacing:.14em;color:#AFC4EE;font-weight:600}
.ev-eye{display:inline-flex;align-items:center;gap:8px;font-size:11.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#7FB5FF;margin-bottom:16px}
.ev-eye::before{content:"";width:26px;height:2px;border-radius:2px;background:#2E8BFF}
.ent.ev .arte h1{font-size:34px;line-height:1.2;font-weight:600;letter-spacing:-.01em;max-width:500px;margin:0}
.ent.ev .arte h1 span{color:#8EC2FF}
.ent.ev .arte .ev-sub{color:#BFD0F0;font-size:15px;line-height:1.6;max-width:470px;margin:16px 0 0}
.ev-lista{display:grid;gap:14px;margin-top:34px;max-width:470px}
.ev-it{display:flex;gap:14px;align-items:flex-start;padding:14px 16px;border-radius:14px;background:#ffffff0a;border:1px solid #ffffff14;backdrop-filter:blur(2px)}
.ev-it .i{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#1663F0,#2E8BFF);color:#fff;box-shadow:0 6px 18px #1663F055}.ev-it .i svg{width:19px;height:19px}
.ev-it b{display:block;color:#fff;font-size:14px;font-weight:600}.ev-it small{display:block;color:#AFC4EE;font-size:12.5px;line-height:1.5;margin-top:2px}
.ev-rod{display:flex;align-items:center;gap:8px;color:#8FA6D6;font-size:12px}.ev-rod svg{width:15px;height:15px}
.ent.ev .form{position:relative;background:radial-gradient(700px 420px at 100% 0%,#E3ECFF 0%,transparent 60%),#F4F6FB;padding:40px 24px;flex-direction:column}
.ent.ev .caixa{max-width:430px;background:#fff;border:1px solid #E3E9F5;border-radius:22px;padding:38px 36px 30px;box-shadow:0 1px 2px #0F172A0d,0 24px 60px -20px #0B1B4533}
.ev-selo{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(145deg,#061A4A,#0A2A78);color:#fff;margin-bottom:18px;box-shadow:0 10px 24px -8px #0A2A78aa}.ev-selo svg{width:22px;height:22px}
.ent.ev .caixa h2{font-size:24px !important;font-weight:600;letter-spacing:-.01em;color:#0B1430}
.ent.ev .caixa>.s{color:#64748B;font-size:14px;margin:6px 0 24px !important}
.ent.ev label.l{font-size:11.5px;letter-spacing:.08em;color:#475569;margin-bottom:7px}
.ev-campo{position:relative;margin-bottom:16px}.ev-campo>svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:18px;height:18px;color:#94A3B8;pointer-events:none}
.ent.ev .ev-campo .inp{margin:0 !important;height:50px;padding-left:44px;border-radius:12px;border-color:#DCE3F0;background:#FBFCFE;font-size:15px;transition:border-color .15s,box-shadow .15s,background .15s}
.ent.ev .ev-campo .inp:focus{background:#fff;border-color:#1663F0;box-shadow:0 0 0 4px #1663F01f}
.ev-olho{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:36px;height:36px;border:0;background:none;border-radius:9px;color:#64748B;display:grid;place-items:center}.ev-olho:hover{background:#F1F5F9;color:#0F172A}.ev-olho svg{width:18px;height:18px}
.ent.ev #b{height:50px;border-radius:12px;font-size:15px;font-weight:600;letter-spacing:.01em;background:linear-gradient(135deg,#0A2A78,#1663F0);box-shadow:0 12px 26px -10px #1663F0aa;margin-top:6px}
.ent.ev #b svg{width:18px;height:18px;transition:transform .2s}.ent.ev #b:hover svg{transform:translateX(3px)}
.ent.ev #esq{color:#1663F0;font-weight:600;font-size:13.5px;text-decoration:none}.ent.ev #esq:hover{text-decoration:underline}
.ent.ev .caixa>p:last-of-type{margin:18px 0 0}
.ev-seg{display:flex;align-items:center;gap:8px;justify-content:center;margin-top:22px;padding-top:18px;border-top:1px solid #EEF2F8;color:#64748B;font-size:12px}.ev-seg svg{width:15px;height:15px;color:#16A34A}
.ev-copy{margin-top:22px;color:#94A3B8;font-size:12px;text-align:center}
.ent.ev .msg{border-radius:12px}
.ev-topo{display:none}
@media(max-width:1000px){
  .ent.ev{display:block;min-height:100vh}
  .ent.ev .arte{display:none}
  .ev-topo{display:flex;flex-direction:column;gap:14px;padding:28px 22px 76px;color:#fff;background:radial-gradient(500px 300px at 110% 120%,#1663F066,transparent 60%),linear-gradient(160deg,#030A20,#0A2A78)}
  .ev-topo .marca{display:flex;align-items:center;gap:8px}.ev-topo .marca img{height:24px}.ev-topo .marca b{font:700 12.5px Poppins,Inter,sans-serif;letter-spacing:.3em;color:#7FB5FF}
  .ev-topo .marca small{margin-left:6px;padding-left:10px;border-left:1px solid #ffffff33;font-size:10.5px;letter-spacing:.12em;color:#AFC4EE;font-weight:600}
  .ev-topo h1{font-size:22px;font-weight:600;line-height:1.3;margin:6px 0 0}.ev-topo p{margin:0;color:#BFD0F0;font-size:13.5px;line-height:1.5}
  .ent.ev .form{padding:0 16px 32px;margin-top:-52px;background:transparent;min-height:auto}
  .ent.ev .caixa{padding:28px 22px 24px;border-radius:20px}
}
html.dv.dk .ent.ev .form{background:#071435}html.dv.dk .ent.ev .caixa{background:#0B1A44;border-color:#1D3A80}html.dv.dk .ent.ev .caixa h2{color:#fff}
html.dv.dk .ent.ev .ev-campo .inp{background:#071435;border-color:#1D3A80;color:#fff}html.dv.dk .ev-seg{border-color:#1D3A80}
`;
  document.head.appendChild(st);

  const logo = '../email-logo.png';
  const arteHtml = (titulo, sub, itens) => `<div><div class="marca"><img src="${logo}" alt="NEXUM"><b>PAY</b><small>PORTAL DO DONO</small></div></div>
    <div><div class="ev-eye">Gestão financeira NEXUM</div><h1>${titulo}</h1><p class="ev-sub">${sub}</p>
      ${itens ? `<div class="ev-lista">${itens.map(([i, t, s]) => `<div class="ev-it"><span class="i">${IC[i]}</span><div><b>${t}</b><small>${s}</small></div></div>`).join('')}</div>` : ''}</div>
    <div class="ev-rod">${IC.escudo}Acesso restrito ao dono e à equipe autorizada. Conexão protegida.</div>`;
  const topoHtml = (titulo, sub) => `<div class="ev-topo"><div class="marca"><img src="${logo}" alt="NEXUM"><b>PAY</b><small>PORTAL DO DONO</small></div><h1>${titulo}</h1><p>${sub}</p></div>`;
  const ITENS = [
    ['grafico', 'Recebimentos em um só lugar', 'NexumCell, NEXUM RH e DATACON, com esperados e recebidos do mês.'],
    ['sino', 'Cobrança que trabalha sozinha', 'Boletos e PIX pelo Asaas, lembretes por e-mail e WhatsApp.'],
    ['escudo', 'Controle e conferência', 'Clientes em dia e atrasados, notas fiscais e conferência com o Asaas.'],
  ];

  const _entrar = telaEntrar;
  telaEntrar = function () {
    const v = _entrar.apply(this, arguments);
    const ent = document.querySelector('#raiz .ent'); if (!ent) return v;
    ent.classList.add('ev');
    const arte = ent.querySelector('.arte');
    if (arte) arte.innerHTML = arteHtml('Recebimentos de <span>NexumCell</span>, <span>NEXUM RH</span> e <span>DATACON</span> num só painel.', 'Acompanhe o que entra, cobre no tempo certo e atenda os clientes do NEXUM PAY com segurança.', ITENS);
    ent.insertAdjacentHTML('afterbegin', topoHtml('Recebimentos NEXUM num só painel', 'NexumCell, NEXUM RH e DATACON'));
    const cx = ent.querySelector('.caixa'); if (!cx) return v;
    const h2 = cx.querySelector('h2'); if (h2) { h2.textContent = 'Bem-vindo de volta'; h2.insertAdjacentHTML('beforebegin', `<div class="ev-selo">${IC.cadeado}</div>`); }
    const s = cx.querySelector('p.s'); if (s) s.textContent = 'Entre com o mesmo login do Painel do Dono NEXUM.';
    const em = cx.querySelector('#em'), se = cx.querySelector('#se'), b = cx.querySelector('#b');
    const envolver = (inp, icone) => { if (!inp) return null; const w = document.createElement('div'); w.className = 'ev-campo'; inp.parentNode.insertBefore(w, inp); w.innerHTML = icone; w.appendChild(inp); return w; };
    if (em) { em.placeholder = 'voce@empresa.com.br'; envolver(em, IC.email); }
    if (se) {
      se.placeholder = 'Sua senha'; const w = envolver(se, IC.cadeado);
      const o = document.createElement('button'); o.type = 'button'; o.className = 'ev-olho'; o.setAttribute('aria-label', 'Mostrar a senha'); o.innerHTML = IC.olho; w.appendChild(o);
      se.style.paddingRight = '48px';
      o.onclick = () => { const ver = se.type === 'password'; se.type = ver ? 'text' : 'password'; o.innerHTML = ver ? IC.olhoX : IC.olho; o.setAttribute('aria-label', ver ? 'Esconder a senha' : 'Mostrar a senha'); se.focus(); };
    }
    if (b) b.innerHTML = `Entrar no painel ${IC.seta}`;
    cx.insertAdjacentHTML('beforeend', `<div class="ev-seg">${IC.escudo}Seus dados e os dos clientes ficam protegidos</div>`);
    cx.insertAdjacentHTML('afterend', `<div class="ev-copy">NEXUM PAY · ${new Date().getFullYear()}</div>`);
    return v;
  };

  if (typeof telaServidor === 'function') {
    const _serv = telaServidor;
    telaServidor = function () {
      const v = _serv.apply(this, arguments);
      const ent = document.querySelector('#raiz .ent'); if (!ent) return v;
      ent.classList.add('ev');
      const arte = ent.querySelector('.arte');
      if (arte) arte.innerHTML = arteHtml('Ligar o servidor do <span>NEXUM PAY</span>', 'Cole o endereço do Worker "nexum-pay" da Cloudflare (termina em .workers.dev). Ele fica salvo para o app dos clientes também.', null);
      ent.insertAdjacentHTML('afterbegin', topoHtml('Ligar o servidor do NEXUM PAY', 'Endereço do Worker da Cloudflare'));
      const cx = ent.querySelector('.caixa'), h2 = cx && cx.querySelector('h2');
      if (h2) h2.insertAdjacentHTML('beforebegin', `<div class="ev-selo">${IC.servidor}</div>`);
      return v;
    };
  }
})();
