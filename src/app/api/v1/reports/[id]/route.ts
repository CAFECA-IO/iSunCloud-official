import { json } from '@/lib/api';
import { readReport } from '@/lib/reports';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const content = await readReport(id);
  return content ? json({ content }) : json({ error: 'Report not found' }, 404);
}
