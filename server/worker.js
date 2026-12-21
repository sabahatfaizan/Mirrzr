const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type,x-device,x-admin-token",
  "access-control-max-age": "86400"
};
const MAX_BODY = 12 * 1024 * 1024;
const MAX_PARTS = 20;
const DAILY_LIMIT = 60;
const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const normCode = value => String(value ?? "").toUpperCase().replace(/[\s-]+/g, "").replace(/[^A-Z0-9]/g, "");
const str = value => typeof value === "string" || typeof value === "number" ? String(value).trim() : "";

function validPaper(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "Each paper must be an object." };
  const code = str(raw.code);
  const normalized = normCode(code);
  if (!normalized) return { error: "Paper code is required." };
  const level = str(raw.level).toUpperCase();
  if (level !== "SSC" && level !== "HSC") return { error: "Level must be SSC or HSC." };
  const subject = str(raw.subject);
  if (!subject) return { error: "Subject is required." };
  const rawKey = raw.key;
  let answers;
  if (typeof rawKey === "string") answers = [...rawKey.replace(/[\s,;|]+/g, "")];
  else if (Array.isArray(rawKey)) answers = rawKey;
  else if (rawKey && typeof rawKey === "object") {
    const entries = Object.entries(rawKey).sort((a, b) => Number(a[0]) - Number(b[0]));
    if (entries.some(([q], i) => !/^\d+$/.test(q) || Number(q) !== i + 1)) return { error: "Answer object must have consecutive question numbers starting at 1." };
    answers = entries.map(([, value]) => value);
  } else return { error: "Answer key must be a string, list or numbered object." };
  if (!answers.length || answers.length > 200) return { error: "A paper needs between 1 and 200 answers." };
  const key = {};
  for (let i = 0; i < answers.length; i++) {
    const letter = str(answers[i]).toUpperCase();
    if (!["A", "B", "C", "D"].includes(letter)) return { error: `Question ${i + 1} must have an answer from A to D.` };
    key[i + 1] = letter;
  }
  if (raw.total !== undefined && Number(raw.total) !== answers.length) return { error: "Total does not match the number of answers." };
  return { paper: {
    code, level, board: str(raw.board), school: str(raw.school), subject,
    year: str(raw.year), title: str(raw.title) || [level, subject, str(raw.year)].filter(Boolean).join(" "),
    total: answers.length, key
  }, normalized };
}
async function readLibrary(env) {
  const saved = await env.LIB.get("library", "json");
  return saved && Array.isArray(saved.papers) ? saved : { version: 1, updated: "", papers: [] };
}
function authorized(request, env) {
  const expected = env.ADMIN_TOKEN;
  const actual = request.headers.get("x-admin-token") || "";
  if (!expected || actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return diff === 0;
}
async function adminCheck(request, env) {
  return authorized(request, env) ? json({ ok: true }) : json({ error: "Invalid admin passcode." }, 401);
}
async function handleAi(request, env) {
  if (!env.GEMINI_KEY) return json({ error: "The AI server has not been configured yet." }, 503);
  let raw;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > MAX_BODY) return json({ error: "Request is too large. Split the file into smaller parts." }, 413);
    raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: "Request is too large. Split the file into smaller parts." }, 413);
  } catch { return json({ error: "Could not read request body." }, 400); }
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Request body must be valid JSON." }, 400); }
  if (!Array.isArray(body.parts) || body.parts.length > MAX_PARTS || typeof body.prompt !== "string" || !body.prompt.trim()) {
    return json({ error: "Request needs a prompt and a valid parts list." }, 400);
  }
  for (const part of body.parts) {
    if (!part || !["image", "pdf", "text"].includes(part.kind)) return json({ error: "A request part has an unsupported kind." }, 400);
    if (part.kind === "text" ? typeof part.text !== "string" : typeof part.data !== "string") return json({ error: "A request part is missing its content." }, 400);
  }
  if (!authorized(request, env)) {
    const device = (request.headers.get("x-device") || "").slice(0, 100);
    if (!device) return json({ error: "Device ID is missing. Update the app and try again." }, 400);
    const day = new Date().toISOString().slice(0, 10);
    const key = `rate:${day}:${device}`;
    const count = Number(await env.LIB.get(key) || 0);
    if (count >= DAILY_LIMIT) return json({ error: "Daily AI limit reached for this device. Try again tomorrow." }, 429);
    await env.LIB.put(key, String(count + 1), { expirationTtl: 60 * 60 * 48 });
  }
  const contents = [{
    parts: [
      ...body.parts.map(part => part.kind === "text" ? { text: part.text } : {
        inline_data: { mime_type: part.kind === "pdf" ? "application/pdf" : "image/jpeg", data: part.data }
      }),
      { text: body.prompt }
    ]
  }];
  let lastStatus = 503;
  let lastMessage = "Gemini is temporarily unavailable. Try again shortly.";
  for (const model of FALLBACK_MODELS) {
    let response;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
        body: JSON.stringify({ contents, generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 60000 } })
      });
    } catch { lastStatus = 503; lastMessage = "The AI service could not be reached."; continue; }
    const result = await response.json().catch(() => ({}));
    if (response.ok) {
      const text = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("") || "";
      if (text) return json({ text });
      lastStatus = 502; lastMessage = "The AI returned an empty response.";
      continue;
    }
    lastStatus = response.status;
    lastMessage = response.status === 429 ? "The AI service is busy. Wait a moment and retry."
      : response.status === 400 || response.status === 403 ? "The AI server key or request was rejected."
      : "The AI service is temporarily unavailable.";
    if (![400, 404, 429, 500, 502, 503].includes(response.status)) break;
  }
  return json({ error: lastMessage }, lastStatus >= 400 && lastStatus <= 599 ? lastStatus : 503);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "GET" && path === "/library") return json(await readLibrary(env));
    if (request.method === "GET" && path === "/admin/check") return adminCheck(request, env);
    if (request.method === "POST" && path === "/ai") return handleAi(request, env);
    if (path === "/library/papers" && request.method === "POST") {
      if (!authorized(request, env)) return json({ error: "Invalid admin passcode." }, 401);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Request body must be valid JSON." }, 400); }
      const incoming = Array.isArray(body) ? body : body?.papers;
      if (!Array.isArray(incoming) || !incoming.length) return json({ error: "Send one or more papers in a papers list." }, 400);
      const validated = incoming.map(validPaper);
      const bad = validated.find(item => item.error);
      if (bad) return json({ error: bad.error }, 400);
      const seen = new Set();
      for (const item of validated) {
        if (seen.has(item.normalized)) return json({ error: `Duplicate code in this upload: ${item.paper.code}.` }, 400);
        seen.add(item.normalized);
      }
      const library = await readLibrary(env);
      const byCode = new Map(library.papers.map(paper => [normCode(paper.code), paper]));
      for (const item of validated) byCode.set(item.normalized, item.paper);
      const updated = new Date().toISOString().slice(0, 10);
      const next = { version: Number(library.version || 1) + 1, updated, papers: [...byCode.values()] };
      await env.LIB.put("library", JSON.stringify(next));
      return json({ ok: true, addedOrUpdated: validated.length, version: next.version, updated });
    }
    if (request.method === "DELETE" && path.startsWith("/library/papers/")) {
      if (!authorized(request, env)) return json({ error: "Invalid admin passcode." }, 401);
      const code = decodeURIComponent(path.slice("/library/papers/".length));
      const library = await readLibrary(env);
      const before = library.papers.length;
      const papers = library.papers.filter(paper => normCode(paper.code) !== normCode(code));
      if (papers.length === before) return json({ error: "Paper code was not found." }, 404);
      const next = { version: Number(library.version || 1) + 1, updated: new Date().toISOString().slice(0, 10), papers };
      await env.LIB.put("library", JSON.stringify(next));
      return json({ ok: true, deleted: code, version: next.version });
    }
    return json({ error: "Not found." }, 404);
  }
};
