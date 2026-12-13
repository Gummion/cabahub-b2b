import Link from 'next/link';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { TripCard } from '@/components/TripCard';
import { getUser } from '@/lib/auth';
import { activeRoutes, publicTrips } from '@/lib/queries';
import { n } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Voyages' };

export default async function Voyages({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const routeId = sp.trajet ? Number(sp.trajet) : undefined;
  const [user, routes, trips] = await Promise.all([getUser(), activeRoutes(), publicTrips(routeId)]);
  const rateByRoute = Object.fromEntries(routes.map((r) => [r.id, r.client_rate_da]));
  const current = routes.find((r) => r.id === routeId);
  return (
    <>
      <PublicHeader loggedIn={!!user} />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="h1">Voyages à venir</h1>
        <p className="muted mt-1">Réservez des kilos sur un voyage, ou publiez une commande ouverte si aucun voyage ne vous convient.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/voyages" className={!routeId ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>Tous les trajets</Link>
          {routes.map((r) => (
            <Link key={r.id} href={`/voyages?trajet=${r.id}`} className={routeId === r.id ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
              {r.origin_city} → {r.dest_city} · {n(r.client_rate_da)} DA/kg
            </Link>
          ))}
        </div>
        {trips.length === 0 ? (
          <div className="card mt-8 p-10 text-center">
            <div className="font-semibold">Aucun voyage publié {current ? `sur ${current.origin_city} → ${current.dest_city}` : ''} pour le moment</div>
            <p className="muted mt-2">Publiez une commande ouverte : les importateurs qui font ce trajet la verront et pourront l’accepter au prix de la grille.</p>
            <Link href={`/client/commandes/nouvelle${routeId ? `?trajet=${routeId}` : ''}`} className="btn-primary mt-5">Publier une commande ouverte</Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((t) => (
              <TripCard key={t.id} t={t} clientRate={rateByRoute[t.route_id]} href={`/client/commandes/nouvelle?voyage=${t.id}`} />
            ))}
          </div>
        )}
      </main>
      <PublicFooter />
    </>
  );
}
