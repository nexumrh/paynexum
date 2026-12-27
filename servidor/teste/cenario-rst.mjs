// Recrutamento terceirizado ligado ao NEXUM PAY (27/12/2026, RST-27-dez): cada candidato enviado e cada contratado vira
// uma cobrança pendente, uma só por pessoa, e só vira fatura com a aprovação do Solution.
// node teste/servir.mjs em outro terminal (com o mock-admin.js dos testes de segurança), depois: node teste/cenario-rst.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test', FIN = 'Bearer dono:fin@teste.com', SUP = 'Bearer dono:sup@teste.com', COORD = 'Bearer dono:coord@teste.com';
let falhas = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status, codigo: j.codigo }); return j; }
const dono = (r, d, t = DONO) => api('/api/dono/' + r, d, t);
const falha = async (fn) => { try { await fn(); return 0; } catch (e) { return e.status || 1; } };
const mexer = (k, o) => fetch(B + '/__mexer?p=' + encodeURIComponent(k), { method: 'POST', body: JSON.stringify(o) });
const doc = async (k) => (await fetch(B + '/__doc/' + k)).json();
const banco = async (c) => (await fetch(B + '/__banco?p=' + encodeURIComponent(c))).json();
const log = async () => (await fetch(B + '/__log')).json();
const hj = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), agoraIso = () => new Date().toISOString();

await mexer('plataforma/equipe', { membros: { 'sup@teste.com': { papel: 'suporte', nome: 'Ana Suporte', ativo: true }, 'fin@teste.com': { papel: 'financeiro', nome: 'Bia Financeiro', ativo: true }, 'coord@teste.com': { papel: 'coordenador', nome: 'Caio Coordenador', ativo: true } } });
const cli = async (nome, docx, email) => (await dono('salvarCliente', { nome, responsavel: 'Resp ' + nome, telefone: '45999991' + String(Math.floor(Math.random() * 900 + 100)), email, doc: docx, cobrar: false })).matricula;
const MRH = await cli('Auto Peças Iguaçu', '55666777000181', 'financeiro@autopecas.test');
await mexer('pay_indice/NEXUM_RH_t_rh2', { matricula: MRH });
const MCNPJ = await cli('Mercado Bom Preço', '11444777000161', 'contas@bompreco.test');
const MOUTRO = await cli('Ótica Visão', '45723174000110', 'otica@visao.test');

const cand = (id, nome, o = {}) => ({ id, nome, telefone: '', email: '', vaga: 'Vendedor', parecer: 'Experiência em loja', status: 'apresentado', em: agoraIso(), porNome: 'Eva Recrutadora', ...o });
// pedido 1: empresa do NEXUM RH (tid)
await mexer('rsTerceirizado/p1', { numero: 'RST-2026-0001', origem: 'rh', tid: 't_rh2', empresa: 'Auto Peças Iguaçu', cnpj: '55.666.777/0001-81', email: 'rh@autopecas.test', whatsapp: '45999990005', responsavel: 'Paulo', status: 'andamento', em: agoraIso(),
  candidatos: [cand('c1', 'Ana Souza', { email: 'ana@x.test', telefone: '(45) 99888-0001' }), cand('c2', 'Bruno Lima', { email: 'bruno@x.test', status: 'contratado', decididoEm: agoraIso(), decididoPor: 'Paulo' }), cand('c3', 'Carla Dias', { status: 'recusado', telefone: '45998880003' }),
    cand('c0', 'Antigo Silva', { em: '2026-12-01T12:00:00.000Z', email: 'antigo@x.test' })] });
// pedido 2: pelo site, sem NEXUM RH: o cliente é achado pelo CNPJ
await mexer('rsTerceirizado/p2', { numero: 'RST-2026-0002', origem: 'site', empresa: 'Mercado Bom Preço', cnpj: '11444777000161', whatsapp: '45999990006', status: 'andamento', em: agoraIso(), candidatos: [cand('d1', 'Diego Rocha', { appId: 'app9', status: 'contratado', contratadoEm: agoraIso() })] });
// pedido 3: pelo site, empresa sem cadastro no NEXUM PAY
await mexer('rsTerceirizado/p3', { numero: 'RST-2026-0003', origem: 'site', empresa: 'Padaria Nova', cnpj: '99888777000166', whatsapp: '45999990007', status: 'andamento', em: agoraIso(), candidatos: [cand('e1', 'Elisa Prado', { email: 'elisa@x.test' })] });
// pedido 4: candidato apresentado antes de 27/12 e contratado depois
await mexer('rsTerceirizado/p4', { numero: 'RST-2026-0004', origem: 'rh', tid: 't_rh2', empresa: 'Auto Peças Iguaçu', status: 'andamento', em: '2026-12-10T12:00:00.000Z', candidatos: [cand('f1', 'Fábio Gomes', { em: '2026-12-10T12:00:00.000Z', status: 'contratado', decididoEm: agoraIso() })] });

// ---------------- 1. pendências criadas sozinhas
ok(await falha(() => dono('rstFila', {}, SUP)) === 403, 'suporte não vê as cobranças da seleção terceirizada');
let F = await dono('rstFila', { atualizar: true }, FIN);
const ped = (id) => F.pedidos.find((p) => p.pedidoId === id), it = (pid, nome, tipo) => ped(pid)?.itens.find((x) => x.candidato.nome === nome && x.tipo === tipo);
ok(F.versao === 'RST-27-dez' && F.precos.candidato.preco === 200 && F.precos.contratado.preco === 400, 'preços vêm do catálogo do Solution: R$ 200 por candidato e R$ 400 por contratado');
ok(ped('p1')?.itens.length === 4, 'pedido 1: 3 candidatos apresentados e 1 contratado viram 4 cobranças pendentes');
ok(it('p1', 'Ana Souza', 'candidato') && it('p1', 'Bruno Lima', 'contratado') && it('p1', 'Carla Dias', 'candidato'), 'quem a empresa não aprovou também conta como apresentado');
ok(!it('p1', 'Antigo Silva', 'candidato'), 'candidato apresentado antes de 27/12 fica fora (já cobrado à mão antes)');
ok(ped('p1').itens.every((x) => x.situacao === 'PENDENTE'), 'nada é cobrado sozinho: tudo espera a aprovação');
ok(ped('p1').cliente?.matricula === MRH && /NEXUM RH/.test(ped('p1').cliente.por), 'cliente achado pela empresa do NEXUM RH');
ok(ped('p2').cliente?.matricula === MCNPJ && /CNPJ/.test(ped('p2').cliente.por), 'pedido do site: cliente achado pelo CNPJ');
ok(ped('p2').itens.length === 2, 'contratado sem passar pela lista de apresentados também gera as duas cobranças (apresentado e contratado)');
ok(ped('p3') && !ped('p3').cliente, 'empresa sem cadastro no NEXUM PAY fica sem cliente sugerido');
ok(ped('p4')?.itens.length === 1 && ped('p4').itens[0].tipo === 'contratado', 'apresentado antes de 27/12 e contratado agora: só a cobrança da contratação');
ok(F.resumo.pendentes === 8 && F.resumo.valorPendente === 200 * 5 + 400 * 3, 'resumo: 8 pendentes, R$ 2.200 esperando aprovação');
let faturas = await banco('pay_faturas');
ok(!faturas.some((f) => f.servico && /seleção|Seleção/.test(f.descricao || '')), 'nenhuma fatura criada antes da aprovação');
const p1 = await doc('rsTerceirizado/p1');
ok(p1.payCobranca?.c2?.contratado === 'PENDENTE' && p1.payCobranca?.c1?.candidato === 'PENDENTE', 'o pedido mostra a situação de cada cobrança (payCobranca)');
ok(!JSON.stringify(await banco('pay_rst')).includes('ana@x.test'), 'a pendência não guarda o e-mail nem o telefone do candidato');

// ---------------- 2. a mesma pessoa enviada de novo não gera outra cobrança
await mexer('rsTerceirizado/p1', { candidatos: [...p1.candidatos, cand('c4', 'Ana  Souza', { email: 'ANA@x.test', vaga: 'Caixa' }), cand('c5', 'Carla Dias', { telefone: '+55 45 99888-0003', vaga: 'Estoquista' })] });
F = await dono('rstFila', { atualizar: true }, FIN);
ok(ped('p1').itens.length === 4, 'Ana e Carla enviadas de novo (outra vaga) não geram cobrança nova');
ok(it('p1', 'Ana Souza', 'candidato').repetido === 1, 'a cobrança marca que a pessoa foi enviada de novo');
F = await dono('rstFila', { atualizar: true }, FIN); ok(F.resumo.pendentes === 8 && F.sincronizacao.novos === 0, 'sincronizar de novo não repete nada');

// ---------------- 3. conferir e aprovar
const ids1 = ped('p1').itens.map((x) => x.id);
const conf = await dono('rstAprovar', { ids: ids1, conferir: true }, FIN);
ok(conf.conferir && conf.matricula === MRH && conf.total === 1000 && conf.linhas.length === 2, 'conferir mostra o cliente e o total (3 x 200 + 1 x 400) sem criar nada');
ok((await banco('pay_faturas')).length === faturas.length, 'conferir não cria fatura');
ok(await falha(() => dono('rstAprovar', { ids: ids1 }, SUP)) === 403, 'suporte não aprova cobrança');
ok(await falha(() => dono('rstAprovar', { ids: [ids1[0], ped('p2').itens[0].id] }, FIN)) === 400, 'aprova um pedido de cada vez');
const ap = await dono('rstAprovar', { ids: ids1, vencimento: hj }, FIN);
const fat = await doc('pay_faturas/' + ap.fatura);
ok(fat && fat.tipo === 'AVULSA' && fat.valor === 1000 && fat.matricula === MRH && fat.situacao === 'ABERTA', 'aprovar cria uma fatura avulsa de R$ 1.000 no NEXUM PAY do cliente');
ok(/Seleção terceirizada RST-2026-0001/.test(fat.descricao) && fat.servico?.itens?.length === 4 && fat.rst?.length === 4, 'a fatura diz o pedido, os candidatos e as cobranças');
ok(!!fat.asaas?.id && ap.boleto, 'boleto e PIX gerados como nas outras faturas (Asaas simulado)');
ok(ap.envio.email.ok && (await log()).some((l) => l[0] === 'brevo' && /seleção terceirizada/i.test(String(l[1])) && l[3] === 'financeiro@autopecas.test'), 'o cliente recebe o e-mail da cobrança');
ok(ap.whatsapp.numero.startsWith('55') && /R\$\s?1\.000/.test(ap.whatsapp.texto) && /Bruno Lima/.test(ap.whatsapp.texto) && ap.whatsapp.texto.includes(ap.link), 'texto do WhatsApp pronto com valor, nomes e link para quem aprovou enviar');
const rst1 = (await banco('pay_rst')).filter((x) => x.pedidoId === 'p1');
ok(rst1.every((x) => x.situacao === 'COBRADO' && x.fatura === ap.fatura && x.decididoPor === 'Bia Financeiro'), 'as 4 ficam cobradas com quem aprovou');
ok((await doc('rsTerceirizado/p1')).payCobranca.c2.contratado === 'COBRADO', 'o pedido mostra que foi cobrado');
ok(await falha(() => dono('rstAprovar', { ids: ids1 }, COORD)) === 409, 'aprovar de novo não cria outra fatura');
const hist = await dono('historicoSolution', {}, DONO);
ok(hist.itens.some((x) => x.tipos.includes('servico') && /Seleção terceirizada/.test(x.resumo) && x.por === 'Bia Financeiro'), 'fica no Histórico do Solution');
const sv = await dono('servicos', {}, DONO);
ok(sv.cobrancas.some((c) => c.id === ap.fatura), 'aparece em Serviços extras do Portal do Dono');

// ---------------- 4. empresa desfaz a contratação antes da aprovação
const p2 = await doc('rsTerceirizado/p2');
await mexer('rsTerceirizado/p2', { candidatos: p2.candidatos.map((c) => ({ ...c, status: 'recusado', decididoPor: 'Gerente' })) });
F = await dono('rstFila', { atualizar: true }, FIN);
ok(/Não aprovado/.test(it('p2', 'Diego Rocha', 'contratado').aviso) && it('p2', 'Diego Rocha', 'contratado').situacao === 'PENDENTE', 'contratação desfeita: a cobrança fica com um aviso e o Solution decide');

// ---------------- 5. sem cobrança, voltar e config
const idK = it('p2', 'Diego Rocha', 'contratado').id;
ok(await falha(() => dono('rstRecusar', { ids: [idK], motivo: 'x' }, FIN)) === 400, 'sem cobrança pede o motivo');
await dono('rstRecusar', { ids: [idK], motivo: 'Contratação desfeita pela empresa' }, COORD);
F = await dono('rstFila', {}, FIN);
ok(it('p2', 'Diego Rocha', 'contratado').situacao === 'RECUSADO' && /desfeita/.test(it('p2', 'Diego Rocha', 'contratado').motivo), 'coordenação marca sem cobrança com o motivo');
ok(await falha(() => dono('rstVoltar', { ids: [idK] }, FIN)) === 403, 'só a proprietária volta para pendente');
await dono('rstVoltar', { ids: [idK] }); F = await dono('rstFila', {}, FIN);
ok(it('p2', 'Diego Rocha', 'contratado').situacao === 'PENDENTE', 'a proprietária volta para esperar aprovação');

// ---------------- 6. cliente sem cadastro e preço no catálogo
const idE = ped('p3').itens[0].id;
let e3 = null; try { await dono('rstAprovar', { ids: [idE] }, FIN); } catch (e) { e3 = e; }
ok(e3 && e3.codigo === 'semCliente', 'empresa sem cadastro no NEXUM PAY: pede a matrícula');
ok(await falha(() => dono('rstAprovar', { ids: [idE], matricula: 'M9999999' }, FIN)) === 404, 'matrícula que não existe é recusada');
const cat = (await dono('servicos', {}, DONO)).servicos;
await dono('servicos', { salvar: cat.map((s) => (s.id === 'rs_candidato' ? { ...s, preco: 0 } : s)) });
ok(await falha(() => dono('rstAprovar', { ids: [idE], matricula: MOUTRO }, FIN)) === 400, 'serviço sem preço no catálogo não é cobrado');
await dono('servicos', { salvar: cat });
const ap3 = await dono('rstAprovar', { ids: [idE], matricula: MOUTRO, obs: 'Padaria cadastrada como Ótica' }, FIN);
ok((await doc('pay_faturas/' + ap3.fatura)).valor === 200 && ap3.matricula === MOUTRO, 'com a matrícula informada à mão, cobra R$ 200');

// ---------------- 7. rotina de hora em hora e configuração
await mexer('rsTerceirizado/p3', { candidatos: [...(await doc('rsTerceirizado/p3')).candidatos, cand('e2', 'Gustavo Reis', { email: 'gus@x.test' })] });
await mexer('pay_config/estado', { rstSincEm: 0 });
await fetch(B + '/__rotinas');
for (let i = 0; i < 40 && !(await banco('pay_rst')).some((x) => x.candidato.nome === 'Gustavo Reis'); i++) await new Promise((r) => setTimeout(r, 250));
ok((await banco('pay_rst')).some((x) => x.pedidoId === 'p3' && x.candidato.nome === 'Gustavo Reis' && x.situacao === 'PENDENTE'), 'a rotina de hora em hora cria a pendência sem ninguém abrir a tela');
ok(await falha(() => dono('rstConfig', { ligado: false }, FIN)) === 403, 'equipe não muda a configuração');
await dono('rstConfig', { ligado: false });
await mexer('rsTerceirizado/p3', { candidatos: [...(await doc('rsTerceirizado/p3')).candidatos, cand('e3', 'Helena Cruz')] });
F = await dono('rstFila', { atualizar: true }, FIN);
ok(F.sincronizacao.desligado && !(await banco('pay_rst')).some((x) => x.candidato.nome === 'Helena Cruz'), 'desligada, não cria cobrança nova');
await dono('rstConfig', { ligado: true });

console.log(`\n${n - falhas} de ${n} certos`); process.exit(falhas ? 1 : 0);
