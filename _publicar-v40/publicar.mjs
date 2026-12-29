// Publica no worker nexumpay o item 3 da v40 (COLAR-TUDO-29-dez-v40, rotinas e sincronização divididas), só o código:
// bindings, segredos, variáveis e gatilhos ficam como estão (PUT /content).
// Roda no Workers Builds do Cloudflare. Confere o SHA-256 antes e depois.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const CONTA = process.env.CLOUDFLARE_ACCOUNT_ID || '54977caacf6ec3cc8343cd85a40da21f';
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const WORKER = 'nexumpay';
const SHA_V38 = '9e522429bcadc0cdc325280791c6adb5523fa6b82c34f3af8dc3462682de7369';
const SHA_V35 = 'd6328aa1275f25a8edeca64c2eb00d86637434221be44b5645613e265f592e71';
const API = `https://api.cloudflare.com/client/v4/accounts/${CONTA}/workers/scripts/${WORKER}`;
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

function parteDoModulo(raw) {
  const b = raw.slice(2, raw.indexOf('\r\n'));
  const part = raw.split('--' + b).filter((p) => p.trim() && p.trim() !== '--')[0];
  let corpo = part.slice(part.indexOf('\r\n\r\n') + 4);
  if (corpo.endsWith('\r\n')) corpo = corpo.slice(0, -2);
  return corpo;
}
async function noAr() {
  const r = await fetch(`${API}/content/v2`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!r.ok) throw new Error('ler código no ar: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 300));
  return parteDoModulo(await r.text());
}

if (!TOKEN) { console.error('Sem CLOUDFLARE_API_TOKEN no ambiente do build.'); process.exit(1); }
const novo = readFileSync(new URL('./servidor.js', import.meta.url), 'utf8');
if (sha(novo) !== SHA_V38) { console.error('servidor.js não é o item 3 da v38: ' + sha(novo)); process.exit(1); }
const atual = await noAr();
const shaAtual = sha(atual);
console.log('no ar antes:', shaAtual, shaAtual === SHA_V35 ? '(v35)' : shaAtual === SHA_V38 ? '(já é a v38)' : '(outra versão)');
if (shaAtual === SHA_V38) { console.log('Nada a fazer.'); process.exit(0); }
if (shaAtual !== SHA_V35) { console.error('O código no ar não é a v35 esperada; parei sem publicar.'); process.exit(1); }
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js' })], { type: 'application/json' }));
form.append('worker.js', new Blob([novo], { type: 'application/javascript+module' }), 'worker.js');
const put = await fetch(`${API}/content`, { method: 'PUT', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
const resp = await put.json().catch(() => ({}));
if (!put.ok || !resp.success) { console.error('PUT /content falhou: HTTP ' + put.status + ' ' + JSON.stringify(resp.errors || resp).slice(0, 500)); process.exit(1); }
const depois = sha(await noAr());
console.log('no ar depois:', depois, depois === SHA_V38 ? 'CONFERE com a v38' : 'NÃO CONFERE');
process.exit(depois === SHA_V38 ? 0 : 1);
