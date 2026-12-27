// Solution e Portal do Dono (27/12/2026, SOL-27-dez): ligações de cobrança do dia, quem costuma atrasar (lembrete extra),
// catálogo de serviços extras e histórico das ações. node teste/servir.mjs em outro terminal, depois: node teste/cenario-solution.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test', FIN = 'Bearer dono:fin@teste.com', SUP = 'Bearer dono:sup@teste.com', COORD = 'Bearer dono:coord@teste.com';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status }); return j; }
const dono = (r, d, t = DONO) => api('/api/dono/' + r, d, t);
const falha = async (fn) => { try { await fn(); return 0; } catch (e) { return e.status || 1; } };
const mexer = (k, o) => fetch(B + '/__mexer?p=' + encodeURIComponent(k), { method: 'POST', body: JSON.stringify(o) });
const doc = async (k) => (await fetch(B + '/__doc/' + k)).json();
const hj = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const dia = (n) => { const d = new Date(hj + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

await mexer('plataforma/equipe', { membros: { 'sup@teste.com': { papel: 'suporte', nome: 'Ana Suporte', ativo: true }, 'fin@teste.com': { papel: 'financeiro', nome: 'Bia Financeiro', ativo: true }, 'coord@teste.com': { papel: 'coordenador', nome: 'Caio Coordenador', ativo: true } } });
const novo = async (nome, tel) => (await dono('salvarCliente', { nome, responsavel: 'Resp ' + nome, telefone: tel, email: nome.toLowerCase().replace(/\W/g, '') + '@teste.com', doc: DOCS[nd++], cobrar: false })).matricula;
const DOCS = ['11444777000161', '45723174000110', '04252011000110', '33000167000101', '60701190000104']; let nd = 0;
const A = await novo('Loja Alfa', '45999990101'), Bm = await novo('Loja Beta', '45999990102'), Cm = await novo('Loja Gama', '45999990103'), D = await novo('Loja Delta', '45999990104'), E = await novo('Loja Encerrada', '45999990105');
await mexer(`pay_clientes/${E}`, { cancelamento: { em: Date.now() } });
const fat = (id, o) => mexer('pay_faturas/' + id, { origem: 'AVULSO', tipo: 'MENSALIDADE', lembretes: {}, criadoEm: Date.now(), ...o });
await fat('fA', { matricula: A, clienteNome: 'Loja Alfa', competencia: hj.slice(0, 7), descricao: 'Mensalidade', valor: 189, vencimento: hj, situacao: 'ABERTA' });
await fat('fB', { matricula: Bm, clienteNome: 'Loja Beta', competencia: hj.slice(0, 7), descricao: 'Mensalidade', valor: 349, vencimento: dia(-2), situacao: 'ABERTA' });
for (const [i, n] of [[1, 5], [2, 4], [3, 9]]) await fat('fBold' + i, { matricula: Bm, clienteNome: 'Loja Beta', competencia: `2026-0${i + 6}`, valor: 349, vencimento: `2026-0${i + 6}-10`, situacao: 'PAGA', pagoData: `2026-0${i + 6}-${String(10 + n).padStart(2, '0')}`, valorPago: 349 });
await fat('fC', { matricula: Cm, clienteNome: 'Loja Gama', competencia: hj.slice(0, 7), valor: 589, vencimento: dia(-3), situacao: 'ABERTA', cartaoAuto: { tentativas: 2, ultimaEm: Date.now(), erro: 'Cartão recusado pela operadora.' } });
await fat('fD', { matricula: D, clienteNome: 'Loja Delta', competencia: '2026-11', valor: 149, vencimento: dia(-10), situacao: 'ABERTA' });
await fat('fDfut', { matricula: D, clienteNome: 'Loja Delta', competencia: dia(3).slice(0, 7) + 'x', valor: 149, vencimento: dia(3), situacao: 'ABERTA' });
await fat('fDold', { matricula: D, clienteNome: 'Loja Delta', competencia: '2026-09', valor: 149, vencimento: '2026-09-10', situacao: 'PAGA', pagoData: '2026-09-14', valorPago: 149 });
await fat('fE', { matricula: E, clienteNome: 'Loja Encerrada', competencia: hj.slice(0, 7), valor: 99, vencimento: hj, situacao: 'ABERTA' });

// ---------------- 1. ligações do dia
let L = await dono('ligacoesDia');
const ids = (g) => L.grupos[g].map((x) => x.matricula);
ok(ids('hoje').includes(A), 'vence hoje e não pagou entra no grupo de hoje');
ok(ids('atraso').includes(Bm), '2 dias de atraso entra no grupo de 1 a 3 dias');
ok(ids('cartao').includes(Cm) && !ids('atraso').includes(Cm), 'cartão recusado 2 vezes entra só no grupo do cartão');
ok(![...ids('hoje'), ...ids('atraso'), ...ids('cartao')].includes(D), '10 dias de atraso fica fora (está na régua e no bloqueio)');
ok(![...ids('hoje')].includes(E), 'cliente com contrato encerrado fica fora');
const itB = L.grupos.atraso.find((x) => x.matricula === Bm);
ok(itB.whatsapp === '5545999990102' && /Resp/.test(itB.texto) && /\?f=fB/.test(itB.texto) && /R\$\s?349/.test(itB.texto), 'texto pronto com nome, valor e link de pagamento e número do WhatsApp');
ok(/Dono/.test(itB.texto) || /Aqui é/.test(itB.texto), 'texto traz quem está atendendo');
ok(L.total === 3 && L.faltam === 3, 'resumo do dia: 3 ligações, 3 faltam');
ok(await falha(() => dono('ligacoesDia', {}, SUP)) === 403, 'suporte não vê as ligações de cobrança');
const Lf = await dono('ligacoesDia', {}, FIN); ok(Lf.total === 3 && /Bia/.test(Lf.grupos.atraso[0].texto), 'financeiro do Portal da Equipe vê as ligações, com o nome dele no texto');
await dono('ligacaoFeita', { id: itB.id, fatura: itB.fatura, nota: 'Vai pagar à tarde' }, FIN);
L = await dono('ligacoesDia');
const fB = L.grupos.atraso.find((x) => x.matricula === Bm);
ok(fB.feito && fB.feito.por === 'Bia Financeiro' && fB.feito.nota === 'Vai pagar à tarde', '"Já falei" grava quem falou e a anotação');
ok(L.feitos === 1 && L.faltam === 2, 'contagem de feitas e que faltam');
ok(await falha(() => dono('ligacaoFeita', { id: `${dia(-1)}_${Bm}_atraso` }, FIN)) === 400, 'não marca ligação de outro dia');
ok(await falha(() => dono('ligacaoFeita', { id: 'qualquer' }, FIN)) === 400, 'recusa ligação inválida');
ok(await falha(() => dono('ligacaoFeita', { id: itB.id, desfazer: true }, Bearer('outro'))) >= 400, 'quem não é da equipe não desfaz');
ok(await falha(() => dono('ligacaoFeita', { id: L.grupos.hoje[0].id }, SUP)) === 403, 'suporte não marca');
await dono('ligacaoFeita', { id: itB.id, desfazer: true }, COORD); L = await dono('ligacoesDia');
ok(!L.grupos.atraso.find((x) => x.matricula === Bm).feito, 'coordenação desfaz o "Já falei"');
await dono('ligacaoFeita', { id: itB.id, fatura: 'fB' }, FIN);
await dono('ligacoesTextos', { salvar: { hoje: 'Oi {nome}, vence hoje: {link}' } });
L = await dono('ligacoesDia'); ok(/^Oi Resp/.test(L.grupos.hoje[0].texto), 'proprietária muda o texto pronto');
ok(await falha(() => dono('ligacoesTextos', { salvar: { hoje: 'x' } }, FIN)) === 403, 'equipe não muda o texto');

// ---------------- 2. quem costuma atrasar
let at = await dono('atrasadores');
const mk = (m) => at.itens.find((x) => x.matricula === m);
ok(mk(Bm)?.marcado && mk(Bm).atrasos >= 3, 'Beta (3 atrasos) está entre os que costumam atrasar');
ok(mk(D)?.marcado && mk(D).lembreteExtraEm === dia(0), 'Delta marcado, com o lembrete extra para hoje (3 dias antes)');
ok(!mk(A)?.marcado, 'Alfa (sem histórico) não está marcada');
ok(await falha(() => dono('atrasadores', {}, FIN)) === 403, 'equipe não vê a lista de quem atrasa');
at = await dono('atrasadores', { marcar: { matricula: A, valor: 'sim' } }); ok(mk(A)?.marcado && mk(A).manual === 'sim', 'marcar à mão coloca na lista');
at = await dono('atrasadores', { marcar: { matricula: Bm, valor: 'nao' } }); ok(!mk(Bm)?.marcado, 'tirar à mão tira da lista');
at = await dono('atrasadores', { salvar: { diasAntes: 3, minAtrasos: 2, ultimas: 6, texto: 'Oi {nome}! Lembrete especial: {valor} vence em {vencimento}. {link}' } });
ok(at.config.diasAntes === 3 && at.texto.startsWith('Oi {nome}! Lembrete especial'), 'regras e texto do lembrete extra salvos');
const logAntes = (await (await fetch(B + '/__log')).json()).length;
await dono('rotinas');
const fd = await doc('pay_faturas/fDfut');
ok(!!fd.lembretes?.[`lembrete_extra_${hj}`], 'rotina diária mandou o lembrete extra para quem costuma atrasar');
const novos = (await (await fetch(B + '/__log')).json()).slice(logAntes).filter((x) => x[0] === 'brevo' && /Lembrete de vencimento/.test(x[1] || '') && String(x[3]).includes('lojadelta'));
ok(novos.length === 1, 'e-mail do lembrete extra saiu uma vez para a Delta');
const fa = await doc('pay_faturas/fA'); ok(!fa.lembretes?.[`lembrete_extra_${hj}`], 'quem vence hoje não recebe o extra (a régua já avisa)');
await dono('rotinas'); const fd2 = await doc('pay_faturas/fDfut'); ok(Object.keys(fd2.lembretes).filter((k) => k.startsWith('lembrete_extra')).length === 1, 'rodar de novo no mesmo dia não repete');

// ---------------- 3. catálogo de serviços extras
let sv = await dono('servicos');
ok(sv.servicos.find((s) => s.id === 'rs_candidato')?.preco === 200 && sv.servicos.find((s) => s.id === 'rs_contratado')?.preco === 400, 'catálogo começa com recrutamento por candidato 200 e por contratado 400');
ok(await falha(() => dono('cobrarServico', { servico: 'implantacao', matricula: A })) === 400, 'não cobra serviço sem preço definido');
sv = await dono('servicos', { salvar: sv.servicos.map((s) => (s.id === 'implantacao' ? { ...s, preco: 500 } : s)) });
ok(sv.servicos.find((s) => s.id === 'implantacao').preco === 500, 'proprietária define o preço da implantação');
const cs = await dono('cobrarServico', { servico: 'rs_candidato', matricula: A, quantidade: 3, vencimento: dia(5), obs: 'Vaga vendedor' });
ok(cs.valor === 600 && /3 candidatos x R\$\s?200/.test(cs.descricao), 'cobrança: 3 candidatos x R$ 200 = R$ 600');
const fsv = await doc('pay_faturas/' + cs.id);
ok(fsv.tipo === 'AVULSA' && fsv.servico?.id === 'rs_candidato' && fsv.servico.quantidade === 3 && fsv.situacao === 'ABERTA', 'fatura avulsa criada com o serviço');
ok(!!fsv.asaas?.id, 'boleto e PIX do Asaas prontos (Asaas simulado)');
ok(await falha(() => dono('cobrarServico', { servico: 'rs_candidato', matricula: A }, FIN)) === 403, 'equipe não cobra serviço pelo catálogo');
await dono('faturaAcao', { id: cs.id, acao: 'baixa', valor: 550, forma: 'PIX', data: hj });
sv = await dono('servicos'); const cob = sv.cobrancas.find((x) => x.id === cs.id);
ok(cob && cob.situacao === 'PAGA' && cob.recibo, 'cobrança do serviço aparece paga e com número do recibo');
const rec = await dono('recibo', { id: cs.id }); ok(String(rec.base64 || '').startsWith('JVBER'), 'recibo em PDF pronto');
const nt = await dono('nota', { id: cs.id, acao: 'modelo' }); ok(String(nt.base64 || '').startsWith('JVBER') && nt.oficial === false, 'demonstrativo de serviço pronto (nota oficial continua à mão)');

// ---------------- 4. histórico das ações
await dono('salvarCliente', { matricula: A, diaVencimento: 20, email: 'novo@alfa.test' });
await dono('faturaAcao', { id: 'fD', acao: 'editar', valor: 120, vencimento: dia(2) });
await mexer('pay_log/ac1', { em: Date.now() - 1000, acao: 'Acordo de atraso aprovado', det: `${D} · 3 parcelas`, por: 'Bia Financeiro', alvo: D });
await mexer('pay_log/sis1', { em: Date.now() - 1000, acao: 'Fatura paga', det: 'x', por: 'Asaas', alvo: 'fZ' });
await mexer('logEquipe/le1', { acao: 'asaas', txt: 'Recebeu por fora R$ 189,00 · Loja Antiga', nome: 'Ana Suporte', email: 'sup@teste.com', papel: 'suporte', em: new Date().toISOString() });
const h = await dono('historicoSolution', {});
const tem = (t, f) => h.itens.some((x) => x.tipos.includes(t) && f(x));
ok(tem('baixa', (x) => x.fatura === cs.id && x.tipos.includes('desconto') && /550/.test(x.resumo)), 'baixa manual com desconto (de R$ 600 para R$ 550) no histórico');
ok(tem('vencimento', (x) => x.matricula === A && x.depois?.diaVencimento === 20), 'troca do dia do vencimento com antes e depois');
ok(tem('dados', (x) => x.matricula === A && /e-mail/.test(x.resumo)), 'troca de dados (e-mail) no histórico');
ok(tem('desconto', (x) => x.fatura === 'fD' && x.antes?.valor === 149 && x.depois?.valor === 120), 'desconto na fatura editada');
ok(tem('acordo', (x) => x.por === 'Bia Financeiro'), 'acordo registrado por outro módulo aparece');
ok(tem('ligacao', (x) => x.por === 'Bia Financeiro'), 'ligação feita aparece');
ok(tem('servico', (x) => x.fatura === cs.id), 'serviço extra cobrado aparece');
ok(tem('baixa', (x) => /Recebeu por fora/.test(x.resumo) && x.origem.startsWith('Portal da Equipe')), 'baixa por fora feita no Portal da Equipe aparece');
ok(!h.itens.some((x) => x.fatura === 'fZ'), 'pagamento automático do Asaas não entra');
ok(h.itens.filter((x) => x.fatura === cs.id && x.tipos.includes('baixa')).length === 1, 'a mesma baixa não aparece duas vezes');
ok(h.itens.filter((x) => x.tipos.includes('ligacao') && x.matricula === Bm).length === 1, 'desfazer o "Já falei" tira a ligação do histórico');
const hd = await dono('historicoSolution', { tipo: 'desconto' }); ok(hd.itens.length >= 2 && hd.itens.every((x) => x.tipos.includes('desconto')), 'filtro por tipo');
const hp = await dono('historicoSolution', { pessoa: 'fin@teste.com' }); ok(hp.itens.length >= 1 && hp.itens.every((x) => x.porEmail === 'fin@teste.com' || x.por === 'fin@teste.com'), 'filtro por pessoa');
ok(await falha(() => dono('historicoSolution', {}, FIN)) === 403, 'equipe não vê o histórico');

const s = await (await fetch(B + '/saude')).json(); ok(s.solution === 'SOL-27-dez', '/saude mostra solution SOL-27-dez');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
function Bearer(x) { return 'Bearer dono:' + x + '@fora.test'; }
