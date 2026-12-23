// Ofertas da NEXUM para a empresa (23/12/2026): a equipe manda pelo CRM (Plano Fidelidade, upgrade ou proposta com link)
// e o app do cliente mostra no Início. Lê tenants/{empresa}/ofertasNexum, gravado pelo CRM; o servidor só lê e marca
// quando a empresa viu (vistoPayEm). Vale para as contratações do NEXUM RH do mesmo CNPJ que estão liberadas.
import { db, erro, agora, hoje, exigirCliente } from './base.js';
import { grupoCnpj } from './cliente.js';

const LINK_OK = /^https:\/\/(pay|vendas|rh)\.nexumdp\.com\.br\//;
const pub = (tid, matricula, empresa, id, o) => ({ id, tid, matricula, empresa, tipo: String(o.tipo || ''), titulo: String(o.titulo || '').slice(0, 140), texto: String(o.texto || '').slice(0, 1500),
  link: LINK_OK.test(String(o.link || '')) ? String(o.link) : '', plano: o.plano || '', mensal: Number(o.mensal) || 0, cheio: Number(o.cheio) || 0, meses: Number(o.meses) || 1,
  total: Number(o.total) || 0, desconto: Number(o.desconto) || 0, validade: o.validade || '', criadoEm: o.criadoEm || '', vista: !!o.vistoPayEm });

async function empresasRh(c) {
  return (await grupoCnpj(c)).filter((x) => (x.matricula === c.matricula || x.situacaoAcesso === 'LIBERADO') && x.origem === 'NEXUM_RH' && x.origemId);
}

export const ROTAS_CLIENTE_OFERTAS = {
  async ofertas(d, req) {
    const c = await exigirCliente(req), dia = hoje(), itens = [];
    for (const x of (await empresasRh(c)).slice(0, 6)) {
      let s; try { s = await db.collection('tenants').doc(x.origemId).collection('ofertasNexum').where('status', '==', 'enviada').get(); } catch (e) { continue; }
      for (const q of s.docs) { const o = q.data() || {}; if (o.canais && o.canais.pay === false) continue; if (o.validade && o.validade < dia) continue; itens.push(pub(x.origemId, x.matricula, x.nome || '', q.id, o)); }
    }
    itens.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
    return { itens: itens.slice(0, 10) };
  },
  async ofertaVista(d, req) {
    const c = await exigirCliente(req), tid = String(d.tid || ''), id = String(d.id || '');
    if (!/^[\w-]{1,80}$/.test(tid) || !/^[\w-]{1,80}$/.test(id)) throw erro('Oferta não encontrada.', 404);
    if (!(await empresasRh(c)).some((x) => x.origemId === tid)) throw erro('Oferta não encontrada.', 404);
    const ref = db.collection('tenants').doc(tid).collection('ofertasNexum').doc(id), s = await ref.get();
    if (!s.exists) throw erro('Oferta não encontrada.', 404);
    if (!(s.data() || {}).vistoPayEm) await ref.set({ vistoPayEm: agora() }, { merge: true });
    return { ok: true };
  }
};
