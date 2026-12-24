import { DEFAULT_GOOGLE_MODEL_NAME } from '@/constants/default/ai';
import { LANGUAGES, type Locale } from '@/constants/languages';
import { getRandomErrorMessage } from '@/constants/chat_errors';
import { isObject, json, readBody } from '@/lib/api';
import { canPublishReport } from '@/lib/public_report';
import { MAX_REPORT_BYTES, saveReport } from '@/lib/reports';

// Bound provider work per server process, independent of spoofable forwarding headers.
const starts: number[] = [];
let active = 0;

async function generateReport(message: string, language: Locale, model: string, key: string, signal: AbortSignal) {
  const instruction = `Write a technical Markdown report on iSunCloud or the Ascent GX10 in ${language}.
The GX10 has 1 PFLOPS compute, 128 GB unified memory, a 1 TB PCIe 5.0 NVMe SSD, 10GbE and Wi-Fi 7.
Address shared computing, deployment, AI training, fine-tuning or inference. For unrelated requests offer to explain these capabilities.
Include a summary, analysis, applicable specifications and a recommendation. Use headings starting at level 2. Never include HTML or images.`;
  const result = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instruction }] },
      contents: [{ role: 'user', parts: [{ text: message }] }],
      generationConfig: { maxOutputTokens: 4096, candidateCount: 1 },
    }),
  });
  if (!result.ok) throw Error('Provider unavailable');
  const data = await result.json();
  const parts: unknown = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) throw Error('No report');
  const text = parts.map(part => isObject(part) && !part.thought && typeof part.text === 'string' ? part.text : '')
    .join('').trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, '$1').trim();
  if (!text) throw Error('Empty report');
  return `# ${message}\n\n${text}`;
}

export async function POST(request: Request) {
  const body = await readBody(request, 12 * 1024);
  if (body instanceof Response) return body;
  const message = typeof body.message === 'string' ? body.message.trim().replace(/\s+/g, ' ') : '';
  const language = LANGUAGES.find(l => l.code === (body.language ?? 'en'))?.code;
  if (!message || message.length > 2000 || !language ||
      (body.publish !== undefined && typeof body.publish !== 'boolean')) {
    return json({ error: 'Invalid question, language or publication option' }, 400);
  }
  if (!canPublishReport(message)) return json({ error: 'TECHNICAL_TOPICS_ONLY' }, 422);

  const key = process.env.GOOGLE_API_KEY;
  const model = (process.env.GOOGLE_MODEL_NAME || DEFAULT_GOOGLE_MODEL_NAME).replace(/^models\//, '');
  if (!key || !/^[\w.-]{1,100}$/.test(model)) return json({ error: 'Service unavailable' }, 503);
  const now = Date.now();
  while (starts.length && starts[0] <= now - 60_000) starts.shift();
  if (active >= 4 || starts.length >= 12) {
    return json({ error: 'Please try again later' }, 429, { 'Retry-After': '60' });
  }
  starts.push(now);
  active++;
  try {
    const reply = await generateReport(message, language, model, key, request.signal);
    if (Buffer.byteLength(reply) > MAX_REPORT_BYTES) return json({ error: 'Report too large' }, 502);
    if (!canPublishReport(reply)) return json({ error: 'TECHNICAL_TOPICS_ONLY' }, 422);
    if (body.publish === true) return json({ reply, id: await saveReport(reply) });
    return json({ reply });
  } catch {
    return json({ error: getRandomErrorMessage(language) }, 502);
  } finally {
    active--;
  }
}
