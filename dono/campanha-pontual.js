/* Portal do Dono do NEXUM PAY · Aviso da mensalidade no NEXUM RH e Campanha de pontualidade (21/12/2026)
   Em Integrações e configurações:
   - Aviso da mensalidade na tela inicial do NEXUM RH: ligado e com quantos dias antes do vencimento aparece (padrão 5).
   - Campanha de pontualidade: ligar/desligar, título, texto, prêmio, regra e quantos meses em dia para ganhar.
     Vem desligada. O NEXUM RH mostra a campanha só ao administrador da empresa que está em dia.
     O prêmio é só um texto: nada é descontado ou cobrado sozinho.
   Para voltar: tirar a linha <script src="campanha-pontual.js"> do dono/index.html. */
(function () {
  'use strict';
  if (typeof pgConfig !== 'function' || typeof api !== 'function') return;
  const _cfg = pgConfig;
  pgConfig = async function () {
    await _cfg.apply(this, arguments);
    let c; try { c = (await api('config')).config; } catch (e) { return; }
    const a = c.avisoRh || {}, k = c.campanhaPontual || {};
    const card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '16px';
    card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="font-size:16px">Aviso da mensalidade e campanha de pontualidade (NEXUM RH)</h3><button class="bt peq" id="cpSal">Salvar</button></div>
      <p class="s">O administrador de cada empresa vê na tela inicial do NEXUM RH a mensalidade que vai vencer, com o botão para pagar. Vencida, o aviso fica vermelho até o pagamento.</p>
      <div class="campos">
        <div><label class="l">Aviso na tela inicial</label><select class="inp" id="cpAv"><option value="1" ${a.ligado !== false ? 'selected' : ''}>Ligado</option><option value="0" ${a.ligado === false ? 'selected' : ''}>Desligado</option></select></div>
        <div><label class="l">Começa a aparecer (dias antes do vencimento)</label><input class="inp" type="number" min="1" max="15" id="cpDias" value="${a.diasAntes ?? 5}"></div>
      </div>
      <h4 style="font-size:14.5px;margin:18px 0 4px">Campanha de pontualidade</h4>
      <p class="s">Aparece só para quem está com as mensalidades em dia. O prêmio é só o texto que a empresa vê: nada é descontado ou cobrado sozinho.</p>
      <div class="campos">
        <div><label class="l">Campanha</label><select class="inp" id="cpLig"><option value="0" ${k.ligada ? '' : 'selected'}>Desligada</option><option value="1" ${k.ligada ? 'selected' : ''}>Ligada</option></select></div>
        <div><label class="l">Meses seguidos em dia para ganhar</label><input class="inp" type="number" min="1" max="24" id="cpMin" value="${k.minimoMeses ?? 3}"></div>
        <div style="grid-column:1/-1"><label class="l">Título</label><input class="inp" id="cpTit" maxlength="80" value="${esc(k.titulo || '')}"></div>
        <div style="grid-column:1/-1"><label class="l">Texto</label><input class="inp" id="cpTxt" maxlength="300" value="${esc(k.texto || '')}"></div>
        <div style="grid-column:1/-1"><label class="l">Prêmio</label><input class="inp" id="cpPre" maxlength="120" value="${esc(k.premio || '')}" placeholder="Ex.: Selo Cliente Pontual, ou 5% de desconto na mensalidade seguinte"></div>
        <div style="grid-column:1/-1"><label class="l">Regra (letra pequena)</label><input class="inp" id="cpReg" maxlength="200" value="${esc(k.regra || '')}"></div>
      </div>`;
    const pg = document.getElementById('pg'); if (!pg) return; pg.appendChild(card);
    const v = (id) => document.getElementById(id).value;
    document.getElementById('cpSal').onclick = (e) => acao(e.currentTarget, () => api('config', { salvar: {
      avisoRh: { ligado: v('cpAv') === '1', diasAntes: Math.max(1, Math.min(15, Number(v('cpDias')) || 5)) },
      campanhaPontual: { ligada: v('cpLig') === '1', minimoMeses: Math.max(1, Math.min(24, Number(v('cpMin')) || 1)), titulo: v('cpTit').trim(), texto: v('cpTxt').trim(), premio: v('cpPre').trim(), regra: v('cpReg').trim() },
    } }), 'Aviso e campanha salvos.');
  };
})();
