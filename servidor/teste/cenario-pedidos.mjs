// Pedidos dos clientes e fila do Solution (27/12/2026). node teste/servir.mjs em outro terminal (banco novo), depois: node teste/cenario-pedidos.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test', SUP = 'Bearer dono:sup@teste.com';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.erro || r.status), { status: r.status }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO), sup = (r, d) => api('/api/dono/' + r, d, SUP);
const mexer = (k, o) => fetch(B + '/__mexer?p=' + encodeURIComponent(k), { method: 'POST', body: JSON.stringify(o) });
const doc = async (k) => (await fetch(B + '/__doc/' + k)).json();
const banco = async (col) => (await fetch(B + '/__banco?p=' + encodeURIComponent(col))).json();
const falha = async (fn, re) => { try { await fn(); return false; } catch (e) { return re ? re.test(e.message) : true; } };
const iso = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
async function senhaDoEmail(para) { const l = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }
const asaasLog = async () => (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'asaas');

await dono('liberacaoAuto', { ligada: false });
await dono('config', { salvar: { origens: { NEXUMCELL: { url: 'https://cell.test/api/nexum-pay', cobrar: true }, DATACON: { url: 'https://datacon.test/nexumPay' } } } });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica')), cel = cl.find((c) => c.nome === 'Foz Celulares');
await dono('acesso', { acao: 'liberar', matriculas: [rh.matricula, cel.matricula] });
async function entrar(m, em) { const sp = await senhaDoEmail(em); const e = await api('/api/entrar', { matricula: m, senha: sp }); return 'Bearer ' + (await api('/api/trocarSenha', { atual: sp, nova: 'NexumForte9' }, 'Bearer ' + e.token)).token; }
const T = await entrar(rh.matricula, 'rh@bemviver.test'), TC = await entrar(cel.matricula, 'contato@fozcel.test');
const cli = (r, d) => api('/api/pedidos', r === 'listar' ? { acao: 'listar', ...d } : { acao: r, ...d }, T);
const M = rh.matricula;

// faturas: duas vencidas e uma a vencer
const f1 = await dono('criarFatura', { matricula: M, valor: 349, vencimento: iso(-20), descricao: 'Mensalidade de novembro' });
const f2 = await dono('criarFatura', { matricula: M, valor: 349, vencimento: iso(-5), descricao: 'Mensalidade de dezembro' });
const s0 = await api('/saude', {}).catch(() => null) || await (await fetch(B + '/saude')).json();
ok((await (await fetch(B + '/saude')).json()).pedidos === 'PED-27-dez', '/saude mostra pedidos PED-27-dez');

// ----- opções
let L = await cli('listar');
const op = L.opcoes.find((o) => o.matricula === M);
ok(op && op.vencidas.length === 2, 'opções: mostra as 2 faturas vencidas');
ok(op.planos?.length === 3 && op.planos.find((p) => p.k === 'empresa').preco === 589, 'opções: planos do NEXUM RH com o preço (Empresarial 589)');
ok(op.adiantado.length === 0, 'adiantado não aparece com fatura vencida');
ok(await falha(() => cli('novo', { tipo: 'adiantado', matricula: M, meses: 3 }), /vencidas/), 'não deixa pedir adiantado com fatura vencida');

// ----- acordo
const a1 = (await cli('novo', { tipo: 'acordo', matricula: M, parcelas: 3, obs: 'Fiquei sem caixa' })).pedido;
ok(a1.status === 'ABERTO' && /2 faturas vencidas/.test(a1.resumo), 'acordo: pedido criado (' + a1.numero + ')');
ok(await falha(() => cli('novo', { tipo: 'acordo', matricula: M }), /em andamento/), 'acordo: não deixa repetir com outro aberto');
let fila = await sup('pedidosFila', {});
ok(fila.itens.some((x) => x.id === a1.id) && fila.resumo.abertos >= 1, 'Solution (equipe) vê o pedido na fila');
ok(await falha(() => api('/api/dono/pedidosFila', {}, 'Bearer dono:estranho@x.com'), /não tem acesso/), 'quem não é da equipe não vê a fila');
await mexer('plataforma/equipe', { membros: { 'sup@teste.com': { papel: 'suporte', nome: 'Ana Suporte', ativo: true }, 'sel@teste.com': { papel: 'selecao', nome: 'Seleção', ativo: true } } });
ok(await falha(() => api('/api/dono/pedidosFila', {}, 'Bearer dono:sel@teste.com'), /função/), 'função Seleção terceirizada não atende pedidos');
const v = await sup('pedidoVer', { id: a1.id });
ok(v.abertas.length === 2 && v.config.limiteAcordo === 20, 'pedidoVer: faturas abertas e limite de 20% da equipe');
await sup('pedidoAcao', { id: a1.id, acao: 'assumir' });
ok((await doc('pay_pedidos/' + a1.id)).responsavel?.nome === 'Ana Suporte', 'assumir grava quem assumiu');
ok(await falha(() => sup('pedidoAcao', { id: a1.id, acao: 'proposta', faturas: [f1.id, f2.id], total: 400, parcelas: 3 }), /desconto máximo/), 'proposta: recusa desconto acima de 20% para a equipe');
ok(await falha(() => sup('pedidoAcao', { id: a1.id, acao: 'aprovar' }), /proposta/), 'acordo não tem aprovar direto (precisa de proposta)');
await sup('pedidoAcao', { id: a1.id, acao: 'proposta', faturas: [f1.id, f2.id], total: 630, parcelas: 3, primeiroVencimento: iso(2), obs: 'Sem juros' });
L = await cli('listar');
let pa = L.itens.find((x) => x.id === a1.id);
ok(pa.status === 'AGUARDANDO_CLIENTE' && pa.podeAceitar && pa.proposta.total === 630 && pa.proposta.valorParcela === 210, 'cliente vê a proposta (630 em 3x de 210) e pode aceitar');
ok(!JSON.stringify(pa).includes('sup@teste.com'), 'cliente não vê o e-mail de quem atendeu');
const mail = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /proposta de acordo/i.test(x[1]));
ok(mail.length === 1 && mail[0][3] === 'rh@bemviver.test', 'e-mail da proposta para o cliente');
ok(await falha(() => cli('aceitar', { id: a1.id }), /Marque/), 'aceitar exige marcar que leu');
const antesAs = (await asaasLog()).length;
const ac = await cli('aceitar', { id: a1.id, aceito: true });
ok(ac.novas.length === 3 && ac.pedido.status === 'CONCLUIDO', 'acordo aceito: 3 parcelas geradas e pedido concluído');
ok((await doc('pay_faturas/' + f1.id)).situacao === 'CANCELADA' && (await doc('pay_faturas/' + f2.id)).acordo?.pedido === a1.numero, 'faturas antigas canceladas com o número do acordo');
const parc = (await banco('pay_faturas')).filter((f) => f.tipo === 'ACORDO' && f.matricula === M);
ok(parc.length === 3 && parc.reduce((t, f) => t + f.valor, 0) === 630 && parc.every((f) => f.asaas?.id), 'parcelas somam 630 e têm boleto (Asaas simulado)');
ok((await asaasLog()).slice(antesAs).filter((x) => x[1] === 'POST' && x[2] === '/payments').length === 3, 'só 3 cobranças novas no Asaas simulado');
const ped = await doc('pay_pedidos/' + a1.id);
ok(ped.aceite?.matricula === M && ped.proposta?.por?.nome === 'Ana Suporte', 'registro: quem montou a proposta e o aceite do cliente');

// ----- comprovante (de uma parcela)
const p1 = parc.sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
const img = 'data:image/jpeg;base64,' + Buffer.alloc(3000, 7).toString('base64');
ok(await falha(() => cli('novo', { tipo: 'comprovante', matricula: M, fatura: p1.id, valor: 210, arquivo: 'data:text/html;base64,AAAA' }), /foto/), 'comprovante: recusa arquivo que não é foto nem PDF');
const pc = (await cli('novo', { tipo: 'comprovante', matricula: M, fatura: p1.id, valor: 210, data: iso(0), arquivo: img })).pedido;
ok(pc.status === 'ABERTO' && !(await doc('pay_pedidos/' + pc.id)).detalhes.arquivo, 'comprovante: pedido criado e o arquivo fica fora do pedido');
ok((await doc('pay_comprovantes/' + pc.id)).arquivo === img, 'comprovante guardado em pay_comprovantes');
const vc = await sup('pedidoVer', { id: pc.id });
ok(vc.arquivo === img, 'Solution vê o comprovante');
await sup('pedidoAcao', { id: pc.id, acao: 'aprovar', valor: 210 });
const p1d = await doc('pay_faturas/' + p1.id);
ok(p1d.situacao === 'PAGA' && p1d.forma === 'Comprovante conferido' && p1d.asaas?.status === 'DELETED', 'comprovante aprovado: baixa dada e boleto cancelado no Asaas');
ok((await doc('pay_pedidos/' + pc.id)).aprovadoPor?.nome === 'Ana Suporte', 'registro de quem aprovou');

// ----- recusar com motivo
const pc2 = (await cli('novo', { tipo: 'comprovante', matricula: M, fatura: parc[1].id, valor: 210, arquivo: img })).pedido;
ok(await falha(() => sup('pedidoAcao', { id: pc2.id, acao: 'recusar', motivo: '' }), /motivo/), 'recusar exige o motivo');
await sup('pedidoAcao', { id: pc2.id, acao: 'recusar', motivo: 'O valor do comprovante não confere com a parcela.' });
L = await cli('listar');
ok(L.itens.find((x) => x.id === pc2.id).status === 'RECUSADO' && /não confere/.test(L.itens.find((x) => x.id === pc2.id).resultado), 'cliente vê o motivo da recusa');
ok((await doc('pay_faturas/' + parc[1].id)).situacao === 'ABERTA', 'a parcela continua em aberto depois da recusa');

// ----- mudança de plano (NEXUM RH)
const pp = (await cli('novo', { tipo: 'plano', matricula: M, plano: 'empresa' })).pedido;
ok(/Empresarial/.test(pp.resumo) && /589/.test(pp.resumo), 'plano: cliente pede o Empresarial vendo 589');
ok(await falha(() => cli('novo', { tipo: 'plano', matricula: M, plano: 'profissional' }), /em andamento|já é/), 'plano: não deixa pedir de novo ou o mesmo plano');
ok(await falha(() => sup('pedidoAcao', { id: pp.id, acao: 'aprovar', desconto: 30 }), /20%/), 'plano: equipe não dá mais de 20%');
await sup('pedidoAcao', { id: pp.id, acao: 'aprovar', desconto: 10 });
const t1 = await doc('tenants/t_rh1'), c1 = await doc('pay_clientes/' + M);
ok(t1.plano === 'empresa' && t1.mensalidade === 530.1 && t1.planoAlterado?.por === 'Ana Suporte' && t1.planoAlterado?.via === 'nexum-pay', 'plano: NEXUM RH no Empresarial com 530,10 e quem aprovou');
ok(c1.plano === 'empresa' && c1.valorMensal === 530.1, 'plano: Nexum Pay cobra o valor novo');
await dono('sincronizar');
ok((await doc('pay_clientes/' + M)).valorMensal === 530.1, 'sincronização mantém o valor novo');

// ----- troca de vencimento
const fut = await dono('criarFatura', { matricula: M, competencia: '2027-02', valor: 530.1 });
const pv = (await cli('novo', { tipo: 'vencimento', matricula: M, dia: 20 })).pedido;
await dono('pedidoAcao', { id: pv.id, acao: 'aprovar' });
const c2 = await doc('pay_clientes/' + M), ff = await doc('pay_faturas/' + fut.id);
ok(c2.diaVencimento === 20 && c2.diaManual === true, 'vencimento: dia 20 gravado (dono aprovou)');
ok(ff.vencimento === '2027-02-20', 'vencimento: fatura futura em aberto mudou para 20/02');
ok((await doc('pay_pedidos/' + pv.id)).aprovadoPor?.papel === 'DONO', 'registro: aprovado pela proprietária');

// ----- dados de cobrança
ok(await falha(() => cli('novo', { tipo: 'dados', matricula: M, dados: { doc: '11111111111111' } }), /CNPJ/), 'dados: recusa CNPJ inválido');
const pd = (await cli('novo', { tipo: 'dados', matricula: M, dados: { razao: 'Clínica Bem Viver Ltda', endereco: 'Rua A, 10, Foz do Iguaçu/PR', email: 'financeiro@bemviver.test', financeiro: { nome: 'Marta Lima', email: 'marta@bemviver.test', telefone: '45999998888' } } })).pedido;
ok(/e-mail de cobrança/.test(pd.resumo) && /responsável financeiro/.test(pd.resumo), 'dados: pedido lista o que muda');
ok((await doc('pay_clientes/' + M)).email === 'rh@bemviver.test', 'dados: nada muda antes da aprovação');
await sup('pedidoAcao', { id: pd.id, acao: 'aprovar' });
const c3 = await doc('pay_clientes/' + M);
ok(c3.email === 'financeiro@bemviver.test' && c3.financeiro?.nome === 'Marta Lima' && c3.cobrancaManual?.por === 'Ana Suporte', 'dados: aprovado e gravado com quem aprovou');
await dono('sincronizar');
ok((await doc('pay_clientes/' + M)).email === 'financeiro@bemviver.test', 'dados: a sincronização não volta o e-mail antigo');

// ----- pagamento adiantado (sem vencidas: paga a parcela restante e sai do acordo)
for (const f of (await banco('pay_faturas')).filter((x) => x.matricula === M && x.situacao === 'ABERTA')) await dono('faturaAcao', { id: f.id, acao: 'baixa' });
L = await cli('listar');
const op2 = L.opcoes.find((o) => o.matricula === M);
ok(op2.adiantado.length === 3 && op2.adiantado.find((x) => x.meses === 12).pct === 10, 'adiantado: 3, 6 e 12 meses (12 meses com 10%)');
const a12 = op2.adiantado.find((x) => x.meses === 3);
const pa3 = (await cli('novo', { tipo: 'adiantado', matricula: M, meses: 3 })).pedido;
ok(pa3.resumo.includes('3 meses') && pa3.resumo.includes('3%'), 'adiantado: pedido de 3 meses com 3%');
const ap = await sup('pedidoAcao', { id: pa3.id, acao: 'aprovar' });
const fa = (await banco('pay_faturas')).find((f) => f.tipo === 'ADIANTADO' && f.matricula === M);
ok(fa && fa.valor === a12.total && fa.adiantado.competencias.length === 3 && fa.asaas?.id, 'adiantado: cobrança única gerada com boleto (' + (fa && fa.valor) + ')');
await fetch(B + '/__pagar/' + fa.asaas.id); await dono('conferir');
const cob = fa.adiantado.competencias.map((c) => `pay_faturas/${M}_${c}`);
const quit = await Promise.all(cob.map(doc));
ok(quit.every((f) => f && f.situacao === 'PAGA' && f.forma === 'Pagamento adiantado'), 'adiantado pago: as 3 mensalidades cobertas ficam quitadas');
const ger = await dono('gerarMes', { competencia: fa.adiantado.competencias[1] });
ok((await doc(cob[1])).situacao === 'PAGA', 'gerar o mês coberto não cria cobrança nova');
const t2 = await doc('tenants/t_rh1');
ok(String(t2.expiraTs).slice(0, 7) >= fa.adiantado.competencias[2], 'adiantado pago: validade do NEXUM RH vai até depois do último mês coberto');

// ----- NexumCell: plano em texto livre, Solution informa o valor
const pn = (await api('/api/pedidos', { acao: 'novo', tipo: 'plano', matricula: cel.matricula, planoTexto: 'Plano com 2 lojas' }, TC)).pedido;
ok(await falha(() => sup('pedidoAcao', { id: pn.id, acao: 'aprovar' }), /nome do plano|mensalidade/), 'NexumCell: aprovar pede nome e valor do plano');
const rn = await sup('pedidoAcao', { id: pn.id, acao: 'aprovar', planoNome: 'Duas lojas', valor: 149.9 });
ok((await doc('pay_clientes/' + cel.matricula)).valorMensal === 149.9 && /NexumCell/.test(rn.aviso), 'NexumCell: valor novo e aviso para mudar dentro do sistema');

// ----- segurança: cliente não mexe no pedido de outra empresa
ok(await falha(() => api('/api/pedidos', { acao: 'cancelar', id: pa3.id }, TC), /não encontrado/), 'cliente não vê nem cancela pedido de outra empresa');
ok(await falha(() => api('/api/pedidos', { acao: 'listar' }), /sessão/), 'sem login não lê pedidos');
ok(await falha(() => sup('pedidosConfig', { salvar: { ligado: false } }), /proprietária|não tem acesso/), 'só a proprietária muda a configuração');
const cf = await dono('pedidosConfig', { salvar: { adiantado: { descontos: { 3: 4, 6: 7, 12: 12 } }, prazoHoras: { acordo: 12 } } });
ok(cf.config.adiantado.descontos['12'] === 12 && cf.config.prazoHoras.acordo === 12, 'dono muda descontos e prazos');
// cliente cancela
const pv2 = (await cli('novo', { tipo: 'vencimento', matricula: M, dia: 5 })).pedido;
ok((await cli('cancelar', { id: pv2.id })).pedido.status === 'CANCELADO', 'cliente cancela o próprio pedido');
// nota pública vira e-mail e fica no histórico do cliente
const pv3 = (await cli('novo', { tipo: 'vencimento', matricula: M, dia: 6 })).pedido;
await sup('pedidoAcao', { id: pv3.id, acao: 'nota', texto: 'Confirma que quer o dia 6?', publico: true, esperarCliente: true });
await sup('pedidoAcao', { id: pv3.id, acao: 'nota', texto: 'Nota interna da equipe', publico: false });
L = await cli('listar');
const h3 = L.itens.find((x) => x.id === pv3.id);
ok(h3.status === 'AGUARDANDO_CLIENTE' && h3.historico.some((h) => /dia 6/.test(h.texto)) && !h3.historico.some((h) => /interna/.test(h.texto)), 'pergunta da equipe aparece para o cliente; nota interna não');
await cli('responder', { id: pv3.id, texto: 'Sim, dia 6.' });
ok((await doc('pay_pedidos/' + pv3.id)).status === 'EM_ANALISE', 'resposta do cliente volta para análise');
// prazo
await mexer('pay_pedidos/' + pv3.id, { prazoEm: Date.now() - 1000 });
fila = await sup('pedidosFila', { filtro: 'atrasados' });
ok(fila.itens.some((x) => x.id === pv3.id && x.atrasado), 'fila mostra o pedido com prazo vencido');

// pedido aberto pela assistente no chat do suporte (só com o chat novo do suporte, /saude extrasApp)
if ((await (await fetch(B + '/saude')).json()).extrasApp) {
  const rc = await api('/api/suporte', { acao: 'enviar', texto: 'Quero pagar 6 meses adiantado' }, T);
  const pch = (await banco('pay_pedidos')).find((x) => x.detalhes?.origem === 'chat');
  ok(pch && pch.tipo === 'adiantado' && pch.status === 'ABERTO', 'chat do suporte abre o pedido na mesma fila');
  ok(JSON.stringify(rc).includes(pch?.numero || '???'), 'a assistente responde com o número do pedido');
  ok(await falha(() => sup('pedidoAcao', { id: pch.id, acao: 'aprovar' }), /chat/), 'pedido do chat não tem aprovar automático');
  await sup('pedidoAcao', { id: pch.id, acao: 'concluir', texto: 'Combinado pelo chat: cobrança de 6 meses enviada.' });
  ok((await doc('pay_pedidos/' + pch.id)).status === 'CONCLUIDO', 'pedido do chat concluído à mão com registro');
} else console.log('- chat do suporte: este servidor ainda não tem o chat novo (extrasApp); parte pulada');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK'); process.exit(falhas ? 1 : 0);
