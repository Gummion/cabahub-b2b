/** Lit une période ?du=AAAA-MM-JJ&au=AAAA-MM-JJ (par défaut : le mois en cours). */
export function period(url: URL) {
  const today = new Date().toISOString().slice(0, 10);
  const ok = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = ok(url.searchParams.get('du')) ?? today.slice(0, 8) + '01';
  const to = ok(url.searchParams.get('au')) ?? today;
  const fr = (x: string) => x.split('-').reverse().join('/');
  return { from, to, label: `du ${fr(from)} au ${fr(to)}` };
}
