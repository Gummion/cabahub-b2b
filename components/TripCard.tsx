import Link from 'next/link';
import { Package, ShoppingCart, Star } from 'lucide-react';
import { Row } from '@/lib/db';
import { d, kg, n } from '@/lib/format';
import { Badge } from './ui';
import { tripState } from '@/lib/tripStatus';

export function TripCard({ t, clientRate, href }: { t: Row; clientRate?: number; href?: string }) {
  const left = Math.max(0, Number(t.capacity_kg) - Number(t.reserved_kg));
  const pct = Math.min(100, (Number(t.reserved_kg) / Number(t.capacity_kg)) * 100);
  return (
    <div className="card flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">
            {t.origin_city} <span className="text-ink-soft">→</span> {t.dest_city}
          </div>
          <div className="muted text-sm">
            Dépôt avant le <b className="text-ink">{d(t.order_deadline)}</b> · arrivée en Algérie le <b className="text-ink">{d(t.arrive_date)}</b>
          </div>
        </div>
        {clientRate != null && (
          <div className="text-right">
            <div className="whitespace-nowrap text-lg font-bold tabular-nums text-brand-600">{n(clientRate)} DA</div>
            <div className="text-xs text-ink-soft">par kg</div>
          </div>
        )}
      </div>
      <div className="mt-4">
        <div className="flex justify-between text-xs text-ink-soft">
          <span>{kg(left)} disponibles</span>
          <span>sur {kg(t.capacity_kg)}</span>
        </div>
        <div className="mt-1 h-2 rounded-full bg-slate-100">
          <div className="h-2 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {(() => {
          const st = tripState(t);
          return <Badge tone={st.bookable ? 'green' : st.key === 'complet' ? 'red' : 'gray'}>{st.label}</Badge>;
        })()}
        {t.accepts_transport && <Badge tone="blue"><Package className="mr-1 inline h-3 w-3" strokeWidth={2} aria-hidden />Transport seul</Badge>}
        {t.accepts_buy && <Badge tone="amber"><ShoppingCart className="mr-1 inline h-3 w-3" strokeWidth={2} aria-hidden />Achat + transport</Badge>}
        {t.importer_verified && <Badge tone="green">Importateur vérifié</Badge>}
        {t.importer_rating && <Badge tone="amber"><Star className="mr-1 inline h-3 w-3 fill-current" strokeWidth={2} aria-hidden />{t.importer_rating}</Badge>}
      </div>
      <div className="mt-3 text-xs text-ink-soft">
        Voyage de l’importateur : départ d’Algérie le {d(t.depart_date)} · Importateur CB-{String(t.importer_id).padStart(3, '0')}
        {Number(t.importer_trips) > 0 && ` · ${t.importer_trips} voyage(s) réalisé(s)`}
      </div>
      {href && (
        <Link href={href} className="btn-primary mt-4">
          {tripState(t).bookable ? 'Réserver sur ce départ' : 'Voir le départ'}
        </Link>
      )}
    </div>
  );
}
