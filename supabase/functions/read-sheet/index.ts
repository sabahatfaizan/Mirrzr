// Holds ANTHROPIC_API_KEY so it never ships in the APK.
// The rate limit is in memory, so it is best-effort and resets when the function restarts.
const hits = new Map<string, number[]>();

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const sheetPrompt = (n: number) =>
  `You are reading a student's MCQ answer sheet from the photo(s) (Bangladesh NCTB Class 9–10 exam style). The student marked answers with a TICK or check mark (not a filled circle) next to or inside the chosen option. Options are labelled A/B/C/D or ক/খ/গ/ঘ (ক=A, খ=B, গ=C, ঘ=D) or 1/2/3/4. Read carefully by question number. The sheet has questions 1 to ${n}. For each question return the single option letter ticked, as A, B, C or D. If no option is ticked return null. If more than one option is ticked or you cannot tell, return null and list the question number in "unclear". Do not guess and do not try to solve the questions. Return ONLY JSON: {"answers":{"1":"B","2":null},"unclear":[3,7]}`;
const keyPrompt = `This page is an answer key from a guide book. Return ONLY JSON {"key":{"1":"B","2":"C"}} with letters A–D (ক=A, খ=B, গ=C, ঘ=D). If a number has no clear answer, omit it.`;

Deno.serve(async req => {
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405);
  const token = Deno.env.get('APP_TOKEN');
  if (!token || req.headers.get('x-app-token') !== token) return reply({ error: 'Wrong app token.' }, 401);

  const device = req.headers.get('x-device-id') ?? 'unknown';
  const recent = (hits.get(device) ?? []).filter(t => Date.now() - t < 3_600_000);
  if (recent.length >= 30) return reply({ error: 'Too many scans. Try again in an hour.' }, 429);
  hits.set(device, [...recent, Date.now()]);

  const { mode, images, totalQ } = await req.json().catch(() => ({}));
  if (!Array.isArray(images) || images.length < 1 || images.length > 4) return reply({ error: 'Send 1 to 4 photos.' }, 400);
  if (mode === 'sheet' && !(Number.isInteger(totalQ) && totalQ > 0 && totalQ <= 200)) return reply({ error: 'Bad question count.' }, 400);

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-5-5',
      max_tokens: 8000,
      messages: [{ role: 'user', content: [
        ...images.map((data: string) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })),
        { type: 'text', text: mode === 'key' ? keyPrompt : sheetPrompt(totalQ) },
      ] }],
    }),
  });
  if (!res.ok) return reply({ error: 'The reading service failed. Try again.' }, 502);
  const msg = await res.json();
  const text: string = msg.content?.find((c: { type: string }) => c.type === 'text')?.text ?? '';
  try {
    return reply(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)));
  } catch {
    return reply({ error: 'Could not read the photo. Retake it.' }, 502);
  }
});
