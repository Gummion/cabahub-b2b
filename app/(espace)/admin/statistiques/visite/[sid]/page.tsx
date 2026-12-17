import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { ensureExtraSchema } from '@/lib/schema';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Parcours d’une visite' };

const LABELS: Record<string, string> = {
  ViewContent: 'A ouvert une fiche',
  InitiateCheckout: 'A commencé une commande',
  Purchase: 'A envoyé une commande',
  Lead: 'A envoyé une demande de prix',
  CompleteRegistration: 'A créé un compte',
  Search: 'A cherché',
  Contact: 'A cliqué pour contacter',
};
const hm = (v: unknown) => new Date(String(v)).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dur = (ms: number) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`);

export default async function Visit({ params }: { params: Promise<{ sid: string }> }) {
  await requireAdmin();
  await ensureExtraSchema();
  const { sid } = await params;
  const rows = await qp(`SELECT * FROM analytics_events WHERE sid = $1 ORDER BY ts, id LIMIT 500`, [decodeURIComponent(sid)]);
  if (!rows.length) notFound();
  const first = rows[0];
  const [visits, user] = await Promise.all([
    one(`SELECT COUNT(DISTINCT sid)::int AS c, MIN(ts) AS since FROM analytics_events WHERE vid = $1`, [first.vid]),
    first.user_id || rows.find((r) => r.user_id) ? one(`SELECT id, company, role FROM users WHERE id = $1`, [first.user_id ?? rows.find((r) => r.user_id)!.user_id]) : null,
  ]);
  const visible = rows.filter((r) => r.kind !== 'leave');
  const leaveBy = new Map<string, number>();
  rows.filter((r) => r.kind === 'leave').forEach((r) => leaveBy.set(String(r.path), (leaveBy.get(String(r.path)) ?? 0) + Number(r.duration_ms || 0)));
  const total = [...leaveBy.values()].reduce((a, b) => a + b, 0);

  const facts: [string, string][] = [
    ['Début', new Date(String(first.ts)).toLocaleString('fr-FR', { timeZone: 'Africa/Algiers' })],
    ['Durée', dur(total)],
    ['Appareil', `${first.device} · ${first.browser} · ${first.os}`],
    ['Lieu', [first.city, first.country].filter(Boolean).join(', ') || 'Inconnu'],
    ['Arrivé depuis', first.utm_source ? `${first.utm_source}${first.utm_campaign ? ` · campagne ${first.utm_campaign}` : ''}${first.utm_content ? ` · annonce ${first.utm_content}` : ''}` : first.ref_host ?? 'Accès direct'],
    ['Visites de ce visiteur', `${visits?.c ?? 1} depuis le ${new Date(String(visits?.since ?? first.ts)).toLocaleDateString('fr-FR')}`],
  ];

  return (
    <>
      <PageHeader title="Parcours d’une visite" subtitle={user ? `Visiteur connecté : ${user.company} (CB-${String(user.id).padStart(3, '0')})` : 'Visiteur anonyme'} action={<Link href="/admin/statistiques" className="btn-secondary btn-sm">← Statistiques</Link>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Section title="Résumé">
          <dl className="space-y-2 text-sm">
            {facts.map(([k, v]) => (
              <div key={k}><dt className="text-xs text-ink-soft">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
          {user && <Link href={`/admin/utilisateurs/${user.id}`} className="btn-secondary btn-sm mt-4">Voir la fiche du compte</Link>}
        </Section>
        <Section title="Étape par étape">
          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5">
            {visible.map((r) => {
              const p = (r.props ?? {}) as Record<string, unknown>;
              const isEvent = r.kind === 'event';
              const detail = r.name === 'Search' ? `« ${p.search_string ?? ''} »` : p.value ? `${Number(p.value).toLocaleString('fr-FR')} DA` : Array.isArray(p.content_ids) ? String(p.content_ids[0]) : '';
              return (
                <li key={String(r.id)} className="relative">
                  <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-2 ring-white ${isEvent ? 'bg-emerald-500' : 'bg-brand-500'}`} aria-hidden />
                  <div className="text-xs text-ink-soft">{hm(r.ts)}</div>
                  {isEvent ? (
                    <div className="text-sm font-semibold text-emerald-800">{LABELS[String(r.name)] ?? r.name} {detail && <span className="font-normal text-ink">· {detail}</span>}</div>
                  ) : (
                    <div className="text-sm">
                      <a href={String(r.path)} target="_blank" className="font-medium hover:underline">{r.title || r.path}</a>
                      <span className="text-ink-soft"> · {r.path}{leaveBy.get(String(r.path)) ? ` · ${dur(leaveBy.get(String(r.path))!)}` : ''}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </Section>
      </div>
    </>
  );
}
