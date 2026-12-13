import Link from 'next/link';
import { updateTrip } from '@/app/actions/importer';
import { Empty, Flash, PageHeader, StatusBadge } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { d, kg, TRIP_STATUS } from '@/lib/format';
import { tripsWhere } from '@/lib/queries';

export const metadata = { title: 'Voyages' };

export default async function AdminTrips({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const trips = await tripsWhere('TRUE', [], `CASE WHEN t.status = 'pending' THEN 0 ELSE 1 END, t.depart_date DESC`);
  return (
    <>
      <PageHeader title="Voyages" action={<Link href="/admin/voyages/nouveau" className="btn-primary">Créer pour un importateur</Link>} />
      <Flash sp={sp} />
      {trips.length === 0 ? <Empty title="Aucun voyage" /> : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Trajet</th><th>Importateur</th><th>Dates</th><th>Kilos</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.origin_city} → {t.dest_city}</td>
                  <td><Link className="link" href={`/admin/utilisateurs/${t.importer_id}`}>{t.importer_company}</Link>{!t.importer_verified && <div className="text-xs text-amber-700">non vérifié</div>}</td>
                  <td>{d(t.depart_date)} → {d(t.arrive_date)}</td>
                  <td>{kg(t.reserved_kg)} / {kg(t.capacity_kg)}</td>
                  <td><StatusBadge map={TRIP_STATUS} value={t.status} /></td>
                  <td className="flex gap-2">
                    {t.status === 'pending' && (
                      <form action={updateTrip}>
                        <input type="hidden" name="trip_id" value={t.id} />
                        <input type="hidden" name="what" value="status" />
                        <input type="hidden" name="status" value="published" />
                        <button className="btn-primary btn-sm">Valider</button>
                      </form>
                    )}
                    <Link href={`/voyages-gestion/${t.id}`} className="btn-secondary btn-sm">Gérer</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
