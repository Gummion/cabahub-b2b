import Link from 'next/link';
import { Row } from '@/lib/db';
import { d, da, kg, ORDER_STATUS, ORDER_TYPES } from '@/lib/format';
import { StatusBadge } from './ui';

export function OrdersTable({ rows, show = 'client', money = 'client' }: { rows: Row[]; show?: 'client' | 'importer' | 'admin'; money?: 'client' | 'importer' | 'admin' }) {
  return (
    <div className="card overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Commande</th>
            <th>Trajet</th>
            <th>Type</th>
            {show === 'admin' && <th>Client / importateur</th>}
            <th>Poids</th>
            <th>{money === 'importer' ? 'Vos gains' : 'Total'}</th>
            {money === 'admin' && <th>CabaHub</th>}
            <th>Statut</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.id} className="hover:bg-slate-50">
              <td>
                <Link href={`/commandes/${o.id}`} className="link">{o.number}</Link>
                <div className="text-xs text-ink-soft">{d(o.created_at)}</div>
              </td>
              <td>
                {o.origin_city} → {o.dest_city}
                {o.depart_date && <div className="text-xs text-ink-soft">départ {d(o.depart_date)}</div>}
              </td>
              <td className="text-xs">{ORDER_TYPES[o.type]}</td>
              {show === 'admin' && (
                <td className="text-xs">
                  {o.client_company}
                  <div className="text-ink-soft">{o.importer_company ?? '—'}</div>
                </td>
              )}
              <td>{kg(o.final_weight_kg ?? o.est_weight_kg)}</td>
              <td className="font-medium">{da(money === 'importer' ? o.importer_earn_da : o.total_client_da)}</td>
              {money === 'admin' && <td>{da(o.cabahub_da)}</td>}
              <td>
                <StatusBadge map={ORDER_STATUS} value={o.status} />
                {o.approval_needed && <div className="mt-1 text-xs text-amber-700">Accord requis</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
