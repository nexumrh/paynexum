// Plano Fidelidade (node teste/servir.mjs em outro terminal, banco novo).
import fs from 'fs'; import zlib from 'zlib';
const B = 'http://localhost:8787', DONO = 'Bearer dono:dono@nexum.test';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) falhas++; };
async function api(rota, d = {}, tok) { const r = await fetch(B + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: tok } : {}) }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status, j }); return j; }
const dono = (r, d) => api('/api/dono/' + r, d, DONO);
// assinatura de teste: PNG 320x110 com rabiscos
function png(w, h) {
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 4 + 1) + 1 + x * 4, on = Math.abs(Math.sin(x / 9 + y / 31) * 40 + 55 - y) < 3 || ((x * 7 + y * 13) % 97 === 0); raw[i] = 20; raw[i + 1] = 30; raw[i + 2] = 60; raw[i + 3] = on ? 255 : 0; }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return 'data:image/png;base64,' + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw, { level: 0 })), ch('IEND', Buffer.alloc(0))]).toString('base64');
}
const ASS = png(320, 110);

await dono('config', { salvar: { origens: { NEXUMCELL: { url: 'https://cell.test/api/nexum-pay' }, DATACON: { url: 'https://datacon.test/nexumPay' } }, empresa: { razao: 'NEXUM Tecnologia Ltda', cnpj: '12345678000199', email: 'contato@nexum.test' } } });
await dono('sincronizar');
const cl = (await dono('clientes')).itens, rh = cl.find((c) => c.nome.startsWith('Clínica')), cel = cl.find((c) => c.nome === 'Foz Celulares'), dc = cl.find((c) => c.origem === 'DATACON');
await dono('acesso', { acao: 'liberar', matriculas: [rh.matricula, cel.matricula, dc.matricula] });
await dono('modoOrigem', { origem: 'NEXUMCELL', cobrar: true });
await dono('gerarMes', {});
async function senhaDoEmail(para) { const l = (await (await fetch(B + '/__log')).json()).filter((x) => x[0] === 'brevo' && /acesso ao Nexum Pay/.test(x[1]) && x[3].includes(para)); const h = l.at(-1)?.[4] || ''; const m = h.match(/primeiro acesso<\/div><div[^>]*>([^<]+)</); return m ? m[1] : ''; }
async function entrar(m) { const em = cl.find((c) => c.matricula === m).email, sp = await senhaDoEmail(em); const e = await api('/api/entrar', { matricula: m, senha: sp }); const t = await api('/api/trocarSenha', { atual: sp, nova: 'NexumForte9' }, 'Bearer ' + e.token); return 'Bearer ' + t.token; }

// tabela pública (o NEXUM RH mostra antes de levar ao Nexum Pay)
const pr = await api('/api/fidelidadePrecos', { origem: 'NEXUM_RH' });
ok(pr.meses === 12 && pr.planos.map((p) => p.fiel).join() === '149,299,539' && pr.planos[1].cheio === 349, 'preços públicos do RH: ' + pr.planos.map((p) => `${p.k} ${p.cheio}→${p.fiel}`).join(', '));
const pc = await api('/api/fidelidadePrecos', { origem: 'NEXUMCELL' }); ok(pc.descontoPct === 10 && pc.meses === 12, 'NexumCell já com 10% por 12 meses (padrão): ' + JSON.stringify(pc).slice(0, 120));
const pd = await api('/api/fidelidadePrecos', { origem: 'DATACON' }); ok(pd.descontoPct === 10 && pd.meses === 12, 'DATACON já com 10% por 12 meses (padrão)');

// cliente do RH
const T = await entrar(rh.matricula);
const v = await api('/api/fidelidade', {}, T);
ok(!v.ativa && v.oferta?.atual === 'profissional' && v.oferta.planos.length === 3 && /CLÁUSULA 3ª/.test(v.contratos.profissional), 'cliente vê a oferta e o contrato de cada plano');
const fatAntes = (await api('/api/eu', {}, T)).faturas.find((f) => f.situacao === 'ABERTA');
for (const [d, m] of [[{ plano: 'profissional', nome: 'Ana', cpf: '52998224725', assinatura: ASS, aceito: true }, 'nome'], [{ plano: 'profissional', nome: 'Ana Lima', cpf: '11111111111', assinatura: ASS, aceito: true }, 'CPF'], [{ plano: 'profissional', nome: 'Ana Lima', cpf: '52998224725', assinatura: 'x', aceito: true }, 'assinatura'], [{ plano: 'profissional', nome: 'Ana Lima', cpf: '52998224725', assinatura: ASS }, 'aceite']]) {
  try { await api('/api/fidelidade', { acao: 'aderir', ...d }, T); ok(false, 'aceitou sem ' + m); } catch (er) { ok(er.status === 400, 'recusa sem ' + m + ': ' + er.message); }
}
const a = await api('/api/fidelidade', { acao: 'aderir', plano: 'empresa', nome: 'Ana Paula Lima', cpf: '529.982.247-25', assinatura: ASS, aceito: true }, T);
ok(a.ok && a.fidelidade.mensal === 539 && a.fidelidade.cheio === 589 && a.fidelidade.meses === 12, 'aderiu ao Empresarial com fidelidade: ' + JSON.stringify(a.fidelidade));
ok(a.email === 'rh@bemviver.test', 'contrato enviado para ' + a.email);
ok(a.faturasAjustadas === 1, 'mensalidade em aberto ajustada: ' + a.faturasAjustadas);
const eu = await api('/api/eu', {}, T), fat = eu.faturas.find((f) => f.id === fatAntes.id);
ok(fat.valor === 539 && fat.asaas?.linhaDigitavel, `fatura ${fatAntes.valor} → ${fat.valor} com boleto novo`);
ok(eu.cliente.valorMensal === 539 && eu.cliente.plano === 'empresa', 'mensalidade do cliente = 539 no plano Empresarial');
const log = await (await fetch(B + '/__log')).json();
ok(log.some((l) => l[0] === 'brevo' && /Plano Fidelidade/.test(l[1]) && /Contrato-Plano-Fidelidade/.test(l[2][0] || '')), 'e-mail com o contrato em PDF anexado');
ok(log.filter((l) => l[0] === 'asaas' && l[1] === 'DELETE').length >= 1, 'boleto antigo cancelado no Asaas');
try { await api('/api/fidelidade', { acao: 'aderir', plano: 'empresa', nome: 'Ana Paula Lima', cpf: '52998224725', assinatura: ASS, aceito: true }, T); ok(false, 'aderiu 2x'); } catch (er) { ok(er.status === 400, 'não deixa aderir duas vezes'); }
const v2 = await api('/api/fidelidade', {}, T); ok(v2.ativa && v2.mes === 1 && v2.fidelidade.planoNome === 'Empresarial', 'tela mostra fidelidade ativa, mês ' + v2.mes);
await dono('sincronizar'); const rhDepois = (await dono('clientes')).itens.find((c) => c.matricula === rh.matricula);
ok(rhDepois.valorMensal === 539 && rhDepois.plano === 'empresa', 'sincronização mantém 539 (tenant agora é Empresarial)');
const tn = globalThis.__BANCO; // banco fica no outro processo: confere pelo dono
const df = await dono('fidelidade', {}); ok(df.clientes.length === 1 && df.clientes[0].ativa && df.rh.planos.length === 3, 'Portal do Dono lista o cliente em fidelidade');
const ctt = await dono('fidelidadeContrato', { tok: df.clientes[0].tok }); ok(/Ana Paula Lima/.test(ctt.html) && ctt.hash.length === 64, 'contrato assinado guardado com hash');
const adm = await (await fetch(B + '/__doc/fidelidadeAdesoes/' + df.clientes[0].tok)).json().catch(() => null);
if (adm) ok(adm.status === 'assinada' && adm.precoFiel === 539, 'fidelidadeAdesoes gravado (Painel do Dono do RH vê o contrato)');
const tnt = await (await fetch(B + '/__doc/tenants/t_rh1')).json().catch(() => null);
if (tnt) ok(tnt.plano === 'empresa' && tnt.fidelidade?.mensal === 539 && tnt.fidelidade?.descontoMensal === 50, 'tenant do RH com plano Empresarial e fidelidade');

// NexumCell: dono liga 10%
try { await dono('fidelidade', { salvar: { NEXUMCELL: { ligada: true, descontoPct: 0 } } }); ok(false, 'ligou sem %'); } catch (er) { ok(er.status === 400, 'não liga sem percentual'); }
await dono('fidelidade', { salvar: { NEXUMCELL: { ligada: true, descontoPct: 10, meses: 12 } } });
const pc2 = await api('/api/fidelidadePrecos', { origem: 'NEXUMCELL' }); ok(pc2.descontoPct === 10, 'NexumCell com 10% ligado');
ok(pc2.niveis?.length === 2 && pc2.niveis[0].licencas === 2 && pc2.niveis[1].licencas === 10 && pc2.niveis[1].meses === 24, 'NexumCell: Básica 2 licenças e Premium 10 licenças em 24 meses: ' + JSON.stringify(pc2.niveis));
const T2 = await entrar(cel.matricula), vc = await api('/api/fidelidade', {}, T2);
ok(vc.oferta?.tipo === 'percentual' && vc.oferta.planos[0].cheio === 79.99 && vc.oferta.planos[0].fiel === 71.99 && vc.oferta.planos.length === 2, 'NexumCell: 79,99 → ' + vc.oferta?.planos[0].fiel + ', 2 níveis');
ok(/LICENÇAS DE VENDA EM BÔNUS/.test(vc.contratos.premium) && /10 \(dez\) licenças/.test(vc.contratos.premium) && /24 \(vinte e quatro\) meses/.test(vc.contratos.premium) && /2 \(duas\) licenças/.test(vc.contratos.basica), 'contrato de cada nível com as licenças e o prazo');
// rota pelo CNPJ: o login do RH não vê a NexumCell de outro CNPJ
try { await api('/api/fidelidade', { origem: 'NEXUMCELL' }, T); ok(false, 'RH viu NexumCell de outro CNPJ'); } catch (er) { ok(er.status === 404, 'outro CNPJ: ' + er.message); }
const vc2 = await api('/api/fidelidade', { origem: 'NEXUMCELL' }, T2); ok(vc2.matricula === cel.matricula && vc2.origem === 'NEXUMCELL', 'escolha pelo sistema no mesmo login');
await fetch(B + '/__falharLic?on=1');
const ac = await api('/api/fidelidade', { acao: 'aderir', plano: 'premium', origem: 'NEXUMCELL', nome: 'Carla Mendes', cpf: '52998224725', assinatura: ASS, aceito: true }, T2);
ok(ac.ok && ac.fidelidade.mensal === 71.99 && ac.fidelidade.meses === 24 && ac.fidelidade.licencas === 10 && ac.fidelidade.licencasCredito?.ok === false, 'cliente NexumCell aderiu à Premium; licenças pendentes com o servidor fora: ' + JSON.stringify(ac.fidelidade.licencasCredito));
await fetch(B + '/__falharLic?on=0');
const dfc = await dono('fidelidade', { creditar: cel.matricula }); const cc = dfc.clientes.find((c) => c.matricula === cel.matricula);
ok(cc.licencas === 10 && cc.licencasCredito?.ok && cc.licencasCredito.loja === 'Foz Celulares Matriz', 'dono creditou as licenças na hora: ' + JSON.stringify(cc.licencasCredito));
const lg = (await (await fetch(B + '/__log')).json()).filter((l) => l[0] === 'origem' && l[2] === 'licencasBrinde'); ok(lg.length === 2, 'servidor da NexumCell chamado 2 vezes (falha + sucesso): ' + lg.length);
await dono('fidelidade', { salvar: { NEXUMCELL: { ligada: true, descontoPct: 10, meses: 12, licencas: 3, premium: { ligada: true, descontoPct: 15, meses: 18, licencas: 12 } } } });
const pc3 = await api('/api/fidelidadePrecos', { origem: 'NEXUMCELL' }); ok(pc3.niveis[0].licencas === 3 && pc3.niveis[1].descontoPct === 15 && pc3.niveis[1].meses === 18 && pc3.niveis[1].licencas === 12, 'dono muda licenças, % e prazo dos níveis');
await dono('sincronizar'); const celD = (await dono('clientes')).itens.find((c) => c.matricula === cel.matricula); ok(celD.valorMensal === 71.99, 'sincronização mantém 10% de desconto: ' + celD.valorMensal);
const T3 = await entrar(dc.matricula), vd0 = await api('/api/fidelidade', {}, T3); ok(vd0.oferta && vd0.oferta.descontoPct === 10, 'DATACON oferece 10%: ' + JSON.stringify(vd0.oferta).slice(0, 140));
await dono('fidelidade', { salvar: { DATACON: { ligada: false, descontoPct: 10, meses: 12 } } }); const vd = await api('/api/fidelidade', {}, T3); ok(vd.oferta === null, 'DATACON desligado pelo dono: sem oferta');
const ctr = await dono('fidelidadeContrato', { tok: ac.fidelidade.tok }); fs.writeFileSync('/tmp/contrato-fid.html', ctr.html);
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
