import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignJWT, jwtVerify } from 'jose';
import { one, Row } from './db';

const COOKIE = 'cabahub_session';
const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET || 'dev-secret-change-me');

export type Role = 'superadmin' | 'admin' | 'client' | 'importer';

export async function createSession(userId: number, role: Role) {
  const token = await new SignJWT({ uid: userId, role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser(): Promise<Row | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const u = await one('SELECT * FROM users WHERE id = $1', [payload.uid]);
    if (!u || u.status !== 'active') return null;
    return u;
  } catch {
    return null;
  }
}

export const isAdmin = (u: Row | null) => !!u && (u.role === 'admin' || u.role === 'superadmin');

export async function requireUser(roles?: Role[]): Promise<Row> {
  const u = await getUser();
  if (!u) redirect('/connexion');
  if (roles && !roles.includes(u.role) && !(isAdmin(u) && roles.some((r) => r === 'admin'))) {
    if (isAdmin(u)) return u; // admins can see everything
    redirect('/espace');
  }
  return u;
}

export async function requireAdmin(): Promise<Row> {
  const u = await getUser();
  if (!u) redirect('/connexion');
  if (!isAdmin(u)) redirect('/espace');
  return u;
}

export function homeFor(role: string) {
  if (role === 'client') return '/client';
  if (role === 'importer') return '/importateur';
  return '/admin';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function alias(u: any) {
  return (u.role === 'importer' ? 'Importateur ' : 'Client ') + 'CB-' + String(u.id).padStart(3, '0');
}
