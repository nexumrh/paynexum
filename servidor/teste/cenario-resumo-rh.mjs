// Resumo semanal do NEXUM RH por e-mail. Rodar com um servidor novo: node teste/servir.mjs
const B = 'http://localhost:8787', RH2 = 'Bearer dono:adm@autopecas.test|rh2adm', FUNC = 'Bearer dono:func@autopecas.test|rh2func';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status }); return j; }
const mexer = (k, d) => fetch(B + '/__mexer?p=' + encodeURIComponent(k), { method: 'POST', body: JSON.stringify(d) });
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const addD = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const T = 'tenants/t_rh2/';
await mexer(T + 'colab/c1', { nome: 'Ana Paula Souza', status: 'ativo', admissao: '2025-01-10', nascimento: '1995-' + addD(hoje, 2).slice(5) });
await mexer(T + 'colab/c2', { nome: 'Bruno Lima', status: 'ativo', admissao: '2025-03-01' });
await mexer(T + 'colab/c3', { nome: 'Carla Dias', status: 'ativo', admissao: addD(hoje, -44 + 3) }); // 45 dias daqui a 3 dias
await mexer(T + 'colab/c4', { nome: 'Davi Antigo', status: 'desligado', admissao: '2024-01-01' });
await mexer(T + 'ponto/p1', { colabId: 'c1', data: addD(hoje, -2), marc: ['08:00', '12:00'] });
await mexer(T + 'ponto/p2', { colabId: 'c3', data: addD(hoje, -3), marc: ['08:00'] });
await mexer(T + 'docs/d1', { colabId: 'c2', titulo: 'Aviso de férias', status: 'pendente', enviadoEm: addD(hoje, -4) + 'T10:00:00Z' });
await mexer(T + 'docs/d2', { colabId: 'c1', titulo: 'Contrato', status: 'assinado', enviadoEm: addD(hoje, -4) });
await mexer(T + 'solic/s1', { colabId: 'c1', tipo: 'ajuste_ponto', status: 'pendente', criadoEm: addD(hoje, -1) + 'T09:00:00Z' });
await mexer(T + 'ferias/f1', { colabId: 'c2', inicio: addD(hoje, 4), dias: 20 });

let r = await api('/api/rh/resumoSemanal', {}, RH2);
const txt = JSON.stringify(r.resumo.secoes);
ok(r.config.ligado === true && r.emailCadastro === 'contato@autopecas.test', 'vem ligado, para o e-mail do cadastro');
ok(r.resumo.ativos === 3, 'conta só os ativos: ' + r.resumo.ativos);
ok(/Bruno Lima não registrou/.test(txt) && !/Ana Paula Souza não/.test(txt) && !/Davi/.test(txt), 'quem não bateu ponto na semana (sem o desligado)');
ok(/Aviso de férias/.test(txt) && !/Contrato/.test(txt), 'documento sem assinar (o assinado não entra)');
ok(/ajuste ponto/.test(txt), 'pedido do Portal esperando resposta');
ok(/sai de férias/.test(txt) && /1º período da experiência/.test(txt) && /Aniversário de Ana Paula/.test(txt), 'próxima semana: férias, experiência e aniversário');
let e = await api('/api/rh/resumoSemanal', { acao: 'salvar', ligado: false }, FUNC).catch((x) => x);
ok(e.status === 403, 'quem não é administrador não muda o resumo');
r = await api('/api/rh/resumoSemanal', { acao: 'salvar', ligado: true, emails: ['dono@autopecas.test', 'invalido'] }, RH2);
ok(r.config.emails.length === 1 && r.config.emails[0] === 'dono@autopecas.test', 'salva só e-mails válidos');
r = await api('/api/rh/resumoSemanal', { acao: 'enviar' }, RH2);
const log = await (await fetch(B + '/__log')).json(), m = log.filter((l) => l[0] === 'brevo' && /Resumo da semana/.test(l[1])).pop();
ok(r.ok && m && m[3] === 'dono@autopecas.test' && /Bruno Lima/.test(m[4]), 'enviou o e-mail para o endereço escolhido');
ok(r.config.ultimo && r.config.ultimo.ok === true, 'guarda o último envio');
e = await api('/api/rh/resumoSemanal', {}, 'Bearer lixo').catch((x) => x);
ok(e.status === 401, 'sem login do RH: recusa');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
