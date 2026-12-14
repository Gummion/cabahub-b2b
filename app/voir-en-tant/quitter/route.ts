import { NextResponse } from 'next/server';
import { VIEW_AS_COOKIE } from '@/lib/auth';

/** Origine publique de la requête (en local, Next voit « localhost » même si on appelle 127.0.0.1). */
function originOf(req: Request) {
  const h = req.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

export async function GET(req: Request) {
  const vers = new URL(req.url).searchParams.get('vers') === 'utilisateurs' ? '/admin/utilisateurs' : '/admin/voir-en-tant';
  const res = NextResponse.redirect(new URL(vers, originOf(req)));
  res.cookies.delete(VIEW_AS_COOKIE);
  return res;
}
