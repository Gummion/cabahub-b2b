import { lookup } from 'node:dns/promises';
import net from 'node:net';

const PRIVATE_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.arpa'];

/** Vérifie si une IPv4 ou IPv6 appartient à une plage locale, privée ou réservée. */
export function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const ver = net.isIP(ip);
  if (!ver) return false;
  if (ver === 4) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('fe80:') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  if (ip.startsWith('ff')) return true;
  if (ip.startsWith('::ffff:')) {
    const v4 = ip.slice(7);
    if (net.isIP(v4) === 4) return isPrivateIp(v4);
    const parts = v4.split(':');
    if (parts.length === 2) {
      const hi = parseInt(parts[0], 16);
      const lo = parseInt(parts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        return isPrivateIp(`${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`);
      }
    }
    return true;
  }
  return false;
}

/** Vérifie si un nom d’hôte désigne une cible locale ou privée (anti-SSRF). */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost') return true;
  if (PRIVATE_HOST_SUFFIXES.some((s) => host.endsWith(s))) return true;
  if (net.isIP(host)) return isPrivateIp(host);
  return false;
}

/** Valide une URL externe HTTP(S) avant requête serveur (anti-SSRF). */
export function safeExternalUrl(raw: string, requireHttps = false): URL | null {
  try {
    const u = new URL(raw);
    if (requireHttps ? u.protocol !== 'https:' : !/^https?:$/.test(u.protocol)) return null;
    if (u.username || u.password) return null;
    if (isPrivateHost(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

/** Effectue un fetch externe en bloquant les IP privées (DNS inclus) et en validant les redirections. */
export async function safeFetchExternal(
  initial: URL,
  opts: RequestInit & { requireHttps?: boolean; timeoutMs?: number; maxRedirects?: number } = {},
): Promise<Response | null> {
  const { requireHttps = false, timeoutMs = 9000, maxRedirects = 3, ...init } = opts;
  let current: URL | null = initial;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!current || isPrivateHost(current.hostname)) return null;
    const host = current.hostname.replace(/^\[|\]$/g, '');
    if (!net.isIP(host)) {
      const addrs = await lookup(host, { all: true }).catch(() => []);
      if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return null;
    }
    const res = await fetch(current, {
      ...init,
      redirect: 'manual',
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    if (!res) return null;
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc || hop === maxRedirects) return null;
      current = safeExternalUrl(new URL(loc, current).href, requireHttps);
      continue;
    }
    return res;
  }
  return null;
}

/** Valide un chemin relatif interne pour éviter les redirections ouvertes (`//evil`, `\evil`). */
export function safeNextPath(raw: string): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || /[\x00-\x1f\x7f]/.test(raw)) {
    return null;
  }
  return raw;
}

/** Neutralise l’injection de formules CSV/Excel (=, +, -, @, tabulation, retour chariot). */
export function csvFormulaSafe(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  }
  const s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) return `'${s}`;
  return s;
}
