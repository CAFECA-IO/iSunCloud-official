import { json } from '@/lib/api';
import { recentReports } from '@/lib/reports';

export async function GET() {
  try {
    return json(await recentReports());
  } catch {
    return json({ error: 'Could not list reports' }, 500);
  }
}
