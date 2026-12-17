import Link from 'next/link';
import { Plane } from 'lucide-react';
import { Row } from '@/lib/db';
import { n } from '@/lib/format';
import { tripState } from '@/lib/tripStatus';

const FR_MONTHS = ['JAN', 'FÉV', 'MAR', 'AVR', 'MAI', 'JUN', 'JUL', 'AOÛ', 'SEP', 'OCT', 'NOV', 'DÉC'];
const day = (v: unknown) => {
  const x = new Date(String(v));
  if (isNaN(+x)) return '—';
  // Même fuseau que le reste du site (Alger), pour ne pas afficher la veille.
  const [dd, mm] = x.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Africa/Algiers' }).split('/');
  return `${dd} ${FR_MONTHS[Number(mm) - 1]}`;
};
const daysUntil = (v: unknown) => Math.ceil((+new Date(String(v)) - Date.now()) / 86400000);
const code = (city: unknown) =>
  String(city ?? '')
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase() || '—';

function status(t: Row) {
  const st = tripState(t);
  if (st.key !== 'reservable') return { label: st.label.toUpperCase(), cls: st.key === 'complet' ? 'text-rose-400' : 'text-white/50' };
  if (st.daysToDeadline <= 1) return { label: st.daysToDeadline === 0 ? 'RÉSERVABLE · DERNIER JOUR' : 'RÉSERVABLE · CLÔTURE DEMAIN', cls: 'text-signal blink-soft' };
  if (st.kgLeft < Number(t.capacity_kg) * 0.25) return { label: 'RÉSERVABLE · PRESQUE PLEIN', cls: 'text-signal' };
  return { label: 'RÉSERVABLE', cls: 'text-emerald-400' };
}

/** Le coin aéroport : les voyages des micro-importateurs affichés comme un tableau des départs. */
export function DeparturesBoard({ trips, rateByRoute, limit = 8 }: { trips: Row[]; rateByRoute: Record<string, number>; limit?: number }) {
  const rows = trips.slice(0, limit);
  return (
    <div className="overflow-hidden rounded-2xl bg-board text-white shadow-xl ring-1 ring-black/40">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-signal text-lg text-ink" aria-hidden><Plane className="h-5 w-5" strokeWidth={2} /></span>
          <div>
            <div className="flap text-sm text-signal">Départs · Departures · المغادرة</div>
            <div className="text-xs text-white/55">Colis à déposer à l’étranger, livrés en Algérie · 0 DA à payer avant la remise</div>
          </div>
        </div>
        <span className="flap hidden text-xs text-white/50 sm:block">Prix fixe au kg · livré en Algérie</span>
      </div>

      {rows.length === 0 ? (
        <div className="px-5 py-10 text-center text-white/70">
          <div className="flap text-signal">Aucun départ affiché</div>
          <p className="mt-2 text-sm">Publiez une commande ouverte : les importateurs du trajet la verront.</p>
        </div>
      ) : (
        <>
          {/* Grand écran : tableau */}
          <table className="hidden w-full text-left md:table">
            <thead className="flap text-[11px] text-white/45">
              <tr>
                <th className="px-5 py-2 font-semibold">Dépôt avant</th>
                <th className="py-2 font-semibold">Vol</th>
                <th className="py-2 font-semibold">Trajet du colis</th>
                <th className="py-2 font-semibold">Arrivée DZ</th>
                <th className="py-2 font-semibold">Services</th>
                <th className="py-2 text-right font-semibold">Kilos libres</th>
                <th className="py-2 pl-6 text-right font-semibold">DA / kg</th>
                <th className="px-5 py-2 text-right font-semibold">Statut</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const left = Math.max(0, Number(t.capacity_kg) - Number(t.reserved_kg));
                const st = status(t);
                const rate = rateByRoute[t.route_id];
                return (
                  <tr key={t.id} className="group border-t border-white/[.06] hover:bg-white/[.04]">
                    <td className="px-5 py-3"><span className="flap flap-cell inline-block px-2 py-1 text-sm">{day(t.order_deadline)}</span></td>
                    <td className="flap py-3 text-sm text-white/70">CB{String(t.id).padStart(3, '0')}</td>
                    <td className="py-3">
                      <Link href={`/voyages/${t.id}`} className="flex items-center gap-2">
                        <span className="flap flap-cell px-1.5 py-1 text-sm">{code(t.origin_city)}</span>
                        <span className="text-white/40">→</span>
                        <span className="flap flap-cell px-1.5 py-1 text-sm">{code(t.dest_city)}</span>
                        <span className="ml-1 text-sm text-white/80 group-hover:underline">{t.origin_city} → {t.dest_city}</span>
                      </Link>
                    </td>
                    <td className="flap py-3 text-sm text-white/70">{day(t.arrive_date)}</td>
                    <td className="py-3 text-xs">
                      <span className="flex flex-wrap gap-1">
                        {t.accepts_transport && <span className="rounded bg-brand-500/20 px-1.5 py-0.5 text-brand-200">Transport</span>}
                        {t.accepts_buy && <span className="rounded bg-signal/15 px-1.5 py-0.5 text-signal">Achat</span>}
                        {t.importer_verified && <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-emerald-200">Vérifié</span>}
                      </span>
                    </td>
                    <td className="flap py-3 text-right text-sm">{Math.floor(left)} KG</td>
                    <td className="flap py-3 pl-6 text-right text-base text-signal">{rate != null ? n(rate) : '—'}</td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/voyages/${t.id}`} className={`flap text-xs ${st.cls}`}>{st.label} ›</Link>
                    </td>
                  </tr>
                );
              })}
              {Array.from({ length: Math.max(0, 4 - rows.length) }, (_, i) => (
                <tr key={`v${i}`} className="border-t border-white/[.06] text-white/20" aria-hidden>
                  <td className="px-5 py-3"><span className="flap flap-cell inline-block px-2 py-1 text-sm">-- ---</span></td>
                  <td className="flap py-3 text-sm">-----</td>
                  <td className="py-3"><span className="flap flap-cell px-1.5 py-1 text-sm">---</span> <span className="px-1">→</span> <span className="flap flap-cell px-1.5 py-1 text-sm">---</span></td>
                  <td className="flap py-3 text-sm">-- ---</td>
                  <td className="py-3" />
                  <td className="flap py-3 text-right text-sm">--- KG</td>
                  <td className="flap py-3 pl-6 text-right">---</td>
                  <td className="flap px-5 py-3 text-right text-xs">{i === 0 ? <span className="text-white/45">Bientôt annoncé</span> : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Téléphone : cartes d’embarquement */}
          <ul className="divide-y divide-white/[.07] md:hidden">
            {rows.map((t) => {
              const left = Math.max(0, Number(t.capacity_kg) - Number(t.reserved_kg));
              const st = status(t);
              const rate = rateByRoute[t.route_id];
              return (
                <li key={t.id}>
                  <Link href={`/voyages/${t.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-white/5">
                    <span className="flap flap-cell shrink-0 px-2 py-1.5 text-center text-xs"><span className="block text-[9px] text-white/50">DÉPÔT</span>{day(t.order_deadline)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flap block truncate text-sm">{code(t.origin_city)} → {code(t.dest_city)}</span>
                      <span className="block truncate text-xs text-white/60">Arrivée en Algérie {day(t.arrive_date)} · {Math.floor(left)} kg libres</span>
                      <span className={`flap text-[10px] ${st.cls}`}>{st.label}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="flap block text-base text-signal">{rate != null ? n(rate) : '—'}</span>
                      <span className="text-[10px] text-white/50">DA/kg</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
