import Link from 'next/link';
import { Package, ShoppingCart } from 'lucide-react';

/**
 * Les deux services CabaHub côte à côte : « Transport seul » et « Achat + transport ».
 * Variante compacte pour l’accueil, détaillée pour la page Services.
 */
export function ServiceLanes({ advancePct = 70, detailed = false }: { advancePct?: number; detailed?: boolean }) {
  const lanes = [
    {
      id: 'transport',
      tag: 'Service 1',
      title: 'Transport seul',
      lead: 'Vous avez déjà la marchandise (ou votre fournisseur l’a déjà). On la ramène en Algérie, au kilo.',
      Icon: Package,
      tone: 'sky',
      for: 'Pour vous si : vous avez acheté vous-même, un fournisseur livre en Chine, ou vous avez un colis à l’étranger.',
      steps: [
        'Choisissez un départ au coin aéroport et réservez vos kilos',
        'Votre fournisseur livre chez l’importateur (adresse et code colis fournis)',
        'Pesée et photos avant le départ, puis vol',
        'Remise en Algérie contre votre code à 4 chiffres',
      ],
      pay: [['100 %', 'à la remise, selon le poids réel pesé']],
      price: 'Prix au kg fixe par trajet + frais de service',
      cta: ['/voyages', 'Réserver des kilos'],
    },
    {
      id: 'achat',
      tag: 'Service 2',
      title: 'Achat + transport',
      lead: 'Vous choisissez un produit, CabaHub l’achète chez le fournisseur vérifié, le contrôle et vous le livre.',
      Icon: ShoppingCart,
      tone: 'amber',
      for: 'Pour vous si : vous n’avez pas de carte internationale, vous ne parlez pas chinois, ou vous voulez un prix tout compris.',
      steps: [
        'Choisissez un produit du catalogue ou envoyez un lien',
        'Prix tout compris en dinars, appel de confirmation',
        'Acompte puis achat, contrôle qualité et photos',
        'Transport et remise en Algérie, solde à la livraison',
      ],
      pay: [
        [`${advancePct} %`, 'acompte avant l’achat'],
        [`${100 - advancePct} %`, 'solde à la livraison'],
      ],
      price: 'Prix produit + transport + service, figé à la commande',
      cta: ['/produits', 'Voir les produits'],
    },
  ] as const;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {lanes.map((l) => {
        const sky = l.tone === 'sky';
        const Icon = l.Icon;
        return (
          <section
            key={l.id}
            id={detailed ? l.id : undefined}
            className={`relative flex scroll-mt-28 flex-col overflow-hidden rounded-2xl bg-white ring-1 ${sky ? 'ring-brand-200' : 'ring-amber-200'}`}
          >
            <div className={`h-1.5 ${sky ? 'bg-brand-600' : 'bg-signal'}`} />
            <div className="flex flex-1 flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${sky ? 'text-brand-700' : 'text-amber-700'}`}>{l.tag}</span>
                  <h3 className="h-display mt-1 text-2xl sm:text-3xl">{l.title}</h3>
                </div>
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${sky ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-800'}`} aria-hidden><Icon className="h-6 w-6" strokeWidth={1.85} /></span>
              </div>
              <p className="mt-2 text-ink-soft">{l.lead}</p>
              {detailed && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">{l.for}</p>}
              <ol className="mt-4 space-y-2 text-sm">
                {l.steps.map((s, i) => (
                  <li key={s} className="flex gap-3">
                    <span className={`flap grid h-6 w-6 shrink-0 place-items-center rounded text-[11px] ${sky ? 'bg-brand-600 text-white' : 'bg-signal text-ink'}`}>{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-5 grid grid-cols-2 gap-2">
                {l.pay.map(([k, v]) => (
                  <div key={v} className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                    <div className="h-display text-xl tabular-nums">{k}</div>
                    <div className="text-xs text-ink-soft">{v}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 text-xs text-ink-soft">{l.price}</div>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                <Link href={l.cta[0]} className={sky ? 'btn-primary' : 'btn-signal'}>
                  {l.cta[1]} →
                </Link>
                {!detailed && <Link href={`/services#${l.id}`} className="btn-ghost">En détail</Link>}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
