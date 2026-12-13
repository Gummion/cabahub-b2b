import { NextResponse } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { one } from '@/lib/db';
import { canView, loadOrder } from '@/lib/orders';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await getUser();
  if (!u) return new NextResponse('Non autorisé', { status: 401 });
  const f = await one('SELECT id, owner_id, order_id, kind, name, mime, data FROM files WHERE id = $1', [(Number(id) || 0)]);
  if (!f) return new NextResponse('Introuvable', { status: 404 });
  let ok = isAdmin(u) || f.owner_id === u.id;
  if (!ok && f.order_id && f.kind !== 'profil') {
    const o = await loadOrder(f.order_id);
    ok = !!o && (await canView(u, o)) && (o.client_id === u.id || o.importer_id === u.id || (o.status === 'open' && f.kind === 'piece_commande'));
  }
  if (!ok) return new NextResponse('Non autorisé', { status: 403 });
  const raw = f.data as unknown;
  const buf = typeof raw === 'string' ? Buffer.from(raw.replace(/^\\x/, ''), 'hex') : Buffer.from(raw as Uint8Array);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': f.mime,
      'Content-Disposition': `inline; filename="${encodeURIComponent(f.name)}"`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
