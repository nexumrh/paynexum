// Documentos de pagamento para o CRM NEXUM (botão "Enviar documento" da conversa).
// A equipe procura a empresa pelo código do NEXUM RH (tid), pelo CNPJ ou pela matrícula e recebe as mensalidades pagas,
// com o comprovante (recibo em PDF, igual ao do app) e a nota fiscal (PDF anexado ou link da prefeitura/Asaas).
// Só leitura: nada aqui muda fatura, cliente ou nota.
import { C, erro, texto, soD, config, normMatricula, nomeComp, ORIGENS } from './base.js';
import { notaPub, arquivoNota } from './notas.js';
import { reciboPdf } from './pdf.js';

async function cliente(id) { const s = await C.clientes().doc(id).get(); return s.exists ? { id, ...s.data() } : null; }

async function acharCliente(d) {
  const mat = d.matricula ? normMatricula(d.matricula) : '', tid = texto(d.tid, 80), doc = soD(d.doc);
  if (mat) { const c = await cliente(mat); if (c) return c; }
  if (tid) {
    const ix = (await C.indice().doc(`NEXUM_RH_${tid.replace(/\//g, '_')}`).get()).data();
    if (ix?.matricula) { const c = await cliente(ix.matricula); if (c) return c; }
    const s = await C.clientes().where('origemId', '==', tid).limit(5).get(), x = s.docs.find((y) => y.data().origem === 'NEXUM_RH') || s.docs[0];
    if (x) return { id: x.id, ...x.data() };
  }
  if (doc.length >= 11) {
    const s = await C.clientes().where('doc', '==', doc).limit(10).get(), l = s.docs.map((y) => ({ id: y.id, ...y.data() })).filter((c) => c.situacaoAcesso !== 'EXCLUIDO');
    return l.find((c) => c.origem === 'NEXUM_RH') || l[0] || null;
  }
  return null;
}
const refDe = (f) => (f.competencia ? 'Mensalidade de ' + nomeComp(f.competencia) : f.descricao || 'Fatura');

export const ROTAS_DONO_DOCS = {
  /** {tid?, doc?, matricula?} → cliente do Nexum Pay e as faturas pagas, com recibo e nota fiscal. */
  async documentos(d) {
    const c = await acharCliente(d);
    if (!c) return { cliente: null, faturas: [] };
    const s = await C.faturas().where('matricula', '==', c.id).get();
    const faturas = s.docs.map((x) => ({ id: x.id, ...x.data() })).filter((f) => f.situacao === 'PAGA')
      .sort((a, b) => String(b.pagoData || b.vencimento).localeCompare(String(a.pagoData || a.vencimento))).slice(0, 36)
      .map((f) => { const n = notaPub(f, true); return { id: f.id, ref: refDe(f), competencia: f.competencia || '', tipo: f.tipo || '', valor: f.valor, valorPago: f.valorPago ?? f.valor, pagoData: f.pagoData || '', vencimento: f.vencimento, forma: f.forma || '', recibo: f.recibo || '',
        nota: n ? { situacao: n.situacao, numero: n.numero, pdfUrl: n.pdfUrl, temArquivo: n.temArquivo } : null }; });
    return { cliente: { matricula: c.id, nome: c.nome, email: c.email || '', doc: c.doc || '', origem: c.origem || 'AVULSO', sistema: ORIGENS[c.origem]?.nome || 'NEXUM' }, faturas };
  },

  /** {id} → comprovante (recibo em PDF) de uma fatura paga. */
  async recibo(d) {
    const id = String(d.id || ''), f = (await C.faturas().doc(id).get()).data();
    if (!f || f.situacao !== 'PAGA') throw erro('Comprovante só existe para fatura paga.', 404);
    const cli = await cliente(f.matricula); if (!cli) throw erro('Cliente da fatura não encontrado.', 404);
    const cfg = await config();
    return { nome: `Comprovante-${f.recibo || id}.pdf`, base64: await reciboPdf({ id, f, cli, emp: cfg.empresa, numero: f.recibo || id }), ref: refDe(f) };
  },

  /** {id} → nota fiscal da fatura paga: PDF anexado ({nome, base64}) ou link ({url}). */
  async notaPdf(d) {
    const id = String(d.id || ''), f = (await C.faturas().doc(id).get()).data();
    if (!f || f.situacao !== 'PAGA') throw erro('A nota fiscal fica disponível depois que a fatura é paga.', 404);
    const r = await arquivoNota(id, f);
    if (!r || (!r.base64 && !r.url)) throw erro('A nota fiscal desta fatura ainda não foi emitida.', 404);
    return { ...r, ref: refDe(f), numero: f.nfse?.numero || '' };
  },
};
