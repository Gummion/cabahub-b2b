/**
 * Meta (Facebook / Instagram) : un seul pixel pour tout le site, et envoi des mêmes événements par le serveur (API Conversions).
 * Chaque produit est identifié « P-<id> », chaque voyage « V-<id> » ; montants en dinars (DZD).
 * Le navigateur et le serveur envoient le même identifiant d’événement : Meta ne compte qu’une fois.
 */
import { createHash } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { one, qp } from '@/lib/db';

export type MetaConfig = { pixelId: string; testCode: string; capi: boolean };

export async function getMetaConfig(): Promise<MetaConfig> {
  try {
    const rows = await qp(`SELECT key, value FROM app_config WHERE key IN ('meta_pixel_id','meta_test_event_code')`);
    const m = Object.fromEntries(rows.map((r) => [r.key, String(r.value ?? '')]));
    const pixelId = /^\d{10,20}$/.test(m.meta_pixel_id ?? '') ? m.meta_pixel_id : '';
    return { pixelId, testCode: (m.meta_test_event_code ?? '').trim(), capi: !!pixelId && !!process.env.META_CAPI_TOKEN };
  } catch {
    return { pixelId: '', testCode: '', capi: false };
  }
}

const sha = (v: string) => createHash('sha256').update(v).digest('hex');

/** Données d’identification chiffrées (SHA-256) comme l’exige Meta : téléphone au format international sans « + », prénom/nom en minuscules. */
export function hashedUser(u: { phone?: string | null; name?: string | null; wilaya?: string | null; externalId?: string | number | null }) {
  const out: Record<string, string[]> = { country: [sha('dz')] };
  const ph = (u.phone ?? '').replace(/\D/g, '');
  if (ph) out.ph = [sha(ph.startsWith('0') ? '213' + ph.slice(1) : ph)];
  const parts = (u.name ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z؀-ۿ ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (parts[0]) out.fn = [sha(parts[0])];
  if (parts.length > 1) out.ln = [sha(parts[parts.length - 1])];
  const ct = (u.wilaya ?? '').replace(/^\d+\s*-\s*/, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  if (ct) out.ct = [sha(ct)];
  if (u.externalId != null) out.external_id = [sha(String(u.externalId))];
  return out;
}

/** Adresse IP, navigateur et cookies Meta (_fbp, _fbc) de la requête en cours. */
export async function requestUser() {
  const out: Record<string, string> = {};
  try {
    const h = await headers();
    const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || '';
    if (ip) out.client_ip_address = ip;
    const ua = h.get('user-agent');
    if (ua) out.client_user_agent = ua;
    const c = await cookies();
    const fbp = c.get('_fbp')?.value;
    const fbc = c.get('_fbc')?.value;
    if (fbp) out.fbp = fbp;
    if (fbc) out.fbc = fbc;
  } catch {
    /* hors requête (tâche de fond) */
  }
  return out;
}

export type MetaEvent = {
  name: string;
  eventId: string;
  url?: string;
  custom?: Record<string, unknown>;
  user?: Record<string, string[]>;
  fromRequest?: boolean; // ajoute IP, navigateur et cookies de la requête en cours
  actionSource?: 'website' | 'phone_call' | 'system_generated';
  extraUser?: Record<string, string>; // IP, navigateur, cookies mémorisés à la commande
};

/** Envoi par le serveur. Ne bloque jamais la commande : en cas d’erreur, on journalise et on continue. */
export async function sendMetaEvent(e: MetaEvent, opts: { testCode?: string } = {}): Promise<{ ok: boolean; status?: number; body?: string } | undefined> {
  const cfg = await getMetaConfig();
  const token = process.env.META_CAPI_TOKEN;
  if (!cfg.pixelId || !token) return { ok: false, body: !cfg.pixelId ? 'pixel absent' : 'jeton absent' };
  try {
    const req = e.fromRequest === false ? {} : await requestUser();
    const body: Record<string, unknown> = {
      data: [
        {
          event_name: e.name,
          event_time: Math.floor(Date.now() / 1000),
          event_id: e.eventId,
          action_source: e.actionSource ?? 'website',
          event_source_url: e.url ? new URL(e.url, 'https://www.cabahub2b.com').toString() : undefined,
          user_data: { ...(e.extraUser ?? {}), ...req, ...(e.user ?? {}) },
          custom_data: e.custom ?? {},
        },
      ],
    };
    if (opts.testCode || cfg.testCode) body.test_event_code = opts.testCode || cfg.testCode;
    const v = process.env.META_GRAPH_VERSION || 'v24.0';
    const r = await fetch(`https://graph.facebook.com/${v}/${cfg.pixelId}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    const txt = (await r.text()).slice(0, 500);
    if (!r.ok) console.error('Meta CAPI', e.name, r.status, txt);
    return { ok: r.ok, status: r.status, body: txt.replace(token, '***') };
  } catch (err) {
    console.error('Meta CAPI', e.name, (err as Error).message);
    return { ok: false, body: (err as Error).message };
  }
}

/** Contenu d’une commande pour Meta : identifiants produit / voyage, quantité, montant en DA. */
export async function orderMetaData(orderId: number) {
  const o = await one(
    `SELECT o.id, o.number, o.total_client_da, o.product_id, o.trip_id, o.type, o.guest_name, o.guest_wilaya, o.meta_ctx, u.phone, u.full_name, u.wilaya, u.id AS uid,
       (SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id = o.id) AS qty
     FROM orders o JOIN users u ON u.id = o.client_id WHERE o.id = $1`,
    [orderId],
  );
  if (!o) return null;
  const contentId = o.product_id ? `P-${o.product_id}` : o.trip_id ? `V-${o.trip_id}` : `T-${o.type}`;
  return {
    eventId: `order-${o.id}`,
    custom: {
      currency: 'DZD',
      value: Math.round(Number(o.total_client_da ?? 0)),
      content_ids: [contentId],
      content_type: 'product',
      contents: [{ id: contentId, quantity: Number(o.qty) || 1 }],
      num_items: Number(o.qty) || 1,
      order_id: o.number,
      purchase_mode: o.type === 'buy_paid' ? 'achat_client' : o.type === 'buy_advance' ? 'achat_cabahub' : 'transport',
    },
    user: hashedUser({ phone: o.phone, name: o.guest_name || o.full_name, wilaya: o.guest_wilaya || o.wilaya, externalId: o.uid }),
    ctx: (o.meta_ctx ?? {}) as Record<string, string>,
  };
}
