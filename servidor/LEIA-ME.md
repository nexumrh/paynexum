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
| `GEMINI_API_KEY` | opcional: chave grátis do Google AI Studio (aistudio.google.com → Get API key). Reserva da IA quando a Groq falhar. |
| `NEXUM_PAY_SEGREDO` | 40 letras/números aleatórios — **o mesmo** nos Workers da NexumCell e do DATACON |

Opcionais (variáveis): `APP_URL` (padrão https://pay.nexumdp.com.br), `BREVO_REMETENTE_NOME`, `ASAAS_URL`.

## 2.1 Reservas da IA (22/12/2026)
A assistente tenta a Groq; se falhar, o Gemini (com o segredo `GEMINI_API_KEY`) e por último o Workers AI da Cloudflare.
Para ligar o Workers AI: no Worker **nexum-pay** → **Configurações → Ligações → Adicionar → Workers AI**, nome da variável **AI**. São 10.000 neurônios grátis por dia.
Opcionais (variáveis): `GEMINI_MODELO` (padrão gemini-3.5-flash-lite) e `CF_IA_MODELO` (padrão @cf/meta/llama-3.1-8b-instruct).
A rota `/saude` mostra o que está ligado (`ia.groq`, `ia.gemini`, `ia.cloudflare`).

## 3. Aviso de pagamento do Asaas
Asaas → Integrações → Webhooks → Adicionar: URL `https://nexum-pay.SEU-USUARIO.workers.dev/webhook/asaas`,
eventos de **Cobrança** (recebida, confirmada, vencida, removida), token = `ASAAS_WEBHOOK_TOKEN`.
O webhook antigo do NEXUM RH pode continuar: o Nexum Pay só trata as cobranças dele (`npay:`).
Mesmo sem webhook, a rotina de hora em hora confere os pagamentos no Asaas.

## 3.1 Cartão e débito automático (dez/2026)
- **Webhook do Asaas**: além dos eventos de Cobrança, marque os eventos de **Pix Automático** (autorização criada, ativada, cancelada, expirada). A URL e o token são os mesmos.
- **Salvar cartão (tokenização)**: no Asaas de produção, peça a liberação da **tokenização de cartão de crédito** (Asaas → suporte / gerente de conta). Sem ela, o cliente ainda paga com cartão, mas não consegue salvar o cartão nem usar o débito automático no cartão.
- **Pix Automático**: precisa estar habilitado na conta Asaas (Jornada 3 pela API). O cliente autoriza no app do banco ao pagar a próxima fatura pelo QR Code. Depois disso, a rotina diária agenda cada mensalidade entre 3 e 12 dias antes do vencimento.
- **Débito automático no cartão**: a rotina diária cobra no cartão salvo no dia do vencimento, com até 3 tentativas e 2 dias entre elas. Se o cartão for recusado, o cliente recebe um e-mail.
- **Cartão de débito**: é pago pela página segura do Asaas (a API não aceita débito direto). Deixe a forma de cobrança em "Cliente escolhe".
- **Carteiras do celular**: o Asaas ainda não aceita Apple Pay e Google Pay. O formulário do cartão usa o preenchimento automático do celular, que oferece os cartões já salvos no Google ou no iPhone, ou a leitura do cartão pela câmera.
- **Segurança**: o número e o CVV passam pelo servidor só para serem enviados ao Asaas e não são gravados. No banco ficam só o token, a bandeira e os 4 últimos dígitos.

## 4. Integração com os sistemas
- **NexumCell**: no Worker `nexumcell-servidor`, crie o segredo `NEXUM_PAY_SEGREDO` (mesmo valor) e cole o servidor novo.
  Endereço para o Portal do Dono: `https://nexumcell-servidor.SEU-USUARIO.workers.dev/api/nexum-pay`.
- **DATACON**: no Worker `datacon`, crie `NEXUM_PAY_SEGREDO` e cole o servidor novo. Endereço: `https://datacon.SEU-USUARIO.workers.dev/nexumPay`.
- **NEXUM RH**: nada a fazer (mesmo Firebase).

## 5. Primeiro acesso
Abra pay.nexumdp.com.br/dono/, entre com o login do NEXUM, cole o endereço do Worker (fica salvo para o app dos clientes também),
vá em **Integrações e configurações**, preencha os endereços, os dados da empresa e clique em **Sincronizar agora**.
Cada empresa ganha uma matrícula (M + 7 números), aguardando a liberação. Na liberação (à mão ou automática pelo vínculo) o Nexum Pay cria uma senha de primeiro acesso só daquela empresa, que vale 7 dias, e manda por e-mail. Empresas do NEXUM RH também recebem um aviso no sistema, onde o administrador vê a matrícula e a senha.

## Teste local
`node teste/build-teste.mjs && node teste/servir.mjs` e, em outro terminal, `node teste/cenario.mjs` (banco em memória e Asaas/Brevo/IA simulados).
Gerar o arquivo para colar: `npm i && node build.mjs`.
