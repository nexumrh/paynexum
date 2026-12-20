/* NEXUM PAY, suporte (20/12/2026): sem o botão "Falar com um atendente".
   O servidor passa a conversa para a equipe só quando a assistente não entende ou quando a pessoa
   escreve "atendente" 3 vezes. Este arquivo só esconde o botão antigo enquanto o servidor novo não é colado.
   Para voltar: tirar a linha <script src="suporte-atendente-20dez.js"> do index.html. */
(function () {
  var st = document.createElement('style');
  st.textContent = '[data-op="humano"]{display:none!important}';
  document.head.appendChild(st);
})();
