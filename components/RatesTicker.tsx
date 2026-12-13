import Link from 'next/link';

type Rate = { id: number; from: string; to: string; price: string };

/**
 * Bandeau défilant des tarifs fixes par trajet.
 * Bonnes pratiques : pause au survol et au focus clavier, mouvement coupé si l’utilisateur
 * a demandé moins d’animations (défilement manuel à la place), copie dupliquée masquée
 * aux lecteurs d’écran, bords en fondu, vitesse lente et proportionnelle au contenu.
 */
export function RatesTicker({ rates }: { rates: Rate[] }) {
  if (!rates.length) return null;
  // Répéter les trajets pour que la bande remplisse toujours la largeur de l’écran.
  const base = Array.from({ length: Math.max(1, Math.ceil(8 / rates.length)) }, () => rates).flat();
  const seconds = Math.max(25, base.length * 6);
  const item = (r: Rate, i: number, hidden: boolean) => (
    <li key={`${hidden ? 'b' : 'a'}-${i}`} className="flex shrink-0 items-center">
      <Link
        href={`/voyages?trajet=${r.id}`}
        tabIndex={hidden ? -1 : undefined}
        className="flex items-center gap-2 rounded-full px-4 py-1.5 text-sm text-white/90 transition hover:bg-white/10 focus-visible:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
      >
        <span className="font-medium">{r.from}</span>
        <span aria-hidden className="text-white/50">→</span>
        <span className="font-medium">{r.to}</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-brand-700">{r.price} DA/kg</span>
      </Link>
      <span aria-hidden className="mx-2 text-white/30">•</span>
    </li>
  );
  return (
    <section aria-label="Tarifs fixes par trajet" className="ticker group relative border-y border-brand-700 bg-brand-600">
      <div className="mx-auto flex max-w-6xl items-center">
        <div className="relative z-10 hidden shrink-0 items-center gap-2 bg-brand-600 py-2.5 pl-4 pr-3 text-xs font-bold uppercase tracking-wider text-white sm:flex">
          <span className="relative flex h-2 w-2">
            <span className="ticker-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
          </span>
          Tarifs fixes
        </div>
        <div className="ticker-mask relative min-w-0 flex-1 overflow-hidden py-2">
          <div className="ticker-track flex w-max" style={{ animationDuration: `${seconds}s` }}>
            <ul className="flex shrink-0 items-center">{base.map((r, i) => item(r, i, false))}</ul>
            <ul className="flex shrink-0 items-center" aria-hidden>{base.map((r, i) => item(r, i, true))}</ul>
          </div>
        </div>
      </div>
    </section>
  );
}
