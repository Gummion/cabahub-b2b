import crypto from 'crypto';
import { qp, one } from './db';

/** Hides phone numbers, e-mails, social handles and links in a message. */
export function maskContacts(text: string): { text: string; masked: boolean } {
  let masked = false;
  const rep = (s: string, re: RegExp) =>
    s.replace(re, () => {
      masked = true;
      return '[coordonnées masquées]';
    });
  let t = text;
  t = rep(t, /[\w.+-]+@[\w-]+\.[\w.-]+/gi); // e-mails
  t = rep(t, /(https?:\/\/|www\.)\S+/gi); // links
  t = rep(t, /\b(wa\.me|whatsapp|viber|telegram|t\.me|instagram|insta|facebook|fb\.com|snap(chat)?|tiktok|messenger|imo)\b[^\s]*/gi);
  t = rep(t, /@[a-z0-9_.]{3,}/gi); // handles
  // Phone numbers: 8+ digits, possibly separated by spaces, dots, dashes, written with letters O for 0
  t = rep(t, /(\+|00)?(?:[\dOo][\s.\-/]?){8,}[\dOo]/g);
  // Spelled-out digits sequences (zero six six…)
  t = rep(
    t,
    /\b((z[ée]ro|un|deux|trois|quatre|cinq|six|sept|huit|neuf|sifr|wahed|zouj|tlata|arba|khamsa|setta|sebaa|tmenya|tesaa)[\s,.-]+){5,}\w+/gi,
  );
  return { text: t, masked };
}

export function randomToken(len = 16) {
  return crypto.randomBytes(len).toString('base64url');
}

export function code4() {
  return String(crypto.randomInt(0, 10000)).padStart(4, '0');
}

export function normPhone(p: string) {
  let x = (p || '').replace(/[^\d+]/g, '');
  if (x.startsWith('00')) x = '+' + x.slice(2);
  if (x.startsWith('0') && x.length === 10) x = '+213' + x.slice(1);
  return x;
}

export async function audit(actorId: number | null, action: string, entity?: string, entityId?: number | null, details?: unknown) {
  await qp('INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [
    actorId,
    action,
    entity ?? null,
    entityId ?? null,
    details ? JSON.stringify(details) : null,
  ]);
}

export async function notify(userId: number | null | undefined, text: string, link?: string) {
  if (!userId) return;
  await qp('INSERT INTO notifications (user_id, text, link) VALUES ($1,$2,$3)', [userId, text, link ?? null]);
}

export async function notifyAdmins(text: string, link?: string) {
  await qp(
    `INSERT INTO notifications (user_id, text, link) SELECT id, $1, $2 FROM users WHERE role IN ('admin','superadmin') AND status='active'`,
    [text, link ?? null],
  );
}

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

/** Stores an uploaded file. Returns its id, or null when no file was sent. */
export async function saveFile(
  f: FormDataEntryValue | null,
  ownerId: number,
  kind: string,
  orderId?: number | null,
): Promise<{ id: number; duplicate: boolean } | null> {
  if (!f || typeof f === 'string' || f.size === 0) return null;
  if (f.size > 3.5 * 1024 * 1024) throw new Error('Fichier trop lourd (3,5 Mo maximum) : ' + f.name);
  const mime = f.type || 'application/octet-stream';
  if (!ALLOWED.includes(mime)) throw new Error('Type de fichier non accepté : ' + f.name);
  const buf = Buffer.from(await f.arrayBuffer());
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const dup = await one('SELECT id FROM files WHERE sha256 = $1 AND kind = $2 LIMIT 1', [sha, kind]);
  const r = await one(
    'INSERT INTO files (owner_id, order_id, kind, name, mime, size, sha256, data) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
    [ownerId, orderId ?? null, kind, f.name.slice(0, 200), mime, f.size, sha, '\\x' + buf.toString('hex')],
  );
  return { id: r!.id, duplicate: !!dup };
}

export function num(v: FormDataEntryValue | null, def = 0): number {
  if (v == null || v === '') return def;
  const x = Number(String(v).replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(x) ? x : def;
}
export function str(v: FormDataEntryValue | null): string {
  return v == null ? '' : String(v).trim();
}

/** Enregistre des octets déjà en mémoire (image téléchargée depuis un lien produit, par exemple). */
export async function saveBuffer(buf: Buffer, mime: string, name: string, ownerId: number, kind: string) {
  if (buf.length > 3.5 * 1024 * 1024) throw new Error('Image trop lourde');
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const r = await one(
    'INSERT INTO files (owner_id, order_id, kind, name, mime, size, sha256, data) VALUES ($1,NULL,$2,$3,$4,$5,$6,$7) RETURNING id',
    [ownerId, kind, name.slice(0, 200), mime, buf.length, sha, '\\x' + buf.toString('hex')],
  );
  return r!.id as number;
}
