import { NextResponse } from 'next/server';
import { one } from '@/lib/db';

/** Images publiques du catalogue (fichiers de type « produit » uniquement). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await one(`SELECT mime, data FROM files WHERE id = $1 AND kind = 'produit'`, [Number(id) || 0]);
  if (!f) return new NextResponse('Introuvable', { status: 404 });
  const raw = f.data as unknown;
  const buf = typeof raw === 'string' ? Buffer.from(raw.replace(/^\\x/, ''), 'hex') : Buffer.from(raw as Uint8Array);
  return new NextResponse(new Uint8Array(buf), {
    headers: { 'Content-Type': f.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  });
}
