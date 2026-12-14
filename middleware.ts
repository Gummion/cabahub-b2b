import { NextRequest, NextResponse } from 'next/server';

/**
 * « Voir en tant que » est en lecture seule : tant que le cookie est présent,
 * toute requête d’écriture (formulaires, actions serveur, API) est refusée.
 * Seule la sortie du mode reste possible.
 */
export function middleware(req: NextRequest) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return NextResponse.next();
  if (!req.cookies.get('cabahub_viewas')) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith('/voir-en-tant/')) return NextResponse.next();
  const isAction = req.headers.has('next-action');
  const body = 'Mode « Voir en tant que » : lecture seule. Quittez ce mode pour agir.';
  if (isAction) return new NextResponse(body, { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const back = req.headers.get('referer') ?? '/';
  const u = new URL(back, req.url);
  u.searchParams.set('err', body);
  return NextResponse.redirect(u, 303);
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|logo.svg|import.js).*)'] };
