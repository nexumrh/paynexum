// IA do Nexum Pay com reservas grátis (22/12/2026): Groq primeiro; se falhar, Gemini (segredo GEMINI_API_KEY)
// e por último o Workers AI da própria Cloudflare (ligação "AI" no Worker). Tudo opcional: sem chave, a reserva é pulada.
import { env } from './base.js';

// Modelos que a Groq já desligou: se estiverem salvos na configuração, são ignorados.
const DESLIGADOS = new Set(['llama-3.3-70b-versatile', 'llama3-70b-8192', 'llama3-8b-8192', 'mixtral-8x7b-32768', 'gemma2-9b-it']);
export const MODELOS_GROQ = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'];
const GEMINI_PADRAO = 'gemini-3.5-flash-lite';
const CF_PADRAO = '@cf/meta/llama-3.1-8b-instruct';

// Opções de raciocínio por família (o gpt-oss e o qwen3.8 pensam antes de responder; aqui o pensamento fica escondido).
const opcGroq = (m, max) => /^openai\/gpt-oss/.test(m) ? { reasoning_effort: 'low', include_reasoning: false, max_tokens: max + 400 }
  : /^qwen\/qwen3\.8/.test(m) ? { reasoning_effort: 'none', reasoning_format: 'hidden', max_tokens: max } : { max_tokens: max };
const limpar = (t) => String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

async function groq(msgs, { max, temp, modelo }) {
  const chave = env('GROQ_API_KEY'); if (!chave) return null;
  const lista = [modelo, ...MODELOS_GROQ].filter((x, i, a) => x && !DESLIGADOS.has(x) && a.indexOf(x) === i);
  for (const m of lista) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: m, messages: msgs, temperature: temp, ...opcGroq(m, max) }), signal: AbortSignal.timeout(20000) });
      if (r.status === 401) return null; // chave inválida: não adianta tentar outro modelo da Groq
      if (!r.ok) continue;
      const t = limpar((await r.json()).choices?.[0]?.message?.content);
      if (t) return { texto: t, fonte: 'groq', modelo: m };
    } catch { /* tenta o próximo */ }
  }
  return null;
}

async function gemini(msgs, { max, temp }) {
  const chave = env('GEMINI_API_KEY'); if (!chave) return null;
  const m = env('GEMINI_MODELO', GEMINI_PADRAO);
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: m, messages: msgs, temperature: temp, max_tokens: max }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    const t = limpar((await r.json()).choices?.[0]?.message?.content);
    return t ? { texto: t, fonte: 'gemini', modelo: m } : null;
  } catch { return null; }
}

async function cloudflare(msgs, { max }) {
  const ai = globalThis.__ligacoes && globalThis.__ligacoes.AI; if (!ai || typeof ai.run !== 'function') return null;
  const m = env('CF_IA_MODELO', CF_PADRAO);
  try {
    const r = await ai.run(m, { messages: msgs, max_tokens: max });
    const t = limpar(r && (r.response ?? r.result?.response));
    return t ? { texto: t, fonte: 'cloudflare', modelo: m } : null;
  } catch { return null; }
}

/** Responde com a primeira IA que funcionar. Devolve { texto, fonte, modelo } ou null. */
export async function iaResponder(msgs, o = {}) {
  const opc = { max: o.max || 400, temp: o.temp ?? 0.3, modelo: o.modelo };
  return (await groq(msgs, opc)) || (await gemini(msgs, opc)) || (await cloudflare(msgs, opc));
}

/** O que está ligado (para a rota /saude e o Portal do Dono). */
export function iaSituacao() {
  return { groq: !!env('GROQ_API_KEY'), gemini: !!env('GEMINI_API_KEY'), cloudflare: !!(globalThis.__ligacoes && globalThis.__ligacoes.AI), modelo: MODELOS_GROQ[0] };
}
