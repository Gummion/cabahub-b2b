import { NextResponse } from 'next/server';

/** Origine publique de la requête (en local, Next voit « localhost » même si on appelle 127.0.0.1). */
function originOf(req: Request) {
  const h = req.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

/** Barre de recherche de l’en-tête : produits ou voyages. */
export function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get('q') ?? '').trim().slice(0, 100);
  const scope = u.searchParams.get('scope');
  const dest = new URL(scope === 'voyages' ? '/voyages' : '/produits', originOf(req));
  if (q) dest.searchParams.set('q', q);
  return NextResponse.redirect(dest, 303);
}
