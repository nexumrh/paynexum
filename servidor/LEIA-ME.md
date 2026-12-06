# NEXUM PAY — servidor (Cloudflare Worker)

Atende o app dos clientes (pay.nexumdp.com.br) e o Portal do Dono (pay.nexumdp.com.br/dono/).
Banco: o Firestore do NEXUM RH (projeto **nexum-30044**), sempre pelo servidor — por isso as regras do Firestore não mudam.

## 1. Criar o Worker (uma vez)
1. dash.cloudflare.com → **Workers e Pages → Criar → Worker**, nome **nexum-pay** → Implantar.
2. **Editar código**: apague tudo, cole o arquivo `servidor-colar.js` inteiro → Implantar.
3. **Configurações → Gatilhos → Cron Triggers → Adicionar**: `0 * * * *` (de hora em hora).

## 2. Segredos (Configurações → Variáveis e segredos, tipo *Segredo*)
| Nome | O que colar |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | JSON da conta de serviço do projeto nexum-30044 (Firebase → Configurações → Contas de serviço → Gerar nova chave). Pode ser o mesmo do conector Asaas do NEXUM RH. |
| `DONO_EMAIL` | o seu e-mail de login do NEXUM (quem entra no Portal do Dono). Vários: separe por vírgula. |
| `ASAAS_API_KEY` | chave de API do Asaas (`$aact_prod_…`; `$aact_hmlg_…` = teste) |
| `ASAAS_WEBHOOK_TOKEN` | uma senha que você inventar (a mesma do passo 3) |
| `BREVO_API_KEY` e `BREVO_REMETENTE` | chave do Brevo e o e-mail remetente validado |
| `GROQ_API_KEY` | chave da Groq (IA do suporte) |
| `NEXUM_PAY_SEGREDO` | 40 letras/números aleatórios — **o mesmo** nos Workers da NexumCell e do DATACON |

Opcionais (variáveis): `APP_URL` (padrão https://pay.nexumdp.com.br), `BREVO_REMETENTE_NOME`, `ASAAS_URL`.

## 3. Aviso de pagamento do Asaas
Asaas → Integrações → Webhooks → Adicionar: URL `https://nexum-pay.SEU-USUARIO.workers.dev/webhook/asaas`,
eventos de **Cobrança** (recebida, confirmada, vencida, removida), token = `ASAAS_WEBHOOK_TOKEN`.
O webhook antigo do NEXUM RH pode continuar: o Nexum Pay só trata as cobranças dele (`npay:`).
Mesmo sem webhook, a rotina de hora em hora confere os pagamentos no Asaas.

## 4. Integração com os sistemas
- **NexumCell**: no Worker `nexumcell-servidor`, crie o segredo `NEXUM_PAY_SEGREDO` (mesmo valor) e cole o servidor novo.
  Endereço para o Portal do Dono: `https://nexumcell-servidor.SEU-USUARIO.workers.dev/api/nexum-pay`.
- **DATACON**: no Worker `datacon`, crie `NEXUM_PAY_SEGREDO` e cole o servidor novo. Endereço: `https://datacon.SEU-USUARIO.workers.dev/nexumPay`.
- **NEXUM RH**: nada a fazer (mesmo Firebase).

## 5. Primeiro acesso
Abra pay.nexumdp.com.br/dono/, entre com o login do NEXUM, cole o endereço do Worker (fica salvo para o app dos clientes também),
vá em **Integrações e configurações**, preencha os endereços, os dados da empresa e clique em **Sincronizar agora**.
Cada empresa ganha uma matrícula (M + 7 números) e a senha inicial 123456, aguardando a sua liberação.

## Teste local
`node teste/build-teste.mjs && node teste/servir.mjs` e, em outro terminal, `node teste/cenario.mjs` (banco em memória e Asaas/Brevo/IA simulados).
Gerar o arquivo para colar: `npm i && node build.mjs`.
