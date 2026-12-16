import { qp } from '@/lib/db';
import { sendMetaEvent } from '@/lib/meta';

/**
 * Contrôle de l’API Conversions : envoie un événement de test et renvoie la réponse de Meta
 * (sans jamais afficher le jeton). Protégé par la clé meta_diag_key de app_config.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const rows = await qp(`SELECT value FROM app_config WHERE key = 'meta_diag_key'`);
  const key = String(rows[0]?.value ?? '');
  if (!key || u.searchParams.get('key') !== key) return new Response('Non autorisé', { status: 403 });
  const name = (u.searchParams.get('ev') || 'PageView').replace(/[^A-Za-z]/g, '').slice(0, 40);
  const res = await sendMetaEvent(
    { name, eventId: `diag-${name}-${Date.now()}`, url: 'https://www.cabahub2b.com/', custom: { content_name: 'TEST CabaHub diagnostic', currency: 'DZD', value: 0 }, fromRequest: false, user: { client_user_agent: req.headers.get('user-agent') ?? 'diagnostic', external_id: ['diagnostic'] } as never },
    { testCode: u.searchParams.get('test') || undefined },
  );
  return Response.json({ event: name, meta: res });
}
