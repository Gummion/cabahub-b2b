import { sendMetaEvent } from '@/lib/meta';

/** Copie serveur (API Conversions) des événements du navigateur : ViewContent, InitiateCheckout, Lead. Purchase est envoyé à la création de la commande. */
const ALLOWED = new Set(['ViewContent', 'InitiateCheckout', 'Lead', 'Search', 'Contact']);

export async function POST(req: Request) {
  try {
    const b = await req.json();
    const name = String(b?.name ?? '');
    const eventId = String(b?.eventId ?? '').slice(0, 80);
    if (!ALLOWED.has(name) || !eventId) return new Response(null, { status: 204 });
    const p = (b?.params ?? {}) as Record<string, unknown>;
    const custom: Record<string, unknown> = {};
    for (const k of ['content_ids', 'content_type', 'content_name', 'content_category', 'value', 'currency', 'num_items', 'search_string', 'contents']) {
      if (p[k] != null) custom[k] = p[k];
    }
    const url = typeof b?.url === 'string' && b.url.startsWith('https://www.cabahub2b.com') ? b.url : undefined;
    await sendMetaEvent({ name, eventId, url, custom });
  } catch {
    /* corps invalide */
  }
  return new Response(null, { status: 204 });
}
