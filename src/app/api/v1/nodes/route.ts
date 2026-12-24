import { timingSafeEqual } from 'node:crypto';
import { json, readBody } from '@/lib/api';
import { networkView, parseHeartbeat, registerNode } from '@/lib/nodes';

export async function GET(request: Request) {
  try {
    const summary = new URL(request.url).searchParams.get('view') === 'summary';
    return json(await networkView(summary));
  } catch {
    return json({ error: 'Node data unavailable' }, 503);
  }
}

export async function POST(request: Request) {
  const token = process.env.ISUNCLOUD_NODE_TOKEN;
  if (!token || token.length < 32) return json({ error: 'Registration unavailable' }, 503);
  const expected = Buffer.from(`Bearer ${token}`);
  const received = Buffer.from(request.headers.get('Authorization') ?? '');
  if (received.length !== expected.length || !timingSafeEqual(expected, received)) {
    return json({ error: 'Unauthorized' }, 401, { 'WWW-Authenticate': 'Bearer' });
  }
  const body = await readBody(request, 4096);
  if (body instanceof Response) return body;
  const heartbeat = parseHeartbeat(body);
  if (!heartbeat) return json({ error: 'Invalid node report' }, 400);
  try {
    const result = await registerNode(heartbeat);
    return result ? json(result) : json({ error: 'Capacity reached' }, 503);
  } catch {
    return json({ error: 'Registration unavailable' }, 503);
  }
}
