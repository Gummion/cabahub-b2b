import { getUser, isAdmin } from '@/lib/auth';
import { one } from '@/lib/db';
import { safeExternalUrl, safeFetchExternal } from '@/lib/security';

/** Vidéo d’un produit relayée par CabaHub : le client ne voit jamais l’adresse du site d’origine. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await one(`SELECT video_url, status FROM products WHERE id = $1`, [Number(id) || 0]);
  if (!p) return new Response('Introuvable', { status: 404 });
  if (p.status !== 'published') {
    const u = await getUser();
    if (!u || !isAdmin(u)) return new Response('Introuvable', { status: 404 });
  }
  const src = p.video_url as string | undefined;
  const u = src ? safeExternalUrl(src, true) : null;
  if (!u) return new Response('Introuvable', { status: 404 });
  const range = req.headers.get('range');
  const up = await safeFetchExternal(u, {
    requireHttps: true,
    timeoutMs: 20000,
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: u.origin + '/', ...(range ? { Range: range } : {}) },
  });
  if (!up || (!up.ok && up.status !== 206)) return new Response('Vidéo indisponible', { status: 502 });
  const type = up.headers.get('content-type') ?? 'video/mp4';
  if (!/^video\/|octet-stream/.test(type)) return new Response('Format non pris en charge', { status: 415 });
  const h = new Headers({ 'Content-Type': type.startsWith('video/') ? type : 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' });
  for (const k of ['content-length', 'content-range']) {
    const v = up.headers.get(k);
    if (v) h.set(k, v);
  }
  return new Response(up.body, { status: up.status, headers: h });
}
