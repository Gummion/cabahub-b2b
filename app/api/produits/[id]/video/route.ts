import { one } from '@/lib/db';

/** Vidéo d’un produit relayée par CabaHub : le client ne voit jamais l’adresse du site d’origine. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await one(`SELECT video_url FROM products WHERE id = $1`, [Number(id) || 0]);
  const src = p?.video_url as string | undefined;
  if (!src || !/^https:\/\//.test(src)) return new Response('Introuvable', { status: 404 });
  const u = new URL(src);
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[)/.test(u.hostname)) return new Response('Introuvable', { status: 404 });
  const range = req.headers.get('range');
  const up = await fetch(u, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: u.origin + '/', ...(range ? { Range: range } : {}) },
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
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
