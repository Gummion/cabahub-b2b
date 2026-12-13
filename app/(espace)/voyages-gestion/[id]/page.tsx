import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { updateTrip } from '@/app/actions/importer';
import { toggleItem } from '@/app/actions/orders';
import { OrdersTable } from '@/components/OrdersTable';
import { Empty, Flash, PageHeader, Section, StatusBadge } from '@/components/ui';
import { isAdmin, requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d, da, kg, n, TRIP_STATUS } from '@/lib/format';
import { ordersWhere, tripsWhere } from '@/lib/queries';

export const metadata = { title: 'Gérer le voyage' };

export default async function ManageTrip({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const u = await requireUser(['importer']);
  const [t] = await tripsWhere('t.id = $1', [(Number(id) || 0)]);
  if (!t) notFound();
  if (!isAdmin(u) && t.importer_id !== u.id) redirect('/espace');
  const orders = await ordersWhere(`o.trip_id = $1 AND o.status <> 'cancelled'`, [t.id]);
  const items = await qp(
    `SELECT i.*, o.number, o.id AS oid FROM order_items i JOIN orders o ON o.id = i.order_id
     WHERE o.trip_id = $1 AND o.type <> 'transport' AND o.status NOT IN ('cancelled','open') ORDER BY i.purchased, o.id, i.id`,
    [t.id],
  );
  const path = `/voyages-gestion/${t.id}`;
  const sum = (k: string) => orders.filter((o) => o.status !== 'open').reduce((s, o) => s + Number(o[k]), 0);
  return (
    <>
      <PageHeader
        title={`${t.origin_city} → ${t.dest_city}`}
        subtitle={<>Départ {d(t.depart_date)} · arrivée {d(t.arrive_date)} · commandes jusqu’au {d(t.order_deadline)}{isAdmin(u) && <> · {t.importer_company}</>}</>}
        action={
          <>
            <StatusBadge map={TRIP_STATUS} value={t.status} />
            <a href={`/api/pdf/voyage/${t.id}?doc=liste`} target="_blank" className="btn-secondary btn-sm">Liste de courses PDF</a>
            <a href={`/api/pdf/voyage/${t.id}?doc=manifeste`} target="_blank" className="btn-secondary btn-sm">Manifeste PDF</a>
            <a href={`/api/pdf/voyage/${t.id}?doc=gains`} target="_blank" className="btn-secondary btn-sm">Relevé de gains</a>
            <a href={`/api/pdf/voyage/${t.id}?doc=declaration`} target="_blank" className="btn-secondary btn-sm">Marchandises à déclarer</a>
            <a href={`/api/pdf/voyage/${t.id}?doc=etiquettes`} target="_blank" className="btn-secondary btn-sm">Étiquettes des colis</a>
            <a href={`/api/pdf/voyage/${t.id}?doc=remises`} target="_blank" className="btn-secondary btn-sm">Feuille de remise</a>
          </>
        }
      />
      <Flash sp={sp} />
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <div className="card p-4"><div className="muted">Kilos réservés</div><div className="text-xl font-bold">{kg(t.reserved_kg)} / {kg(t.capacity_kg)}</div></div>
        <div className="card p-4"><div className="muted">À encaisser</div><div className="text-xl font-bold">{da(sum('total_client_da'))}</div></div>
        <div className="card p-4"><div className="muted">Vos gains nets</div><div className="text-xl font-bold text-emerald-700">{da(sum('importer_earn_da'))}</div></div>
        <div className="card p-4"><div className="muted">Part CabaHub</div><div className="text-xl font-bold">{da(sum('cabahub_da'))}</div></div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Section title="Liste de courses" action={<span className="muted">{items.filter((i) => i.purchased).length} / {items.length} faits</span>}>
            {items.length === 0 ? <p className="muted">Aucun article à acheter ou récupérer sur ce voyage.</p> : (
              <ul className="divide-y divide-slate-100">
                {items.map((i) => (
                  <li key={i.id} className="flex items-start gap-3 py-3">
                    <form action={toggleItem}>
                      <input type="hidden" name="order_id" value={i.oid} />
                      <input type="hidden" name="item_id" value={i.id} />
                      <input type="hidden" name="back" value={path} />
                      <button className={`mt-0.5 h-6 w-6 rounded-md border ${i.purchased ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}`}>{i.purchased ? '✓' : ''}</button>
                    </form>
                    <div className={i.purchased ? 'text-ink-soft line-through' : ''}>
                      <div className="font-medium">{n(i.qty)} × {i.label}</div>
                      <div className="text-xs text-ink-soft">
                        <Link href={`/commandes/${i.oid}`} className="link">{i.number}</Link>
                        {Number(i.unit_price) > 0 && ` · max ${n(i.unit_price, 2)}`}{i.details && ` · ${i.details}`}{i.replacement_ok && ' · remplacement OK'}
                        {i.url && <> · <a href={i.url} target="_blank" rel="noopener noreferrer" className="link">lien</a></>}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <div>
            <h2 className="h2 mb-3">Commandes du voyage</h2>
            {orders.length === 0 ? <Empty title="Pas encore de commande sur ce voyage" /> : <OrdersTable rows={orders} money={isAdmin(u) ? 'admin' : 'importer'} show={isAdmin(u) ? 'admin' : 'importer'} />}
          </div>
        </div>
        <div className="space-y-6">
          <Section title="Modifier">
            <form action={updateTrip} className="space-y-3">
              <input type="hidden" name="trip_id" value={t.id} />
              <input type="hidden" name="what" value="capacity" />
              <label className="block"><span className="label">Capacité (kg)</span><input name="capacity_kg" defaultValue={t.capacity_kg} className="input" /></label>
              <label className="block"><span className="label">Budget d’achat max</span><input name="buy_budget" defaultValue={t.buy_budget_eur} className="input" /></label>
              <label className="block"><span className="label">Point de remise</span><input name="handover_place" defaultValue={t.handover_place ?? ''} className="input" /></label>
              <label className="block"><span className="label">Numéro de vol</span><input name="flight_number" defaultValue={t.flight_number ?? ''} className="input" /></label>
              <button className="btn-secondary btn-sm w-full">Enregistrer</button>
            </form>
          </Section>
          <Section title="Statut du voyage">
            <form action={updateTrip} className="space-y-3">
              <input type="hidden" name="trip_id" value={t.id} />
              <input type="hidden" name="what" value="status" />
              <select name="status" defaultValue={t.status} className="input">
                {Object.entries(TRIP_STATUS).filter(([k]) => isAdmin(u) || k !== 'pending').map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <button className="btn-secondary btn-sm w-full">Changer le statut</button>
            </form>
          </Section>
        </div>
      </div>
    </>
  );
}
