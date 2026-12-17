import Link from 'next/link';
import { breadcrumbLd, faqLd, JsonLd } from '@/lib/seo';
import { slugify } from '@/lib/catalog-shared';
import { Package, ShoppingCart } from 'lucide-react';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { ServiceLanes } from '@/components/ServiceLanes';
import { getUser } from '@/lib/auth';
import { n } from '@/lib/format';
import { getSettings } from '@/lib/pricing';
import { activeRoutes } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const metadata = {
  alternates: { canonical: '/services' },
  title: 'Transport de colis au kilo ou achat en Chine : nos services Algérie',
  description: 'Transport au kilo de vos marchandises par des micro-importateurs vérifiés, ou achat complet par CabaHub chez un fournisseur vérifié avec livraison en Algérie.',
};

type Cell = string | boolean;
const COMPARE: [string, Cell, Cell, Cell][] = [
  ['Qui paie le fournisseur ?', 'Vous, avant', 'Vous, directement', 'CabaHub (via l’importateur)'],
  ['Carte internationale / Alipay', 'Pas besoin', 'Nécessaire', 'Pas besoin'],
  ['Vous payez en dinars', 'Le transport', 'Le transport', 'Tout'],
  ['Négociation et langue', 'Votre affaire', 'Aide CabaHub possible', 'Faites par CabaHub'],
  ['Contrôle avant départ (photos, pesée)', true, true, true],
  ['Prix tout compris connu à la commande', 'Transport : oui', 'Transport : oui', true],
  ['Risque fournisseur (qualité, retard)', 'Pour vous', 'Pour vous', 'Géré par CabaHub'],
];

const FAQ: [string, string][] = [
  ['Je n’ai pas encore la marchandise, quel service choisir ?', 'Si vous pouvez payer le fournisseur vous-même (Alipay, carte internationale), prenez « J’achète, vous ramenez » : vous ne payez que le transport. Sinon, prenez « Achat + transport » : CabaHub paie le fournisseur et vous payez tout en dinars.'],
  ['Où mon fournisseur doit-il livrer pour le transport seul ?', 'À l’adresse de réception de l’importateur, affichée dans votre commande, avec le code colis CABAHUB CB-xxxxx à écrire sur le carton.'],
  ['Comment est calculé le transport ?', 'Au kilo, selon le tarif fixe du trajet, plus des frais de service. Le poids final est celui de la pesée au départ, prouvée par photo. Si l’écart avec votre estimation est important, on vous demande votre accord.'],
  ['Quand est-ce que je paie ?', 'Transport seul : à la remise en Algérie. Achat + transport : un acompte avant l’achat, puis le solde à la livraison. Toujours directement à l’importateur, avec reçu déposé sur CabaHub.'],
  ['Puis-je passer d’un service à l’autre ?', 'Oui, tant que rien n’a été payé au fournisseur : depuis votre commande, bouton « Demander l’aide de CabaHub » puis « Passer à l’achat par CabaHub ».'],
];

export default async function Services() {
  const [user, s, routes] = await Promise.all([getUser(), getSettings(), activeRoutes()]);
  const pct = s.advance_pct ?? 70;
  const yes = (v: Cell) => (v === true ? <span className="font-semibold text-emerald-700">✓ Oui</span> : <span>{v}</span>);
  return (
    <div className="bg-[#f3f5f7]">
      <PublicHeader loggedIn={!!user} />
      <JsonLd data={faqLd(FAQ)} />
      <JsonLd data={breadcrumbLd([['Accueil', '/'], ['Nos services', '/services']])} />
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
          <span className="flap text-xs text-signal">Nos services</span>
          <h1 className="h-display mt-3 max-w-3xl text-4xl sm:text-5xl">Transport seul, ou achat + transport : choisissez en 30 secondes.</h1>
          <p className="mt-4 max-w-2xl text-white/75">
            Une seule question compte : <b className="text-white">qui paie le fournisseur ?</b> Si c’est vous, nous ramenons la marchandise au kilo. Si c’est nous,
            nous achetons, contrôlons et livrons, avec un prix tout compris en dinars.
          </p>
          <div className="mt-6 grid max-w-2xl gap-2 sm:grid-cols-2">
            <a href="#transport" className="rounded-xl bg-white/10 px-4 py-3 ring-1 ring-white/20 hover:bg-white/15"><b className="inline-flex items-center gap-2"><Package className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden /> J’ai déjà la marchandise</b><span className="block text-sm text-white/65">→ Transport seul</span></a>
            <a href="#achat" className="rounded-xl bg-signal px-4 py-3 text-ink hover:brightness-95"><b className="inline-flex items-center gap-2"><ShoppingCart className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden /> Je veux qu’on achète pour moi</b><span className="block text-sm text-ink/70">→ Achat + transport</span></a>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-10 px-3 py-8 sm:px-4">
        <ServiceLanes advancePct={pct} detailed />

        <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 sm:p-6">
          <h2 className="h-display text-2xl">Comparer les trois façons de faire</h2>
          <p className="muted mt-1 text-sm">Le transport seul existe en deux cas : vous aviez déjà la marchandise, ou vous l’achetez vous-même pour l’occasion.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b-2 border-ink">
                  <th className="py-3 pr-3" />
                  <th className="px-3 py-3"><span className="text-[11px] font-bold uppercase text-brand-700">Transport seul</span><div className="font-display text-base">J’ai déjà la marchandise</div></th>
                  <th className="px-3 py-3"><span className="text-[11px] font-bold uppercase text-brand-700">Transport seul</span><div className="font-display text-base">J’achète, vous ramenez</div></th>
                  <th className="bg-amber-50 px-3 py-3"><span className="text-[11px] font-bold uppercase text-amber-700">Achat + transport</span><div className="font-display text-base">CabaHub achète pour moi</div></th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map(([k, a, b, c]) => (
                  <tr key={k} className="border-b border-slate-100">
                    <th className="py-3 pr-3 font-medium text-ink-soft">{k}</th>
                    <td className="px-3 py-3">{yes(a)}</td>
                    <td className="px-3 py-3">{yes(b)}</td>
                    <td className="bg-amber-50/60 px-3 py-3">{yes(c)}</td>
                  </tr>
                ))}
                <tr>
                  <th className="py-3 pr-3 font-medium text-ink-soft">Paiement</th>
                  <td className="px-3 py-3">100 % à la remise</td>
                  <td className="px-3 py-3">Fournisseur : par vous · transport : à la remise</td>
                  <td className="bg-amber-50/60 px-3 py-3"><b>{pct} %</b> avant l’achat · <b>{100 - pct} %</b> à la livraison</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {routes.length > 0 && (
          <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 sm:p-6">
            <h2 className="h-display text-2xl">Tarifs du transport au kilo</h2>
            <p className="muted mt-1 text-sm">Prix de référence par trajet, affiché avant de commander. Frais de service en plus.</p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {routes.map((r) => (
                <li key={r.id}>
                  <Link href={`/transport/${slugify(`${r.origin_city}-${r.dest_city}`)}-${r.id}`} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200 hover:ring-brand-300">
                    <span className="font-medium">{r.origin_city} → {r.dest_city}</span>
                    <span className="flap text-brand-700">{n(r.client_rate_da)} DA/kg</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 sm:p-6">
          <h2 className="h-display text-2xl">Questions fréquentes</h2>
          <div className="mt-3 divide-y divide-slate-200">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-3">
                <summary className="cursor-pointer list-none font-semibold"><span className="mr-2 text-brand-600 group-open:hidden">+</span><span className="mr-2 hidden text-brand-600 group-open:inline">−</span>{q}</summary>
                <p className="muted mt-2">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
