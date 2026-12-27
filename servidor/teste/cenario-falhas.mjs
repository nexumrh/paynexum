// Falhas de pagamento (27/12/2026). node teste/servir.mjs em outro terminal, depois: node teste/cenario-falhas.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
async function senhaDoEmail(para) { const l = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }
const TIT = { nome: 'Mariana Souza', cpfCnpj: '12345678909', email: 'm@cell.test', telefone: '45999990001', cep: '85851000', numeroEndereco: '120' };
const RECUSADO = { nome: 'RECUSADO', numero: '5555555555554444', mes: '12', ano: '30', cvv: '321' };

await dono('liberacaoAuto', { ligada: false }).catch(() => null);
await dono('sincronizar');
const cl = (await dono('clientes')).itens;
const A = cl.find((c) => c.nome.startsWith('Clínica')), Bc = cl.find((c) => c.nome.startsWith('Auto Peças'));
await dono('acesso', { acao: 'liberar', matriculas: [A.matricula, Bc.matricula] });
async function entrar(c, email) { const sp = await senhaDoEmail(email); const e = await api('/api/entrar', { matricula: c.matricula, senha: sp }); return 'Bearer ' + (await api('/api/trocarSenha', { atual: sp, nova: 'NexumForte9' }, 'Bearer ' + e.token)).token; }
const TA = await entrar(A, 'rh@bemviver.test'), TB = await entrar(Bc, 'contato@autopecas.test');
const fa = await dono('criarFatura', { matricula: A.matricula, valor: 189, vencimento: '2027-01-10', descricao: 'Teste A', boleto: false });
const fb = await dono('criarFatura', { matricula: Bc.matricula, valor: 189, vencimento: '2027-01-10', descricao: 'Teste B', boleto: false });

let r = await dono('falhas', { dias: 7 });
ok(Array.isArray(r.itens) && r.itens.length === 0 && r.versao === 'FP-27-dez', 'rota do dono responde vazia no começo');
ok(r.config.limite === 5 && r.config.janelaMin === 60 && r.config.ligado === true, 'aviso padrão: 5 clientes em 60 minutos');
r = await dono('falhas', { salvar: { limite: 1, janelaMin: 5, ligado: true } });
ok(r.config.limite === 2 && r.config.janelaMin === 10, 'valores fora do limite são ajustados (mínimo 2 clientes, 10 minutos)');
await dono('falhas', { salvar: { limite: 2, janelaMin: 60 } });

let msg = ''; try { await api('/api/cartaoSalvar', { cartao: { nome: 'MARIANA SOUZA', numero: '4111111111111112', mes: '12', ano: '30', cvv: '123' }, titular: TIT }, TA); } catch (e) { msg = e.message; }
ok(/inválido/.test(msg), 'o cliente continua recebendo o erro de sempre');
try { await api('/api/pagarCartao', { id: fa.id, cartao: RECUSADO, titular: TIT }, TA); ok(false, 'recusa passou'); } catch (e) { ok(e.status === 402, 'cartão recusado continua 402 para o app'); }
try { await api('/api/pagar', { id: 'nao-existe' }, TA); } catch (e) { }
await api('/api/falhaApp', { tipo: 'pix', mensagem: 'Sem internet ao abrir o PIX', fatura: fa.id, rota: 'pagar' }, TA);
r = await dono('falhas', { dias: 7 });
const doA = r.itens.filter((x) => x.matricula === A.matricula);
ok(doA.some((x) => x.categoria === 'DADOS' && x.tipo === 'CARTAO' && x.rota === 'cartaoSalvar'), 'cartão digitado errado entra como dado digitado errado');
ok(doA.some((x) => x.categoria === 'RECUSADO' && x.tipo === 'CARTAO' && x.fatura === fa.id), 'cartão recusado entra com a fatura');
ok(!r.itens.some((x) => x.rota === 'pagar' && x.onde === 'servidor'), 'fatura que não existe não conta como falha');
ok(doA.some((x) => x.onde === 'app' && x.tipo === 'PIX' && x.categoria === 'REDE'), 'falha contada pelo app entra como sem internet');
ok(doA.every((x) => x.origem === 'NEXUM_RH'), 'grava o sistema do cliente');
let notif = (await dono('notificacoes')).itens || [];
ok(!notif.some((n) => n.tipo === 'falhas'), 'um cliente só não gera aviso');

try { await api('/api/pagarCartao', { id: fb.id, cartao: RECUSADO, titular: TIT }, TB); } catch (e) { }
notif = (await dono('notificacoes')).itens || [];
const av = notif.filter((n) => n.tipo === 'falhas');
ok(av.length === 1 && /cartão: 2 clientes em 60 minutos/.test(av[0].titulo), 'dois clientes com cartão recusado: aviso em Notificações (' + (av[0]?.titulo || 'nenhum') + ')');
r = await dono('falhas', { dias: 1 });
ok(r.alerta?.ativo === true && r.alerta.clientes === 2 && r.alerta.tipo === 'CARTAO' && r.alerta.avisadoEm > 0, 'tela do dono mostra o alerta ativo');
try { await api('/api/pagarCartao', { id: fb.id, cartao: RECUSADO, titular: TIT }, TB); } catch (e) { }
notif = (await dono('notificacoes')).itens || [];
ok(notif.filter((n) => n.tipo === 'falhas').length === 1, 'não repete o aviso dentro da mesma janela');
await dono('falhas', { salvar: { ligado: false, limite: 2, janelaMin: 60 } });
r = await dono('falhas', { dias: 1 });
ok(r.alerta && r.alerta.ativo === false, 'aviso desligado: alerta não aparece como ativo');

let semLogin = 0; try { await api('/api/falhaApp', { tipo: 'PIX', mensagem: 'x' }); } catch (e) { semLogin = e.status; } ok(semLogin === 401, 'sem login não grava falha');
let semDono = 0; try { await api('/api/dono/falhas', {}, 'Bearer dono:estranho@x.test'); } catch (e) { semDono = e.status; } ok(semDono === 403, 'quem não é dono não lê as falhas');
for (let i = 0; i < 22; i++) await api('/api/falhaApp', { tipo: 'PIX', mensagem: 'repetida ' + i }, TA);
r = await dono('falhas', { dias: 1 });
ok(r.itens.filter((x) => x.matricula === A.matricula && x.onde === 'app').length === 20, 'no máximo 20 falhas do app por cliente por hora');
const s = await (await fetch(B + '/saude')).json(); ok(s.falhas === 'FP-27-dez', '/saude mostra falhas FP-27-dez');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
