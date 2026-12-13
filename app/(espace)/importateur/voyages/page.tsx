import Link from 'next/link';
import { Empty, PageHeader, StatusBadge } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { d, kg, TRIP_STATUS } from '@/lib/format';
import { tripsWhere } from '@/lib/queries';

export const metadata = { title: 'Mes voyages' };

export default async function MyTrips() {
  const u = await requireUser(['importer']);
  const trips = await tripsWhere('t.importer_id = $1', [u.id]);
  return (
    <>
      <PageHeader title="Mes voyages" action={<Link href="/importateur/voyages/nouveau" className="btn-primary">Publier un voyage</Link>} />
      {trips.length === 0 ? (
        <Empty title="Aucun voyage">Publiez votre prochain voyage pour recevoir des commandes.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Trajet</th><th>Dates</th><th>Kilos</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.origin_city} → {t.dest_city}</td>
                  <td>{d(t.depart_date)} → {d(t.arrive_date)}<div className="text-xs text-ink-soft">commandes jusqu’au {d(t.order_deadline)}</div></td>
                  <td>{kg(t.reserved_kg)} / {kg(t.capacity_kg)}</td>
                  <td><StatusBadge map={TRIP_STATUS} value={t.status} /></td>
                  <td><Link href={`/voyages-gestion/${t.id}`} className="btn-secondary btn-sm">Gérer</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
