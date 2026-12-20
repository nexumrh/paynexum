// Cancelamento de contrato: multa só para quem tem a cláusula, boleto no Asaas, termo em PDF, e-mail, bloqueio dos acessos,
// desbloqueio e exclusão de dados. Rodar com um servidor novo: node teste/servir.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
const mexer = (p, d) => fetch(B + '/__mexer?p=' + encodeURIComponent(p), { method: 'POST', body: JSON.stringify(d) });
const doc = async (p) => (await fetch(B + '/__doc/' + p)).json();
const banco = async (p) => (await fetch(B + '/__banco?p=' + encodeURIComponent(p))).json();
const log = async () => (await (await fetch(B + '/__log')).json());
const falha = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const addD = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

await dono('config', { salvar: { origens: { NEXUMCELL: { url: 'https://cell.test/api/nexum-pay', cobrar: true }, DATACON: { url: 'https://datacon.test/nexumPay', cobrar: true } }, cancelamento: { suporteEmail: 'suporte@nexum.test' } } });
await dono('liberacaoAuto', { ligada: false });
// t_rh2 aceitou o contrato 2.0 há 70 dias; t_rh1 está no contrato antigo
await mexer('tenants/t_rh2', { aceiteTermos: { versao: '2.0', em: addD(hoje, -70) + 'T12:00:00.000Z' } });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, rh2 = cl.find((c) => c.nome === 'Auto Peças Iguaçu'), rh1 = cl.find((c) => c.nome.startsWith('Clínica')), cel = cl.find((c) => c.origem === 'NEXUMCELL'), dc = cl.find((c) => c.origem === 'DATACON');
await dono('acesso', { acao: 'liberar', matriculas: [rh1.matricula, rh2.matricula, cel.matricula, dc.matricula], enviar: false });
await dono('gerarCarne', { matricula: rh2.matricula, meses: 3 });

// prévia
let pv = (await dono('contratoEmpresa', { matricula: rh2.matricula })).previa;
ok(pv.contrato.permanencia && pv.tipo === 'PERMANENCIA' && pv.contrato.inicio === addD(hoje, -63), 'contrato 2.0 do RH: permanência de 12 meses a partir do fim do teste (' + pv.contrato.inicio + ' a ' + pv.contrato.fim + ')');
const addM = (iso, n) => { const [a, m, d] = iso.split('-').map(Number), x = new Date(Date.UTC(a, m - 1 + n, d, 12)); if (x.getUTCDate() !== d) x.setUTCDate(0); return x.toISOString().slice(0, 10); };
const desde = pv.contrato.pagoAte > hoje ? pv.contrato.pagoAte : hoje, mesesFaltam = [...Array(12).keys()].filter((k) => addM(pv.contrato.inicio, k) > desde).length;
const esperado = Math.round(rh2.valorMensal * mesesFaltam * 100) / 100;
ok(pv.diasRestantes === Math.round((new Date(pv.contrato.fim) - new Date(pv.contrato.pagoAte > hoje ? pv.contrato.pagoAte : hoje)) / 864e5), 'dias já pagos da licença não entram na multa');
ok(pv.mesesRestantes === mesesFaltam && pv.multa === esperado && pv.multa > 0, `multa = mensalidades que faltam da fidelidade: ${pv.mesesRestantes} x R$ ${rh2.valorMensal} = R$ ${pv.multa}`);
const pv1 = (await dono('contratoEmpresa', { matricula: rh1.matricula })).previa;
ok(pv1.contrato.permanencia, 'toda empresa tem a fidelidade de 12 meses (nenhum sistema foi vendido antes)');
await dono('marcarContrato', { matricula: rh1.matricula, permanencia: false, obs: 'acordo à parte' });
const pv1b = (await dono('contratoEmpresa', { matricula: rh1.matricula })).previa;
ok(pv1b.tipo === 'SEM_MULTA' && pv1b.multa === 0, 'empresa marcada sem fidelidade no Portal do Dono: cancela sem multa');
await dono('marcarContrato', { matricula: rh1.matricula, limpar: true });
await mexer('tenants/t_rh1', { aceiteTermos: { versao: '2.0', em: addD(hoje, -3) + 'T12:00:00.000Z' } });
ok((await dono('contratoEmpresa', { matricula: rh1.matricula })).previa.tipo === 'TESTE', 'contrato 2.0 ainda dentro dos 7 dias de teste: sem multa');
await mexer('tenants/t_rh1', { aceiteTermos: null });

// cancela pelo NEXUM RH (administrador logado)
const RH2 = 'Bearer dono:adm@autopecas.test|rh2adm';
pv = (await api('/api/rh/cancelamento', {}, RH2)).previa; ok(pv.multa === esperado, 'administrador do RH vê a mesma multa');
ok((await falha(() => api('/api/rh/cancelamento', { acao: 'cancelar' }, RH2)))?.status === 400, 'sem digitar CANCELAR não cancela');
ok((await falha(() => api('/api/rh/cancelamento', { acao: 'cancelar', confirmacao: 'CANCELAR' }, 'Bearer dono:func@autopecas.test|rh2func')))?.status === 403, 'funcionário que não é administrador não cancela');
const L0 = (await log()).length;
const r = await api('/api/rh/cancelamento', { acao: 'cancelar', confirmacao: 'cancelar', motivo: 'Fechamos a loja do centro' }, RH2);
ok(r.ok && r.multa === esperado && r.fatura?.invoiceUrl && r.termo.startsWith('TE'), `cancelado: multa R$ ${r.multa}, boleto no Asaas, termo ${r.termo}`);
const cli = await doc('pay_clientes/' + rh2.matricula);
ok(cli.situacaoAcesso === 'CANCELADO' && cli.cobrar === false && cli.cancelamento.origem.ok && cli.cancelamento.origem.logins === 2, 'Nexum Pay cancelado, sem novas cobranças, 2 logins do RH desativados');
const t2 = await doc('tenants/t_rh2'), u2 = await doc('users/rh2adm');
ok(t2.bloqueado && t2.cancelado && t2.bloqueadoPor === 'cancelamento' && u2.ativo === false && u2.desativadoPor === 'nexum-pay', 'NEXUM RH bloqueado e logins cancelados');
const fs = (await banco('pay_faturas')).filter((f) => f.matricula === rh2.matricula);
ok(fs.filter((f) => f.tipo === 'MENSALIDADE' && f.vencimento > hoje).every((f) => f.situacao === 'CANCELADA'), 'mensalidades futuras canceladas');
const fm = fs.find((f) => f.tipo === 'MULTA'); ok(fm && fm.situacao === 'ABERTA' && fm.vencimento === addD(hoje, 5) && fm.asaas?.linhaDigitavel, 'fatura da multa com boleto e vencimento em 5 dias');
const novos = (await log()).slice(L0), em = novos.filter((x) => x[0] === 'brevo' && /Contrato encerrado/.test(x[1]));
ok(em.length >= 1 && em[0][2].some((n) => /Termo-de-encerramento/.test(n)) && /Pagar a multa/.test(em[0][4] || '') && /Linha digitável/.test(em[0][4] || ''), 'e-mail ao cliente com o termo em PDF, link e linha digitável do boleto');
ok(novos.some((x) => x[0] === 'brevo' && /Cancelamento: Auto Peças/.test(x[1]) && x[3].includes('suporte@nexum.test')), 'aviso por e-mail ao suporte');
ok((await falha(() => api('/api/rh/cancelamento', { acao: 'cancelar', confirmacao: 'CANCELAR' }, RH2)))?.status, 'segundo cancelamento é recusado');
ok((await falha(() => api('/api/entrar', { matricula: rh2.matricula, senha: 'qualquer' })))?.status, 'Nexum Pay não entra mais');

// paga a multa: recibo, sem liberar o RH
const pagId = fm.asaas.id; await fetch(B + '/__pagar/' + pagId);
const L1 = (await log()).length;
await fetch(B + '/webhook/asaas', { method: 'POST', headers: { 'asaas-access-token': 'tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'PAYMENT_RECEIVED', payment: { id: pagId, value: fm.valor, billingType: 'BOLETO', status: 'RECEIVED', externalReference: 'npay:' + fm.id } }) });
const pagos = (await log()).slice(L1);
ok(pagos.some((x) => x[0] === 'brevo' && /Pagamento confirmado/.test(x[1]) && /multa de encerramento/.test(x[4] || '')), 'pagou a multa: recibo por e-mail');
ok((await doc('tenants/t_rh2')).bloqueado === true && !pagos.some((x) => x[0] === 'origem'), 'pagar a multa não libera o sistema');
ok(pagos.some((x) => x[0] === 'brevo' && /Pagamento confirmado/.test(x[1]) && /nota fiscal de serviço chega por e-mail/.test(x[4] || '') && !/Ver no Nexum Pay/.test(x[4] || '')), 'recibo da multa diz que a nota chega por e-mail, sem botão do Nexum Pay');
const L3 = (await log()).length;
await dono('nota', { id: fm.id, acao: 'anexar', numero: '2026/123', pdf: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 nota').toString('base64') });
const nota = (await log()).slice(L3).find((x) => x[0] === 'brevo' && /Nota fiscal disponível/.test(x[1]));
ok(nota && nota[2].some((n) => /\.pdf$/.test(n)) && /multa de encerramento/.test(nota[4]) && !/Abra o Nexum Pay/.test(nota[4]), 'nota da multa: PDF anexado no e-mail (o cliente não entra mais no Nexum Pay)');

// dono: DATACON sem multa e NexumCell com servidor antigo
let rd = await dono('cancelarContrato', { matricula: dc.matricula, confirmacao: 'CANCELAR', semMulta: true, motivo: 'Pedido pelo WhatsApp' });
ok(rd.ok && rd.multa === 0 && rd.origem.ok, 'DATACON cancelado pelo Portal do Dono, sem multa, bloqueio enviado ao DATACON');
ok((await log()).some((x) => x[0] === 'origem' && x[1].includes('datacon') && x[2] === 'cancelar'), 'DATACON recebeu a ação cancelar');
const L2 = (await log()).length;
rd = await dono('cancelarContrato', { matricula: cel.matricula, confirmacao: 'CANCELAR' });
ok(rd.ok && rd.origem.ok === true && (await log()).slice(L2).some((x) => x[0] === 'origem' && x[1].includes('cell') && x[2] === 'cancelar'), 'NexumCell bloqueia sozinha: o servidor recebeu a ação cancelar');
ok(!(await log()).slice(L2).some((x) => x[0] === 'brevo' && /Bloqueie à mão/.test(x[4] || '')), 'sem aviso de bloquear à mão');
ok((await falha(() => api('/api/dono/cancelarContrato', { matricula: rh1.matricula, confirmacao: 'CANCELAR' }, 'Bearer dono:sup@teste.com')))?.status === 403, 'equipe do CRM não cancela');

// reenviar, bloquear, desbloquear
const re = await dono('reenviarQuebra', { matricula: rh2.matricula }); ok(re.ok && re.anexos.length >= 1, 'reenviar a quebra de contrato por e-mail');
const des = await dono('desbloquearEmpresa', { matricula: rh2.matricula });
const t2b = await doc('tenants/t_rh2'), u2b = await doc('users/rh2adm'), c2b = await doc('pay_clientes/' + rh2.matricula);
ok(des.ok && t2b.bloqueado === false && t2b.cancelado === false && u2b.ativo === true && c2b.situacaoAcesso === 'LIBERADO' && !c2b.cancelamento && c2b.cancelamentoDesfeito, 'desbloquear desfaz o cancelamento e volta os logins');
const bl = await dono('bloquearEmpresa', { matricula: rh1.matricula, motivo: 'Teste' });
ok(bl.ok && (await doc('tenants/t_rh1')).bloqueado === true && (await doc('pay_clientes/' + rh1.matricula)).situacaoAcesso === 'BLOQUEADO', 'bloquear empresa: RH e Nexum Pay');
await dono('desbloquearEmpresa', { matricula: rh1.matricula });
ok((await doc('tenants/t_rh1')).bloqueado === false && (await doc('pay_clientes/' + rh1.matricula)).situacaoAcesso === 'LIBERADO', 'desbloquear empresa');
const ra = await dono('removerAcessos', { matricula: rh1.matricula }); ok(ra.ok && (await doc('users/rh1adm')).ativo === false, 'remover acessos desativa os logins');
await dono('desbloquearEmpresa', { matricula: rh1.matricula });
const ec = await dono('enviarContrato', { matricula: rh1.matricula }); ok(ec.ok && /contrato/.test(ec.link), 'enviar contrato por e-mail');

// excluir dados (só depois de cancelado, com confirmação digitada)
ok((await falha(() => dono('excluirDados', { matricula: rh1.matricula, confirmacao: 'EXCLUIR 44555666000154' })))?.message.includes('Cancele'), 'não exclui sem cancelar antes');
await dono('cancelarContrato', { matricula: rh1.matricula, confirmacao: 'CANCELAR' });
await mexer('tenants/t_rh1/colaboradores/c1', { nome: 'Fulano' }); await mexer('tenants/t_rh1/colaboradores/c2', { nome: 'Beltrano' }); await mexer('tenants/t_rh1/meta/config', { a: 1 });
await mexer('tenants/t_rh1/reunioes/r1', { a: 1 }); await mexer('tenants/t_rh1/reunioes/r1/chat/m1', { t: 'oi' });
ok((await falha(() => dono('excluirDados', { matricula: rh1.matricula, confirmacao: 'EXCLUIR' })))?.message.includes('EXCLUIR 44555666000154'), 'pede a confirmação com o CNPJ');
const ex = await dono('excluirDados', { matricula: rh1.matricula, confirmacao: 'excluir 44.555.666/0001-54' });
const t1 = await doc('tenants/t_rh1'), rest = (await banco('tenants/t_rh1'));
ok(ex.ok && ex.origem.terminou && t1.dadosExcluidosEm && t1.exclusaoPendente === false && !rest.length && !(await doc('users/rh1adm')), 'dados do RH apagados (colaboradores, configurações, reuniões, logins); fica o cadastro mínimo: ' + ex.origem.apagados + ' registros');
const c1 = await doc('pay_clientes/' + rh1.matricula);
ok(c1.situacaoAcesso === 'EXCLUIDO' && !c1.email && !c1.telefone && c1.doc && c1.cancelamento, 'Nexum Pay: apaga e-mail e telefone, guarda CNPJ, contrato e cancelamento');
ok((await banco('pay_faturas')).length > 0, 'faturas, notas e recibos continuam guardados');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
