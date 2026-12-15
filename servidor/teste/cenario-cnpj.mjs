// Entrar no Nexum Pay só com o CNPJ: as contratações do mesmo CNPJ (NEXUM RH, NexumCell, DATACON) aparecem juntas
// e o cliente paga a fatura de cada uma. Rodar com um servidor novo: node teste/servir.mjs
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status, j }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
const mexer = (p, d) => fetch(B + '/__mexer?p=' + encodeURIComponent(p), { method: 'POST', body: JSON.stringify(d) });
const log = async () => (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo');
async function senhaDoEmail(para) { const l = (await log()).filter((x) => /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const m = (l.at(-1)?.[4] || '').match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }

await dono('config', { salvar: { origens: { NEXUMCELL: { url: 'https://cell.test/api/nexum-pay' }, DATACON: { url: 'https://datacon.test/nexumPay' } } } });
await dono('liberacaoAuto', { ligada: false });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, cel = cl.find((c) => c.nome === 'Foz Celulares'), rh = cl.find((c) => c.origem === 'NEXUM_RH' && c.nome.startsWith('Clínica')), outro = cl.find((c) => c.origem === 'DATACON');
const CNPJ = cel.doc; ok(CNPJ.length === 14 || CNPJ.length === 11, 'documento da NexumCell: ' + CNPJ);
await mexer('pay_clientes/' + rh.matricula, { doc: CNPJ }); // a mesma empresa também tem o NEXUM RH
await dono('acesso', { acao: 'liberar', matriculas: [cel.matricula, rh.matricula, outro.matricula] });
const SPcel = await senhaDoEmail(cel.email), SPrh = await senhaDoEmail('rh@bemviver.test');
ok(SPcel && SPrh && SPcel !== SPrh, 'cada contratação recebeu a sua senha de primeiro acesso');
const em = (await log()).filter((x) => /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(cel.email)).at(-1)?.[4] || '';
ok(/Entre com o CNPJ/.test(em) && /CNPJ|CPF/.test(em), 'e-mail de acesso fala para entrar com o CNPJ');
await dono('modoOrigem', { origem: 'NEXUMCELL', cobrar: true }); await dono('modoOrigem', { origem: 'DATACON', cobrar: true });
await dono('gerarMes', {});

// entra com o CNPJ formatado e a senha de qualquer uma das contratações
const fmt = CNPJ.length === 14 ? CNPJ.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : CNPJ;
let e = await api('/api/entrar', { matricula: fmt, senha: SPrh }); ok(e.cliente.matricula === rh.matricula && e.precisaTrocar && e.empresas === 2, 'entra com o CNPJ e a senha do NEXUM RH');
e = await api('/api/entrar', { matricula: fmt, senha: SPcel }); ok(e.cliente.matricula === cel.matricula, 'entra com o CNPJ e a senha da NexumCell');
let T = 'Bearer ' + e.token;
let eu = await api('/api/eu', {}, T); ok(eu.precisaTrocar && !eu.faturas && eu.empresas.length === 2, 'antes de criar a senha mostra as 2 empresas, sem faturas');
const ts = await api('/api/trocarSenha', { atual: SPcel, nova: 'EmpresaForte26' }, T); T = 'Bearer ' + ts.token;
try { await api('/api/entrar', { matricula: CNPJ, senha: SPrh }); ok(false, 'senha antiga do RH ainda entra'); } catch (er) { ok(er.status === 401, 'a senha nova vale para o CNPJ todo (a antiga do RH não entra mais)'); }
const e3 = await api('/api/entrar', { matricula: rh.matricula, senha: 'EmpresaForte26' }); ok(!e3.precisaTrocar, 'a matrícula do RH também entra com a senha nova');

eu = await api('/api/eu', {}, T);
ok(eu.empresas.length === 2 && eu.empresas.every((x) => x.liberado) && eu.empresas.map((x) => x.origem).sort().join() === 'NEXUMCELL,NEXUM_RH', 'empresas do CNPJ: ' + eu.empresas.map((x) => x.sistema + ' ' + x.aberto).join(' | '));
const fRh = eu.faturas.find((f) => f.matricula === rh.matricula), fCel = eu.faturas.find((f) => f.matricula === cel.matricula);
ok(fRh && fCel && fRh.sistema === 'NEXUM RH' && fCel.sistema === 'NexumCell', 'faturas das duas empresas, cada uma com o seu sistema');
ok(Math.abs(eu.resumo.aberto - (fRh.valor + fCel.valor)) < 0.01, 'em aberto soma as duas: ' + eu.resumo.aberto);
const fOutro = (await dono('cliente', { matricula: outro.matricula })).faturas[0];
ok(!eu.faturas.some((f) => f.matricula === outro.matricula), 'fatura de outro CNPJ não aparece');

// paga a fatura de cada empresa
const p1 = await api('/api/pagar', { id: fRh.id }, T); ok(p1.fatura.asaas?.linhaDigitavel, 'gera boleto/PIX da fatura do NEXUM RH');
const p2 = await api('/api/pagar', { id: fCel.id }, T); ok(p2.fatura.asaas?.pixCopiaCola, 'gera boleto/PIX da fatura da NexumCell');
try { await api('/api/pagar', { id: fOutro.id }, T); ok(false, 'pagou fatura de outro CNPJ'); } catch (er) { ok(er.status === 404, 'fatura de outro CNPJ não abre'); }
const pg = await api('/api/pagamentos', { matricula: rh.matricula }, T); ok('cartao' in pg || 'debitoAuto' in pg, 'cartão salvo da contratação do RH');
try { await api('/api/pagamentos', { matricula: outro.matricula }, T); ok(false, 'viu pagamento de outro CNPJ'); } catch (er) { ok(er.status === 404, 'pagamento de outro CNPJ não abre'); }
const cr = await api('/api/carne', { matricula: rh.matricula }, T); ok(cr.parcelas.length >= 1 && cr.parcelas.every((p) => p.origem === 'NEXUM_RH') && cr.cliente.matricula === rh.matricula, 'carnê da contratação do RH');
try { await api('/api/carne', { matricula: outro.matricula }, T); ok(false, 'carnê de outro CNPJ'); } catch (er) { ok(er.status === 404, 'carnê de outro CNPJ não abre'); }
await mexer('pay_faturas/' + fRh.id, { situacao: 'PAGA', pagoData: new Date().toISOString().slice(0, 10), valorPago: fRh.valor, forma: 'PIX', recibo: 'R-TESTE-1' });
const rc = await api('/api/recibo', { id: fRh.id }, T); ok(rc.base64?.length > 100, 'recibo da fatura do RH');
eu = await api('/api/eu', {}, T); ok(eu.faturas.find((f) => f.id === fRh.id).situacao === 'PAGA' && eu.empresas.find((x) => x.matricula === rh.matricula).aberto === 0, 'RH em dia depois do pagamento');

// contratação bloqueada some das faturas e não paga
await mexer('pay_clientes/' + rh.matricula, { situacaoAcesso: 'BLOQUEADO' });
eu = await api('/api/eu', {}, T); ok(eu.empresas.find((x) => x.matricula === rh.matricula)?.liberado === false && !eu.faturas.some((f) => f.matricula === rh.matricula), 'contratação bloqueada aparece sem faturas');
try { await api('/api/recibo', { id: fRh.id }, T); ok(false, 'recibo de bloqueada'); } catch (er) { ok(er.status === 404, 'contratação bloqueada não abre recibo'); }
await mexer('pay_clientes/' + rh.matricula, { situacaoAcesso: 'LIBERADO' });

// esqueci a senha pelo CNPJ: código no e-mail e a senha nova vale para as duas
const es = await api('/api/esqueci', { matricula: CNPJ }); ok(es.ok && es.email, 'código enviado para ' + es.email);
const cod = ((await log()).filter((x) => /nova senha/.test(x[1])).at(-1)?.[4] || '').match(/Código<\/div><div[^>]*>(\d{6})</)?.[1];
ok(!!cod, 'código no e-mail');
try { await api('/api/redefinir', { matricula: CNPJ, codigo: '000000', nova: 'OutraSenha77' }); ok(false, 'código errado aceito'); } catch (er) { ok(/incorreto/.test(er.message), 'código errado recusado'); }
await api('/api/redefinir', { matricula: CNPJ, codigo: cod, nova: 'OutraSenha77' });
const e4 = await api('/api/entrar', { matricula: CNPJ, senha: 'OutraSenha77' }); ok(e4.token && !e4.precisaTrocar, 'entra com a senha nova pelo CNPJ');
const e5 = await api('/api/entrar', { matricula: rh.matricula, senha: 'OutraSenha77' }); ok(e5.token, 'a senha nova vale também para o RH');

// tentativas erradas pelo CNPJ travam o CNPJ todo
let ult; for (let i = 0; i < 5; i++) { try { await api('/api/entrar', { matricula: CNPJ, senha: 'errada' + i }); } catch (er) { ult = er; } }
ok(/Aguarde 15 minutos/.test(ult?.message), 'depois de 5 erros: ' + ult?.message);
try { await api('/api/entrar', { matricula: CNPJ, senha: 'OutraSenha77' }); ok(false, 'entrou travado'); } catch (er) { ok(er.status === 429, 'CNPJ travado por 15 minutos'); }
try { await api('/api/entrar', { matricula: rh.matricula, senha: 'OutraSenha77' }); ok(false, 'matrícula do mesmo CNPJ entrou travada'); } catch (er) { ok(er.status === 429, 'a matrícula do mesmo CNPJ também fica travada'); }
try { await api('/api/entrar', { matricula: '12.345.678/0001', senha: 'x' }); ok(false, 'CNPJ incompleto'); } catch (er) { ok(/CNPJ/.test(er.message), 'CNPJ incompleto pede o CNPJ'); }

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
