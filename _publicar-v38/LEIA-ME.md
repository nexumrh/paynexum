# Publicação do nexumpay (v38) pelo Workers Builds

Ramo temporário usado em 29/12/2026 para publicar o item 3 da v38 no worker nexumpay sem colar à mão.
O build do Cloudflare roda `node publicar.mjs`, que troca só o código (PUT /content) e confere o SHA-256.
Depois de publicado, o gatilho de build é apagado. Esta pasta não faz parte do app.
