import type { Row } from '@/lib/db';

/** Date du jour à Alger (AAAA-MM-JJ), pour comparer aux dates des voyages. */
export function todayAlgiers(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Algiers' });
}
const ymd = (v: unknown) => {
  if (v instanceof Date) return v.toLocaleDateString('en-CA', { timeZone: 'Africa/Algiers' });
  return String(v ?? '').slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((+new Date(b) - +new Date(a)) / 86400000);

export type TripState = {
  key: 'reservable' | 'complet' | 'cloture' | 'annule' | 'en_route' | 'livre' | 'attente';
  label: string;
  bookable: boolean;
  kgLeft: number;
  daysToDeadline: number;
};

/**
 * Réservabilité d’un départ, calculée côté serveur à partir du statut, de la capacité restante
 * et de la date limite de dépôt (fuseau d’Alger). Seul « Réservable » permet de commander.
 */
export function tripState(t: Row): TripState {
  const kgLeft = Math.max(0, Number(t.capacity_kg) - Number(t.reserved_kg ?? 0));
  const today = todayAlgiers();
  const daysToDeadline = daysBetween(today, ymd(t.order_deadline));
  const base = { kgLeft, daysToDeadline, bookable: false };
  switch (t.status) {
    case 'cancelled':
      return { ...base, key: 'annule', label: 'Annulé' };
    case 'in_transit':
      return { ...base, key: 'en_route', label: 'En route' };
    case 'delivered':
      return { ...base, key: 'livre', label: 'Arrivé' };
    case 'pending':
      return { ...base, key: 'attente', label: 'En validation' };
  }
  if (daysToDeadline < 0) return { ...base, key: 'cloture', label: 'Clôturé' };
  if (t.status === 'full' || kgLeft < 1) return { ...base, key: 'complet', label: 'Complet' };
  return { ...base, key: 'reservable', label: 'Réservable', bookable: true };
}

/** Sens du colis : depuis la ville de réception à l’étranger vers l’Algérie. */
export function parcelLeg(t: Row) {
  return { from: String(t.origin_city ?? ''), fromCountry: String(t.origin_country ?? ''), to: String(t.dest_city ?? ''), toCountry: String(t.dest_country ?? 'Algérie') };
}
