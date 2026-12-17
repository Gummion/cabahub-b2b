import Link from 'next/link';
import { Package, ShoppingCart } from 'lucide-react';
import { TrackEvent } from '@/components/MetaPixel';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { DeparturesBoard } from '@/components/DeparturesBoard';
import { TripCard } from '@/components/TripCard';
import { getUser } from '@/lib/auth';
import { activeRoutes, publicTrips } from '@/lib/queries';
import { n } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Prochains départs : transport de colis Chine, Turquie, Dubaï vers l’Algérie au kilo',
  description: 'Les prochains voyages des micro-importateurs vérifiés : déposez vos colis à Guangzhou, Istanbul ou Dubaï, payez au kilo à la remise en Algérie. Prix fixe par trajet.',
  alternates: { canonical: '/voyages' },
};

export default async function Voyages({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const routeId = sp.trajet ? Number(sp.trajet) : undefined;
  const [user, routes, all] = await Promise.all([getUser(), activeRoutes(), publicTrips(routeId)]);
  const q = (sp.q ?? '').trim().toLowerCase();
  const service = sp.service;
  const trips = all.filter(
    (t) =>
      (!q || `${t.origin_city} ${t.dest_city} ${t.origin_country ?? ''}`.toLowerCase().includes(q)) &&
      (service !== 'transport' || t.accepts_transport) &&
      (service !== 'achat' || t.accepts_buy),
  );
  const rateByRoute = Object.fromEntries(routes.map((r) => [r.id, r.client_rate_da]));
  const current = routes.find((r) => r.id === routeId);
  const qs = (extra: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { trajet: sp.trajet, service: sp.service, q: sp.q, ...extra };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    const s = u.toString();
    return `/voyages${s ? `?${s}` : ''}`;
  };
  return (
    <div className="bg-[#f3f5f7]">
      <PublicHeader loggedIn={!!user} />
      {q && <TrackEvent name="Search" onceKey={`search-${q}`} params={{ search_string: q, content_category: 'voyages' }} />}
      <section className="bg-board text-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
          <span className="flap text-xs text-signal">Coin aéroport</span>
          <h1 className="h-display mt-2 text-3xl sm:text-5xl">Prochains départs des micro-importateurs</h1>
          <p className="mt-3 max-w-2xl text-white/70">
            Chaque voyage est publié par un importateur vérifié. Réservez des kilos pour vos colis (<b className="text-white">transport seul</b>), ou faites-lui
            acheter sur place (<b className="text-white">achat + transport</b>).
          </p>
        </div>
      </section>
      <main className="mx-auto max-w-7xl px-3 py-6 sm:px-4">
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200/80 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-soft">Service</span>
            {[
              [undefined, null, 'Tous'],
              ['transport', Package, 'Transport seul'],
              ['achat', ShoppingCart, 'Achat + transport'],
            ].map(([v, Icon, l]) => {
              const ServiceIcon = Icon as typeof Package | null;
              return (
                <Link key={l as string} href={qs({ service: v as string | undefined })} className={(service ?? undefined) === v ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
                  {ServiceIcon && <ServiceIcon className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden />}
                  {l as string}
                </Link>
              );
            })}
          </div>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]">
            <span className="shrink-0 self-center text-xs font-bold uppercase tracking-wider text-ink-soft">Trajet</span>
            <Link href={qs({ trajet: '' })} className={!routeId ? 'btn-primary btn-sm shrink-0' : 'btn-secondary btn-sm shrink-0'}>Tous</Link>
            {routes.map((r) => (
              <Link key={r.id} href={qs({ trajet: String(r.id) })} className={`${routeId === r.id ? 'btn-primary' : 'btn-secondary'} btn-sm shrink-0`}>
                {r.origin_city} → {r.dest_city} · {n(r.client_rate_da)} DA/kg
              </Link>
            ))}
          </div>
          {q && <p className="text-sm text-ink-soft">Recherche « {sp.q} » · <Link href={qs({ q: '' })} className="link">effacer</Link></p>}
        </div>

        <div className="mt-4">
          <DeparturesBoard trips={trips} rateByRoute={rateByRoute} limit={60} />
        </div>

        {trips.length === 0 ? (
          <div className="card mt-6 p-8 text-center">
            <div className="font-semibold">Aucun départ {current ? `sur ${current.origin_city} → ${current.dest_city}` : ''} pour le moment</div>
            <p className="muted mt-2">Publiez une commande ouverte : les importateurs qui font ce trajet la verront et pourront l’accepter au prix de la grille.</p>
            <Link href={`/client/commandes/nouvelle${routeId ? `?trajet=${routeId}` : ''}`} className="btn-primary mt-5">Publier une commande ouverte</Link>
          </div>
        ) : (
          <>
            <h2 className="h-display mt-8 text-2xl">Détail des voyages</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {trips.map((t) => (
                <TripCard key={t.id} t={t} clientRate={rateByRoute[t.route_id]} href={`/voyages/${t.id}`} />
              ))}
            </div>
          </>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
