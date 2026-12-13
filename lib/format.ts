/** Formats with plain spaces (safe for PDFs too). */
export function n(v: unknown, decimals = 0): string {
  const x = Number(v ?? 0);
  const fixed = Math.abs(x).toFixed(decimals);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (x < 0 ? '-' : '') + grouped + (dec ? ',' + dec : '');
}
export const da = (v: unknown) => n(v) + ' DA';
export const kg = (v: unknown) => n(v, Number(v) % 1 ? 1 : 0) + ' kg';

export function d(v: unknown): string {
  if (!v) return '—';
  const dt = new Date(v as string);
  return dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Algiers' });
}
export function dt(v: unknown): string {
  if (!v) return '—';
  const x = new Date(v as string);
  return x.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' });
}
export function isoDate(v: unknown): string {
  if (!v) return '';
  const x = new Date(v as string);
  return x.toISOString().slice(0, 10);
}

export const ORDER_TYPES: Record<string, string> = {
  transport: 'Transport seul',
  buy_paid: 'Achat déjà payé (récupération)',
  buy_advance: 'Achat avancé par l’importateur',
};

export const ORDER_STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: 'En attente d’un importateur', tone: 'amber' },
  accepted: { label: 'Acceptée', tone: 'blue' },
  goods_paid: { label: 'Paiement marchandise confirmé', tone: 'blue' },
  purchased: { label: 'Achetée / récupérée', tone: 'blue' },
  weighed: { label: 'Pesée et emballée', tone: 'blue' },
  in_transit: { label: 'En route', tone: 'violet' },
  arrived: { label: 'Arrivée', tone: 'violet' },
  ready: { label: 'Prête à remettre', tone: 'violet' },
  delivered: { label: 'Remise au client', tone: 'green' },
  completed: { label: 'Terminée', tone: 'green' },
  disputed: { label: 'Litige en cours', tone: 'red' },
  cancelled: { label: 'Annulée', tone: 'gray' },
};

export const TRIP_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: 'En validation', tone: 'amber' },
  published: { label: 'Publié', tone: 'green' },
  full: { label: 'Complet', tone: 'blue' },
  in_transit: { label: 'En route', tone: 'violet' },
  delivered: { label: 'Terminé', tone: 'gray' },
  cancelled: { label: 'Annulé', tone: 'gray' },
};

export const PAY_STATUS: Record<string, { label: string; tone: string }> = {
  due: { label: 'À payer', tone: 'amber' },
  proof_sent: { label: 'Preuve envoyée', tone: 'blue' },
  confirmed: { label: 'Confirmé', tone: 'green' },
  disputed: { label: 'Contesté', tone: 'red' },
};

export const REQ_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: 'En attente', tone: 'amber' },
  accepted: { label: 'Acceptée', tone: 'green' },
  refused: { label: 'Refusée', tone: 'red' },
  countered: { label: 'Contre-proposition', tone: 'violet' },
  counter_accepted: { label: 'Contre-proposition acceptée', tone: 'green' },
  counter_refused: { label: 'Contre-proposition refusée', tone: 'gray' },
  approved: { label: 'Autorisée', tone: 'green' },
  rejected: { label: 'Refusée', tone: 'red' },
  submitted: { label: 'À valider', tone: 'amber' },
  validated: { label: 'Validé', tone: 'green' },
};

export const PRICE_FIELDS: Record<string, string> = {
  importer_rate_da: 'Tarif importateur (DA/kg)',
  margin_pct: 'Marge CabaHub (%)',
  purchase_pct: 'Commission d’achat (%)',
  service_fee_da: 'Frais de service (DA)',
};

export const REASONS = [
  'Excédent bagage payé',
  'Billet plus cher (haute saison)',
  'Trajet rare',
  'Marchandise lourde ou fragile',
  'Autre',
];

export const routeName = (r: { origin_city: string; dest_city: string }) => `${r.origin_city} → ${r.dest_city}`;
