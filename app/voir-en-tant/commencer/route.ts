import { NextResponse } from 'next/server';
import { getRealUser, homeFor, isAdmin, signViewAs, VIEW_AS_COOKIE } from '@/lib/auth';
import { one, qp } from '@/lib/db';

/** Origine publique de la requête (en local, Next voit « localhost » même si on appelle 127.0.0.1). */
function originOf(req: Request) {
  const h = req.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

/** Démarre « Voir en tant que » : ?u=<id> pour un compte, ?u=visiteur pour un visiteur non connecté. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const admin = await getRealUser();
  if (!admin || !isAdmin(admin)) return NextResponse.redirect(new URL('/connexion', originOf(req)));
  const raw = url.searchParams.get('u') ?? '';
  let dest = url.searchParams.get('vers') || '';
  if (!dest.startsWith('/') || dest.startsWith('//')) dest = '';
  let target: number | 'visitor';
  let label: string;
  if (raw === 'visiteur') {
    target = 'visitor';
    label = 'visiteur';
    dest ||= '/';
  } else {
    const t = await one('SELECT id, role, company FROM users WHERE id = $1', [Number(raw)]);
    if (!t) return NextResponse.redirect(new URL('/admin/voir-en-tant?err=Compte+introuvable', originOf(req)));
    if (t.role === 'superadmin' && admin.role !== 'superadmin')
      return NextResponse.redirect(new URL('/admin/voir-en-tant?err=Réservé+au+super+admin', originOf(req)));
    target = Number(t.id);
    label = `${t.role} #${t.id}`;
    dest ||= homeFor(String(t.role));
  }
  await qp(`INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'voir_en_tant', 'user', $2, $3)`, [
    admin.id,
    target === 'visitor' ? null : target,
    JSON.stringify({ label }),
  ]).catch(() => {});
  const res = NextResponse.redirect(new URL(dest, originOf(req)));
  res.cookies.set(VIEW_AS_COOKIE, await signViewAs(Number(admin.id), target), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 2,
  });
  return res;
}
