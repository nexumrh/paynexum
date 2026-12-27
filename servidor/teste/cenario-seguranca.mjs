// Desconectar sessões e acesso temporário (27/12/2026). node teste/servir.mjs em outro terminal, depois: node teste/cenario-seguranca.mjs
// Só dados simulados: banco em memória e contas do Firebase falsas.
const B = 'http://localhost:8787';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status, codigo: j.codigo }); return j; }
const falha = async (f) => { try { await f(); return null; } catch (e) { return e; } };
const mexer = (k, o) => fetch(B + '/__mexer?p=' + encodeURIComponent(k), { method: 'POST', body: JSON.stringify(o) });
const doc = async (k) => (await fetch(B + '/__doc/' + k)).json();
const banco = async (c) => (await fetch(B + '/__banco?p=' + encodeURIComponent(c))).json();
const contas = (o) => fetch(B + '/__contas', { method: 'POST', body: JSON.stringify(o) });
const revog = async () => (await fetch(B + '/__revog')).json();

const DONA = 'Bearer dono:dono@nexum.test|udona|1000';
const SUP = 'Bearer dono:sup@teste.com|usup|1000';
const COM = 'Bearer dono:com@teste.com|ucom|1000';
const SUP2 = 'Bearer dono:sup2@teste.com|usup2|1000';
const d = (r, x, t = DONA) => api('/api/dono/' + r, x, t);

await mexer('plataforma/equipe', { membros: { 'sup@teste.com': { papel: 'suporte', nome: 'Ana Suporte', ativo: true }, 'com@teste.com': { papel: 'comercial', nome: 'Caio Comercial', ativo: true }, 'sup2@teste.com': { papel: 'suporte', nome: 'Bia', ativo: true, exige2: true, ok2: 999 } } });
await mexer('users/rhA', { tipo: 'rh', role: 'admin', ativo: true, tenantId: 't_rh1', email: 'maria@bemviver.test', nome: 'Maria RH', exige2: true, ok2: 1 });
await mexer('users/rhB', { tipo: 'rh', role: 'rh', ativo: true, tenantId: 't_rh1', email: 'joao@bemviver.test', nome: 'João RH' });
await mexer('users/colA', { tipo: 'colab', ativo: true, tenantId: 't_rh1', email: 'c1.v1.t_rh1@colab.nexum.app', colabId: 'k1' });
await mexer('tenants/t_rh1/colab/k1', { nome: 'Carla Colaboradora', salario: 2000 });
await contas({ rhA: { email: 'maria@bemviver.test', nome: 'Maria' }, rhB: { email: 'joao@bemviver.test' }, colA: { email: 'c1.v1.t_rh1@colab.nexum.app' }, usup: { email: 'sup@teste.com' }, udona: { email: 'dono@nexum.test' } });

// ---------- quem pode
ok((await d('segEu')).dona === true, 'a proprietária é reconhecida como dona');
ok((await d('segEu', {}, SUP)).dona === false, 'o Suporte entra, sem ser dona');
let e = await falha(() => d('segEu', {}, COM)); ok(e?.status === 403, 'o Comercial não usa estas ferramentas');
e = await falha(() => d('segEu', {}, SUP2)); ok(e?.status === 403 && e.codigo === 'dupla', 'Suporte com a verificação em duas etapas pendente não usa');
e = await falha(() => d('segEu', {}, 'Bearer dono:estranho@x.test|ux|1')); ok(e?.status === 403, 'e-mail de fora não entra');
e = await falha(() => d('segEu', {}, '')); ok(e?.status === 401, 'sem login não entra');

// ---------- busca
let r = await d('segBuscar', { tenantId: 't_rh1' }, SUP);
ok(r.itens.length === 4 && r.itens[0].tipo === 'rh' && r.itens.at(-1).tipo === 'colab', 'lista os logins da empresa, RH primeiro');
ok(r.itens.find((x) => x.uid === 'colA')?.nome === 'Carla Colaboradora', 'mostra o nome do funcionário do Portal');
ok(!JSON.stringify(r).includes('2000'), 'não devolve salário nem dados do cadastro');
r = await d('segBuscar', { q: 'MARIA@bemviver.test' }, SUP);
ok(r.itens.length === 1 && r.itens[0].uid === 'rhA' && r.itens[0].empresa === 'Clínica Bem Viver', 'acha pelo e-mail, com a empresa');

// ---------- desconectar
e = await falha(() => d('segDesconectar', { uid: 'rhB', motivo: 'curto' }, SUP)); ok(e?.status === 400, 'exige motivo de pelo menos 10 letras');
r = await d('segDesconectar', { uid: 'rhB', motivo: 'Celular roubado, cliente pediu por telefone' }, SUP);
ok(r.ok && (await revog()).includes('rhB'), 'derruba o login de João em todos os aparelhos');
ok((await doc('users/rhB')).sairAntes > 0, 'marca a hora para o RH aberto sair na hora');
const logs = await banco('segLog'); ok(logs.some((x) => x.acao === 'desconectar' && x.por.email === 'sup@teste.com' && /roubado/.test(x.motivo)), 'registra quem fez e o motivo');
ok((await banco('logEquipe')).some((x) => x.acao === 'seg-desconectar'), 'aparece no registro da equipe');
ok((await banco('tenants/t_rh1/audit')).some((x) => /desconectou o login de João/.test(x.acao)), 'a empresa vê na auditoria dela');
ok((await banco('pay_notificacoes')).some((x) => /desconectado/.test(x.titulo)), 'a proprietária é avisada quando a equipe desconecta');
e = await falha(() => d('segDesconectar', { uid: 'usup', motivo: 'teste de proteção da conta' }, SUP)); ok(e?.status === 403, 'o Suporte não desconecta conta da equipe');
e = await falha(() => d('segDesconectar', { uid: 'udona', motivo: 'teste de proteção da conta' }, SUP)); ok(e?.status === 403, 'o Suporte não desconecta a proprietária');
r = await d('segDesconectar', { uid: 'usup', motivo: 'Pessoa saiu da equipe hoje' }); ok(r.ok, 'a proprietária desconecta alguém da equipe');
e = await falha(() => d('segDesconectar', { uid: 'naoexiste', motivo: 'login que não existe' }, SUP)); ok(e?.status === 404, 'login que não existe dá erro claro');

// ---------- acesso temporário: pedido
e = await falha(() => d('segTempPedir', { uid: 'rhB', motivo: 'Perdeu o celular do e-mail' }, SUP)); ok(e?.status === 400 && /não está ligada/.test(e.message), 'sem verificação ligada não precisa de link');
e = await falha(() => d('segTempPedir', { uid: 'colA', motivo: 'Perdeu o celular do e-mail' }, SUP)); ok(e?.status === 400, 'funcionário do Portal não tem acesso temporário');
r = await d('segTempPedir', { uid: 'rhA', motivo: 'Perdeu o celular onde lia o e-mail' }, SUP); const id1 = r.id;
ok(!!id1, 'o Suporte pede acesso temporário para Maria');
e = await falha(() => d('segTempPedir', { uid: 'rhA', motivo: 'Pedido repetido de novo' }, SUP)); ok(e?.status === 400 && /aguardando/.test(e.message), 'não deixa dois pedidos abertos para o mesmo login');
ok((await d('segEu')).pendentes === 1, 'a proprietária vê 1 pedido aguardando');
let l = await d('segTempLista', {}, SUP); ok(l.itens.length === 1 && l.itens[0].status === 'pendente' && !('tokenHash' in l.itens[0]), 'o Suporte vê o próprio pedido, sem o resumo do link');
e = await falha(() => d('segTempAprovar', { id: id1 }, SUP)); ok(e?.status === 403, 'o Suporte não aprova');
e = await falha(() => d('segHistorico', {}, SUP)); ok(e?.status === 403, 'o Suporte não vê o histórico completo');

// ---------- aprovação
r = await d('segTempAprovar', { id: id1 });
const link = r.link; ok(/^https:\/\/rh\.nexumdp\.com\.br\/\?acessoTemp=/.test(link) && r.expira - Date.now() > 59 * 60e3, 'a proprietária aprova e recebe o link de 1 hora');
const codigo = link.split('acessoTemp=')[1], tokenParte = codigo.split('.')[1];
const salvo = await doc('segAcessosTemp/' + id1);
ok(!JSON.stringify(salvo).includes(tokenParte) && salvo.tokenHash.length === 64, 'o link não fica gravado, só o resumo');
e = await falha(() => d('segTempAprovar', { id: id1 })); ok(e?.status === 400, 'não aprova duas vezes');

// ---------- uso do link
const MARIA = 'Bearer dono:maria@bemviver.test|rhA|5555', JOAO = 'Bearer dono:joao@bemviver.test|rhB|7777';
e = await falha(() => api('/api/rh/acessoTemp', { codigo })); ok(e?.status === 401, 'sem login o link não serve');
e = await falha(() => api('/api/rh/acessoTemp', { codigo }, JOAO)); ok(e?.status === 400 && /outro login/.test(e.message), 'outro login não usa o link de Maria');
e = await falha(() => api('/api/rh/acessoTemp', { codigo: codigo.slice(0, -2) + 'xx' }, MARIA)); ok(e?.status === 400, 'link alterado não serve');
r = await api('/api/rh/acessoTemp', { codigo }, MARIA); ok(r.ok, 'Maria entra com o link');
ok((await doc('users/rhA')).ok2 === 5555, 'libera só aquela entrada (hora do login dela)');
e = await falha(() => api('/api/rh/acessoTemp', { codigo }, MARIA)); ok(e?.status === 400 && /já foi usado/.test(e.message), 'o link não pode ser usado de novo');
ok((await doc('segAcessosTemp/' + id1)).status === 'usado', 'pedido fica como usado');
ok((await banco('segLog')).some((x) => x.acao === 'temp-usado'), 'registra o uso');
ok((await banco('segLog')).some((x) => x.acao === 'temp-outro-login'), 'registra a tentativa com outro login');

// ---------- recusa, cancelamento e vencimento
r = await d('segTempPedir', { uid: 'rhA', motivo: 'Perdeu o celular outra vez' }, SUP); const id2 = r.id;
e = await falha(() => d('segTempRecusar', { id: id2, motivo: 'x' })); ok(e?.status === 400, 'recusar exige motivo');
await d('segTempRecusar', { id: id2, motivo: 'Confirmar antes com o administrador' }); ok((await doc('segAcessosTemp/' + id2)).status === 'recusado', 'a proprietária recusa com motivo');
r = await d('segTempPedir', { uid: 'rhA', motivo: 'Pedido para cancelar depois' }, SUP); const id3 = r.id;
e = await falha(() => d('segTempCancelar', { id: id3 }, COM)); ok(e?.status === 403, 'quem não pediu não cancela');
await d('segTempCancelar', { id: id3 }, SUP); ok((await doc('segAcessosTemp/' + id3)).status === 'cancelado', 'quem pediu cancela');
r = await d('segTempPedir', { uid: 'rhA', motivo: 'Pedido que vai vencer' }, SUP); const id4 = r.id;
const a4 = await d('segTempAprovar', { id: id4 });
await mexer('segAcessosTemp/' + id4, { expira: Date.now() - 1000 });
e = await falha(() => api('/api/rh/acessoTemp', { codigo: a4.link.split('acessoTemp=')[1] }, MARIA)); ok(e?.status === 400 && /venceu/.test(e.message), 'link com mais de 1 hora não serve');
r = await d('segTempPedir', { uid: 'rhA', motivo: 'Pedido parado há muito tempo' }, SUP); const id5 = r.id;
await mexer('segAcessosTemp/' + id5, { pedidoEm: Date.now() - 25 * 3600e3 });
e = await falha(() => d('segTempAprovar', { id: id5 })); ok(e?.status === 400 && /24 horas/.test(e.message), 'pedido parado mais de 24 horas vence');
r = await d('segTempPedir', { uid: 'rhA', motivo: 'Pedido para tentar adivinhar' }, SUP); const id6 = r.id;
const a6 = await d('segTempAprovar', { id: id6 }); const c6 = a6.link.split('acessoTemp=')[1];
await mexer('segLimites/usar_rhA', { n: 0, ate: 0 });
for (let i = 0; i < 5; i++) await falha(() => api('/api/rh/acessoTemp', { codigo: c6.split('.')[0] + '.' + 'A'.repeat(43) }, MARIA));
ok((await doc('segAcessosTemp/' + id6)).status === 'bloqueado', '5 tentativas erradas bloqueiam o link');
e = await falha(() => api('/api/rh/acessoTemp', { codigo: c6 }, MARIA)); ok(e?.status === 400 || e?.status === 429, 'depois de bloqueado, nem o link certo serve');

const h = await d('segHistorico'); ok(h.itens.length >= 10, 'a proprietária vê o histórico');
const s = await (await fetch(B + '/saude')).json(); ok(s.seguranca === 'SEG-27-dez', '/saude mostra seguranca SEG-27-dez');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
