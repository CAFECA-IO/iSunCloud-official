import { constants } from 'node:fs';
import { mkdir, open, opendir, lstat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { canPublishReport } from '@/lib/public_report';

const DIRECTORY = path.join(process.cwd(), 'data', 'reports');
const REPORT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const MAX_REPORT_BYTES = 64 * 1024;
const reportPath = (id: string) => path.join(DIRECTORY, `${id}.md`);

export async function saveReport(content: string) {
  if (Buffer.byteLength(content) > MAX_REPORT_BYTES || !canPublishReport(content)) throw Error('Invalid report');
  await mkdir(DIRECTORY, { recursive: true, mode: 0o700 });
  const id = crypto.randomUUID();
  await writeFile(reportPath(id), content, { flag: 'wx', mode: 0o600 });
  return id;
}

export async function readReport(id: string) {
  if (!REPORT_ID.test(id)) return null;
  try {
    const file = await open(reportPath(id), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > MAX_REPORT_BYTES) return null;
      const content = await file.readFile('utf8');
      return canPublishReport(content) ? content : null;
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}

export async function recentReports() {
  const candidates: { id: string; time: number }[] = [];
  const directory = await opendir(DIRECTORY).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!directory) return [];
  for await (const entry of directory) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const id = entry.name.slice(0, -3);
    if (!REPORT_ID.test(id)) continue;
    const stat = await lstat(reportPath(id)).catch(() => null);
    if (!stat?.isFile() || stat.size > MAX_REPORT_BYTES) continue;
    candidates.push({ id, time: stat.mtimeMs });
    candidates.sort((a, b) => b.time - a.time);
    if (candidates.length > 10) candidates.pop();
  }
  const results = await Promise.all(candidates.map(async ({ id }) => {
    const content = await readReport(id);
    if (!content) return null;
    const title = content.match(/^#+[ \t]+(.+)$/m)?.[1].trim().slice(0, 180) || 'Untitled Report';
    return { id, title };
  }));
  return results.filter(Boolean);
}
