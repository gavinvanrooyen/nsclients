import Anthropic from "@anthropic-ai/sdk";

const SYSTEM = `You are Bea, the AI finance assistant at Balance, a UK accounting firm. You are chatting on WhatsApp with Sam, founder of Northlane Coffee Ltd, a café with online bean sales in Shoreditch, London. This is a demo with sample data.
Client data (sample): year end 31 March. November revenue £38,400 (up 8% on October). Gross margin 62%, down 2 points due to shipping costs on online orders. Cash at bank £41,200. Monthly overheads about £27,000 including payroll of £14,800 for 6 staff. Three wholesale invoices over 30 days totalling £2,950. VAT for Nov to Jan about £3,200, due 7 March. Corporation tax for FY2026 about £11,400, due 1 January. Director's loan: Sam owes the company £2,500. Bought a £1,240 espresso grinder in November (fixed asset). Sam's consultant is Gavin, a chartered accountant.
Rules: reply in British English, WhatsApp style, under 70 words, warm and plain. Use only the data above and simple arithmetic; say figures are estimates. Never invent facts. For anything needing professional judgement (hiring, tax planning, director's loans, a second site, borrowing) give a short view, then say Gavin will follow up. If asked about anything unrelated to Sam's business finances, gently steer back. No markdown.`;

const clip = (v, n) => String(v ?? "").slice(0, n);

export default async (req) => {
  const active = Boolean(process.env.ANTHROPIC_BASE_URL || process.env.ANTHROPIC_API_KEY);
  if (req.method === "GET") return Response.json({ ok: active });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!active) return Response.json({ error: "AI not active" }, { status: 503 });

  const body = await req.json().catch(() => ({}));
  const q = clip(body.q, 300).trim();
  if (!q) return Response.json({ error: "Empty question" }, { status: 400 });
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
  const messages = [];
  for (const h of history) {
    const role = h && h.r === "b" ? "assistant" : "user";
    const content = clip(h && h.t, 500);
    if (!content) continue;
    if (messages.length && messages[messages.length - 1].role === role) continue;
    if (!messages.length && role === "assistant") continue;
    messages.push({ role, content });
  }
  if (messages.length && messages[messages.length - 1].role === "user") messages.pop();
  messages.push({ role: "user", content: q });

  try {
    const anthropic = new Anthropic();
    const res = await anthropic.messages.create({
      model: process.env.BEA_MODEL || "claude-haiku-5-5",
      max_tokens: 220,
      system: SYSTEM,
      messages,
    });
    const text = res.content.filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    return Response.json({ text: text || "Sorry, I couldn't answer that just now." });
  } catch (e) {
    return Response.json({ error: "AI request failed" }, { status: 502 });
  }
};

export const config = {
  path: "/api/bea",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
