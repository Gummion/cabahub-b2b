import Link from 'next/link';
import { PageHeader, Section, Stat } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one, qp, Row } from '@/lib/db';
import { n } from '@/lib/format';
import { ensureExtraSchema } from '@/lib/schema';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Statistiques' };

const PERIODS: [string, string, string][] = [
  ['jour', 'Aujourd’hui', "date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers'"],
  ['7', '7 jours', "now() - interval '7 days'"],
  ['30', '30 jours', "now() - interval '30 days'"],
  ['90', '90 jours', "now() - interval '90 days'"],
];
const CONVERSIONS = ['Lead', 'Purchase', 'CompleteRegistration'];
const EVENT_LABELS: Record<string, string> = {
  ViewContent: 'Fiche produit / voyage vue',
  InitiateCheckout: 'Commande commencée',
  Purchase: 'Commande envoyée',
  Lead: 'Demande de prix envoyée',
  CompleteRegistration: 'Compte créé',
  Search: 'Recherche',
  Contact: 'Clic WhatsApp / téléphone',
};

/** Canal d’arrivée lisible : campagne, réseau social, moteur de recherche, site référent ou accès direct. */
const CHANNEL = `CASE
  WHEN utm_source IS NOT NULL THEN initcap(utm_source) || COALESCE(' / ' || utm_medium, '')
  WHEN ref_host ~ '(facebook|fb\\.)' OR browser = 'Facebook' THEN 'Facebook'
  WHEN ref_host ~ 'instagram' OR browser = 'Instagram' THEN 'Instagram'
  WHEN ref_host ~ 'google\\.' THEN 'Google'
  WHEN ref_host ~ '(bing|yahoo|duckduckgo|yandex)' THEN 'Autres moteurs'
  WHEN ref_host ~ '(whatsapp|wa\\.me)' THEN 'WhatsApp'
  WHEN ref_host ~ '(tiktok)' THEN 'TikTok'
  WHEN ref_host IS NOT NULL THEN ref_host
  ELSE 'Accès direct'
END`;

const fmtDur = (ms: number) => {
  const s = Math.round(ms / 1000);
  if (!s) return '0 s';
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
};
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10} %` : '0 %');

function Bars({ rows, label, value, max, suffix = '', link }: { rows: Row[]; label: string; value: string; max?: number; suffix?: string; link?: (r: Row) => string | null }) {
  const top = max ?? Math.max(1, ...rows.map((r) => Number(r[value]) || 0));
  if (!rows.length) return <p className="muted text-sm">Pas encore de données sur cette période.</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r, i) => {
        const v = Number(r[value]) || 0;
        const href = link?.(r);
        const text = String(r[label] ?? '—');
        return (
          <li key={i} className="relative overflow-hidden rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <span className="absolute inset-y-0 left-0 bg-brand-100" style={{ width: `${(v / top) * 100}%` }} aria-hidden />
            <span className="relative flex items-center justify-between gap-3">
              {href ? <Link href={href} className="truncate hover:underline">{text}</Link> : <span className="truncate">{text}</span>}
              <b className="shrink-0 tabular-nums">{n(v)}{suffix}</b>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default async function Stats({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  await ensureExtraSchema();
  const sp = await searchParams;
  const period = PERIODS.find((p) => p[0] === sp.p) ?? PERIODS[2];
  const since = period[2];
  const W = `ts >= ${since}`;

  const [kpi, live, daily, funnel, pages, channels, campaigns, devices, browsers, cities, events, searches, products, sessions] = await Promise.all([
    one(`WITH s AS (
           SELECT sid, MIN(ts) AS start, COUNT(*) FILTER (WHERE kind = 'pageview') AS pv, COALESCE(SUM(duration_ms) FILTER (WHERE kind = 'leave'), 0) AS dur,
                  BOOL_OR(kind = 'event' AND name = ANY($1)) AS conv
           FROM analytics_events WHERE ${W} GROUP BY sid)
         SELECT (SELECT COUNT(DISTINCT vid) FROM analytics_events WHERE ${W})::int AS visitors,
                COUNT(*)::int AS sessions, COALESCE(SUM(pv), 0)::int AS pageviews,
                COALESCE(AVG(dur), 0)::float AS avg_dur,
                COUNT(*) FILTER (WHERE pv <= 1)::int AS bounces,
                COUNT(*) FILTER (WHERE conv)::int AS conv_sessions
         FROM s`, [CONVERSIONS]),
    one(`SELECT COUNT(DISTINCT vid)::int AS c FROM analytics_events WHERE ts > now() - interval '5 minutes'`),
    qp(`SELECT to_char(date_trunc('day', ts AT TIME ZONE 'Africa/Algiers'), 'DD/MM') AS d, date_trunc('day', ts AT TIME ZONE 'Africa/Algiers') AS k,
               COUNT(DISTINCT vid)::int AS visitors, COUNT(*) FILTER (WHERE kind = 'pageview')::int AS pv
        FROM analytics_events WHERE ${W} GROUP BY 1, 2 ORDER BY 2`),
    one(`SELECT COUNT(DISTINCT sid)::int AS sessions,
                COUNT(DISTINCT sid) FILTER (WHERE kind = 'event' AND name IN ('ViewContent', 'InitiateCheckout', 'Purchase', 'Lead'))::int AS viewed,
                COUNT(DISTINCT sid) FILTER (WHERE kind = 'event' AND name IN ('InitiateCheckout', 'Purchase', 'Lead'))::int AS started,
                COUNT(DISTINCT sid) FILTER (WHERE kind = 'event' AND name IN ('Purchase', 'Lead'))::int AS converted
         FROM analytics_events WHERE ${W}`),
    qp(`SELECT p.path, p.views, p.visitors, COALESCE(l.avg_ms, 0) AS avg_ms FROM
          (SELECT split_part(path, '?', 1) AS path, COUNT(*)::int AS views, COUNT(DISTINCT vid)::int AS visitors
           FROM analytics_events WHERE ${W} AND kind = 'pageview' GROUP BY 1) p
        LEFT JOIN (SELECT split_part(path, '?', 1) AS path, AVG(duration_ms)::float AS avg_ms FROM analytics_events WHERE ${W} AND kind = 'leave' AND duration_ms BETWEEN 1000 AND 1800000 GROUP BY 1) l
        ON l.path = p.path ORDER BY p.views DESC LIMIT 15`),
    qp(`WITH first AS (SELECT DISTINCT ON (sid) sid, ${CHANNEL} AS channel FROM analytics_events WHERE ${W} AND kind = 'pageview' ORDER BY sid, ts),
         conv AS (SELECT DISTINCT sid FROM analytics_events WHERE ${W} AND kind = 'event' AND name = ANY($1))
        SELECT channel, COUNT(*)::int AS sessions, COUNT(conv.sid)::int AS conversions FROM first LEFT JOIN conv USING (sid) GROUP BY 1 ORDER BY 2 DESC LIMIT 12`, [CONVERSIONS]),
    qp(`WITH first AS (SELECT DISTINCT ON (sid) sid, utm_campaign, utm_content, utm_source FROM analytics_events WHERE ${W} AND utm_campaign IS NOT NULL ORDER BY sid, ts)
        SELECT f.utm_campaign AS campaign, COALESCE(f.utm_content, '—') AS ad, COALESCE(f.utm_source, '—') AS source, COUNT(DISTINCT f.sid)::int AS sessions,
               COUNT(DISTINCT e.sid) FILTER (WHERE e.name = 'Lead')::int AS leads,
               COUNT(DISTINCT e.sid) FILTER (WHERE e.name = 'Purchase')::int AS purchases
        FROM first f LEFT JOIN analytics_events e ON e.sid = f.sid AND e.kind = 'event'
        GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 20`),
    qp(`SELECT device, COUNT(DISTINCT sid)::int AS c FROM analytics_events WHERE ${W} GROUP BY 1 ORDER BY 2 DESC`),
    qp(`SELECT browser || ' · ' || os AS b, COUNT(DISTINCT sid)::int AS c FROM analytics_events WHERE ${W} GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
    qp(`SELECT COALESCE(city, 'Ville inconnue') || COALESCE(' (' || country || ')', '') AS place, COUNT(DISTINCT vid)::int AS c
        FROM analytics_events WHERE ${W} GROUP BY 1 ORDER BY 2 DESC LIMIT 12`),
    qp(`SELECT name, COUNT(*)::int AS c FROM analytics_events WHERE ${W} AND kind = 'event' GROUP BY 1 ORDER BY 2 DESC`),
    qp(`SELECT lower(props->>'search_string') AS q, COUNT(*)::int AS c FROM analytics_events
        WHERE ${W} AND kind = 'event' AND name = 'Search' AND props->>'search_string' IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
    qp(`SELECT v.cid, v.c, COALESCE(p.title, t.label, v.cid) AS label, p.slug, t.id AS trip_id FROM
          (SELECT props->'content_ids'->>0 AS cid, COUNT(DISTINCT sid)::int AS c FROM analytics_events
           WHERE ${W} AND kind = 'event' AND name = 'ViewContent' GROUP BY 1) v
        LEFT JOIN products p ON v.cid = 'P-' || p.id
        LEFT JOIN (SELECT t.id, r.origin_city || ' → ' || r.dest_city || ' (voyage ' || t.id || ')' AS label FROM trips t JOIN routes r ON r.id = t.route_id) t ON v.cid = 'V-' || t.id
        WHERE v.cid IS NOT NULL ORDER BY v.c DESC LIMIT 10`),
    qp(`SELECT sid, MIN(ts) AS start, MAX(ts) AS last, COUNT(*) FILTER (WHERE kind = 'pageview')::int AS pv,
               COALESCE(SUM(duration_ms) FILTER (WHERE kind = 'leave'), 0)::float AS dur,
               (array_agg(${CHANNEL} ORDER BY ts))[1] AS channel, (array_agg(device ORDER BY ts))[1] AS device,
               (array_agg(COALESCE(city, country) ORDER BY ts))[1] AS place, (array_agg(split_part(path, '?', 1) ORDER BY ts))[1] AS landing,
               array_remove(array_agg(DISTINCT CASE WHEN name = ANY($1) OR name = 'InitiateCheckout' THEN name END), NULL) AS goals,
               MAX(user_id) AS user_id
        FROM analytics_events WHERE ${W} GROUP BY sid ORDER BY MAX(ts) DESC LIMIT 40`, [CONVERSIONS]),
  ]);

  const k = kpi ?? {};
  const sessionsN = Number(k.sessions) || 0;
  const maxDay = Math.max(1, ...daily.map((d) => Number(d.visitors)));
  const f = funnel ?? {};
  const funnelRows = [
    { label: 'Visites', value: Number(f.sessions) || 0 },
    { label: 'Ont regardé une offre (produit, voyage) ou demandé un prix', value: Number(f.viewed) || 0 },
    { label: 'Ont commencé une commande ou une demande', value: Number(f.started) || 0 },
    { label: 'Ont envoyé une commande ou une demande', value: Number(f.converted) || 0 },
  ];

  return (
    <>
      <PageHeader
        title="Statistiques"
        subtitle="Fréquentation et parcours des visiteurs, mesurés par CabaHub lui-même (sans dépendre de Facebook ni des bloqueurs). L’équipe admin n’est pas comptée."
        action={
          <div className="flex flex-wrap gap-1.5">
            {PERIODS.map(([key, label]) => (
              <Link key={key} href={`/admin/statistiques?p=${key}`} className={period[0] === key ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>{label}</Link>
            ))}
          </div>
        }
      />

      <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
        {n(Number(live?.c) || 0)} visiteur{Number(live?.c) > 1 ? 's' : ''} en ce moment
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Visiteurs uniques" value={n(Number(k.visitors) || 0)} />
        <Stat label="Visites" value={n(sessionsN)} />
        <Stat label="Pages vues" value={n(Number(k.pageviews) || 0)} hint={sessionsN ? `${(Number(k.pageviews) / sessionsN).toFixed(1)} par visite` : undefined} />
        <Stat label="Durée moyenne" value={fmtDur(Number(k.avg_dur) || 0)} />
        <Stat label="Rebond" value={pct(Number(k.bounces) || 0, sessionsN)} hint="Visites d’une seule page" />
        <Stat label="Conversion" value={pct(Number(k.conv_sessions) || 0, sessionsN)} hint={`${n(Number(k.conv_sessions) || 0)} visites avec demande, commande ou inscription`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Section title="Visiteurs par jour">
          {daily.length === 0 ? (
            <p className="muted text-sm">Pas encore de données sur cette période.</p>
          ) : (
            <div className="flex h-48 items-end gap-1 overflow-x-auto" role="img" aria-label="Visiteurs uniques par jour">
              {daily.map((d) => (
                <div key={String(d.d)} className="flex min-w-[22px] max-w-[56px] flex-1 flex-col items-center gap-1" title={`${d.d} : ${d.visitors} visiteurs, ${d.pv} pages vues`}>
                  <span className="text-[10px] tabular-nums text-ink-soft">{d.visitors}</span>
                  <div className="w-full rounded-t bg-brand-500" style={{ height: `${(Number(d.visitors) / maxDay) * 150}px`, minHeight: 2 }} />
                  <span className="text-[10px] text-ink-soft">{d.d}</span>
                </div>
              ))}
            </div>
          )}
        </Section>
        <Section title="Entonnoir de conversion">
          <ol className="space-y-2">
            {funnelRows.map((r, i) => (
              <li key={r.label}>
                <div className="flex justify-between text-sm">
                  <span>{i + 1}. {r.label}</span>
                  <b className="tabular-nums">{n(r.value)}</b>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-brand-600" style={{ width: `${funnelRows[0].value ? (r.value / funnelRows[0].value) * 100 : 0}%` }} />
                </div>
                {i > 0 && <div className="text-xs text-ink-soft">{pct(r.value, funnelRows[i - 1].value)} de l’étape précédente</div>}
              </li>
            ))}
          </ol>
        </Section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="D’où viennent les visiteurs">
          <ul className="space-y-1.5">
            {channels.length === 0 && <li className="muted text-sm">Pas encore de données sur cette période.</li>}
            {channels.map((c) => (
              <li key={String(c.channel)} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <span className="truncate">{c.channel}</span>
                <span className="shrink-0 tabular-nums"><b>{n(c.sessions)}</b> visites · {n(c.conversions)} conv.</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Pages les plus vues">
          {pages.length === 0 ? (
            <p className="muted text-sm">Pas encore de données sur cette période.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-ink-soft">
                  <tr><th className="pb-2">Page</th><th className="pb-2 text-right">Vues</th><th className="pb-2 text-right">Visiteurs</th><th className="pb-2 text-right">Temps moyen</th></tr>
                </thead>
                <tbody>
                  {pages.map((p) => (
                    <tr key={String(p.path)} className="border-t border-slate-100">
                      <td className="max-w-[16rem] truncate py-1.5"><a href={String(p.path)} target="_blank" className="hover:underline">{p.path}</a></td>
                      <td className="py-1.5 text-right tabular-nums">{n(p.views)}</td>
                      <td className="py-1.5 text-right tabular-nums">{n(p.visitors)}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmtDur(Number(p.avg_ms))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <div className="mt-6">
        <Section title="Campagnes publicitaires (liens avec UTM)">
          {campaigns.length === 0 ? (
            <p className="muted text-sm">
              Aucune visite venue d’un lien de campagne sur cette période. Ajoutez des UTM à vos liens d’annonces, par exemple
              <code className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">?utm_source=facebook&amp;utm_medium=paid&amp;utm_campaign=whiteg-b2b&amp;utm_content=astaxanthine</code>.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-ink-soft">
                  <tr><th className="pb-2">Campagne</th><th className="pb-2">Annonce</th><th className="pb-2">Source</th><th className="pb-2 text-right">Visites</th><th className="pb-2 text-right">Demandes</th><th className="pb-2 text-right">Commandes</th><th className="pb-2 text-right">Taux</th></tr>
                </thead>
                <tbody>
                  {campaigns.map((c, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="py-1.5">{c.campaign}</td>
                      <td className="py-1.5">{c.ad}</td>
                      <td className="py-1.5">{c.source}</td>
                      <td className="py-1.5 text-right tabular-nums">{n(c.sessions)}</td>
                      <td className="py-1.5 text-right tabular-nums">{n(c.leads)}</td>
                      <td className="py-1.5 text-right tabular-nums">{n(c.purchases)}</td>
                      <td className="py-1.5 text-right tabular-nums">{pct(Number(c.leads) + Number(c.purchases), Number(c.sessions))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Section title="Actions des visiteurs">
          <Bars rows={events.map((e) => ({ ...e, label: EVENT_LABELS[String(e.name)] ?? e.name }))} label="label" value="c" />
        </Section>
        <Section title="Produits et voyages les plus consultés">
          <Bars rows={products} label="label" value="c" link={(r) => (r.slug ? `/produits/${r.slug}` : r.trip_id ? `/voyages/${r.trip_id}` : null)} />
        </Section>
        <Section title="Ce que les visiteurs cherchent">
          <Bars rows={searches} label="q" value="c" />
        </Section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Section title="Appareils"><Bars rows={devices} label="device" value="c" /></Section>
        <Section title="Navigateurs"><Bars rows={browsers} label="b" value="c" /></Section>
        <Section title="Villes"><Bars rows={cities} label="place" value="c" /></Section>
      </div>

      <div className="mt-6">
        <Section title="Dernières visites">
          {sessions.length === 0 ? (
            <p className="muted text-sm">Pas encore de visite sur cette période.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-left text-xs text-ink-soft">
                  <tr><th className="pb-2">Début</th><th className="pb-2">Arrivée sur</th><th className="pb-2">Source</th><th className="pb-2">Appareil</th><th className="pb-2">Ville</th><th className="pb-2 text-right">Pages</th><th className="pb-2 text-right">Durée</th><th className="pb-2 pl-4">Résultat</th><th /></tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={String(s.sid)} className="border-t border-slate-100">
                      <td className="py-1.5 whitespace-nowrap">{new Date(String(s.start)).toLocaleString('fr-FR', { timeZone: 'Africa/Algiers', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                      <td className="max-w-[12rem] truncate py-1.5">{s.landing}</td>
                      <td className="py-1.5">{s.channel}</td>
                      <td className="py-1.5">{s.device}</td>
                      <td className="py-1.5">{s.place ?? '—'}</td>
                      <td className="py-1.5 text-right tabular-nums">{n(s.pv)}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmtDur(Number(s.dur))}</td>
                      <td className="py-1.5 pl-4">
                        {(s.goals as string[] | null)?.map((g) => (
                          <span key={g} className="mr-1 rounded bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-800">{EVENT_LABELS[g] ?? g}</span>
                        ))}
                        {s.user_id && <Link href={`/admin/utilisateurs/${s.user_id}`} className="rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">CB-{String(s.user_id).padStart(3, '0')}</Link>}
                      </td>
                      <td className="py-1.5 text-right"><Link href={`/admin/statistiques/visite/${encodeURIComponent(String(s.sid))}`} className="link">Parcours</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
      <p className="mt-4 text-xs text-ink-soft">
        Les visiteurs sont identifiés par un numéro aléatoire stocké dans leur navigateur : ni nom, ni téléphone, ni adresse IP ne sont enregistrés pour les statistiques. Le nom
        n’apparaît que si la personne est connectée à son compte. Données conservées 13 mois.
      </p>
    </>
  );
}
