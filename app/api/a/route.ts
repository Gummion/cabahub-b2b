import { cookies } from 'next/headers';
import { getRealUser, isAdmin, VIEW_AS_COOKIE } from '@/lib/auth';
import { qp } from '@/lib/db';
import { ensureExtraSchema } from '@/lib/schema';

/** Réception des statistiques internes (pages vues, temps passé, événements). Jamais d’IP stockée. */
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|meta-externalagent|preview|headless|lighthouse|pingdom|uptime|curl|wget|python|axios|node-fetch/i;
const KINDS = new Set(['pageview', 'leave', 'event']);
const cut = (v: unknown, n: number) => (typeof v === 'string' && v ? v.slice(0, n) : null);

function parseUa(ua: string) {
  const device = /iPad|Tablet/i.test(ua) ? 'Tablette' : /Mobi|Android|iPhone/i.test(ua) ? 'Mobile' : 'Ordinateur';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iOS/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Autre';
  const browser = /FBAN|FBAV|FB_IAB/i.test(ua) ? 'Facebook' : /Instagram/i.test(ua) ? 'Instagram' : /Edg\//i.test(ua) ? 'Edge' : /OPR\/|Opera/i.test(ua) ? 'Opera' : /SamsungBrowser/i.test(ua) ? 'Samsung' : /Chrome\//i.test(ua) ? 'Chrome' : /Firefox\//i.test(ua) ? 'Firefox' : /Safari\//i.test(ua) ? 'Safari' : 'Autre';
  return { device, os, browser };
}

export async function POST(req: Request) {
  try {
    const ua = req.headers.get('user-agent') ?? '';
    if (!ua || BOT.test(ua)) return new Response(null, { status: 204 });
    const raw = await req.text();
    if (raw.length > 8000) return new Response(null, { status: 204 });
    const b = JSON.parse(raw);
    const kind = String(b?.kind ?? '');
    const vid = cut(b?.vid, 64);
    const sid = cut(b?.sid, 64);
    if (!KINDS.has(kind) || !vid || !sid) return new Response(null, { status: 204 });
    // L’équipe CabaHub et le mode « Voir en tant que » ne faussent pas les statistiques
    if ((await cookies()).get(VIEW_AS_COOKIE)) return new Response(null, { status: 204 });
    const u = await getRealUser();
    if (u && isAdmin(u)) return new Response(null, { status: 204 });

    let refHost: string | null = null;
    const ref = cut(b?.ref, 300);
    if (ref) {
      try {
        const h = new URL(ref).hostname.replace(/^www\./, '');
        refHost = /cabahub2b\.com$|localhost|127\.0\.0\.1/.test(h) ? null : h;
      } catch {
        refHost = null;
      }
    }
    const { device, os, browser } = parseUa(ua);
    const country = req.headers.get('x-vercel-ip-country');
    let city = req.headers.get('x-vercel-ip-city');
    try {
      city = city ? decodeURIComponent(city) : null;
    } catch {
      /* garde la valeur brute */
    }
    const props = b?.props && typeof b.props === 'object' ? JSON.stringify(b.props).slice(0, 2000) : null;
    await ensureExtraSchema();
    await qp(
      `INSERT INTO analytics_events (vid, sid, kind, name, path, title, ref, ref_host, utm_source, utm_medium, utm_campaign, utm_content, utm_term,
         device, browser, os, country, city, user_id, duration_ms, props)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb)`,
      [
        vid, sid, kind, cut(b?.name, 60), cut(b?.path, 300), cut(b?.title, 150), ref, refHost,
        cut(b?.utm_source, 120), cut(b?.utm_medium, 120), cut(b?.utm_campaign, 120), cut(b?.utm_content, 120), cut(b?.utm_term, 120),
        device, browser, os, country, city, u?.id ?? null,
        kind === 'leave' ? Math.min(Math.max(Number(b?.duration_ms) || 0, 0), 3600000) : null, props,
      ],
    );
    // Conservation limitée : 13 mois
    if (Math.random() < 0.002) await qp(`DELETE FROM analytics_events WHERE ts < now() - interval '13 months'`);
  } catch {
    /* corps invalide */
  }
  return new Response(null, { status: 204 });
}
