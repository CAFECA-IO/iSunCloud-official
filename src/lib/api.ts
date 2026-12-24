export function json(data: unknown, status = 200, headers?: Record<string, string>) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function allowedOrigin(request: Request) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true; // Native clients do not send Origin.
  try {
    const url = new URL(origin);
    return ['https:', 'http:'].includes(url.protocol) && url.host === request.headers.get('host');
  } catch {
    return false;
  }
}

// Enforce the byte limit on the stream as well as on Content-Length.
export async function readBody(request: Request, maxBytes: number) {
  if (!allowedOrigin(request)) return json({ error: 'Forbidden' }, 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: 'Expected JSON' }, 415);
  }
  if (Number(request.headers.get('content-length')) > maxBytes) return json({ error: 'Too large' }, 413);
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'Missing request body' }, 400);
  const bytes = new Uint8Array(maxBytes);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.length > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return json({ error: 'Too large' }, 413);
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset)));
    if (isObject(body)) return body;
  } catch {
    // Do not echo input or parser details.
  } finally {
    reader.releaseLock();
  }
  return json({ error: 'Invalid JSON object' }, 400);
}
