import Link from 'next/link';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { ProductCard } from '@/components/ProductCard';
import { RatesTicker } from '@/components/RatesTicker';
import { catalogCards } from '@/lib/catalog';
import { TripCard } from '@/components/TripCard';
import { getUser } from '@/lib/auth';
import { activeRoutes, publicTrips } from '@/lib/queries';
import { n } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [user, routes, trips, products] = await Promise.all([getUser(), activeRoutes(), publicTrips(), catalogCards('TRUE', [], 8)]);
  const rateByRoute = Object.fromEntries(routes.map((r) => [r.id, r.client_rate_da]));
  return (
    <>
      <PublicHeader loggedIn={!!user} />
      <main>
        <section className="relative overflow-hidden bg-gradient-to-b from-ice to-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 sm:py-14 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200">
                Pour les boutiques, revendeurs et entreprises
              </span>
              <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-[2.6rem]">
                Vos marchandises de l’étranger, <span className="text-brand-600">au kilo et au prix juste.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-ink-soft">
                CabaHub vous met en relation avec des micro-importateurs vérifiés qui voyagent. Transport de vos colis ou
                achat pour vous, avec un prix fixe affiché avant de commander et un suivi à chaque étape.
              </p>
              <div className="mt-8 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
                <Link href="#produits" className="btn-primary px-3 py-3 text-[15px] sm:px-6 sm:text-base">
                  Voir les produits
                </Link>
                <Link href="#voyages" className="btn-secondary px-3 py-3 text-[15px] sm:px-6 sm:text-base">
                  Prochains voyages
                </Link>
                <Link href="/inscription?role=importer" className="btn-ghost col-span-2 px-6 py-3 text-base underline sm:no-underline">
                  Je voyage, je deviens importateur
                </Link>
              </div>
              <div className="mt-8 grid max-w-lg grid-cols-3 gap-3 text-sm sm:gap-4">
                <div><div className="text-lg font-bold sm:text-xl">Prix fixes</div><div className="text-ink-soft">même trajet, même prix</div></div>
                <div><div className="text-lg font-bold sm:text-xl">Vérifiés</div><div className="text-ink-soft">identité contrôlée</div></div>
                <div><div className="text-lg font-bold sm:text-xl">Suivi</div><div className="text-ink-soft">preuve à chaque étape</div></div>
              </div>
            </div>
            <div className="relative mx-auto hidden w-full max-w-[240px] lg:block">
              <div className="absolute -inset-6 rounded-[2.5rem] bg-brand-500/10 blur-2xl" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/mascotte.png" alt="La mascotte CabaHub" className="relative w-full rounded-[2rem] shadow-2xl ring-1 ring-black/5" />
            </div>
          </div>
        </section>

        <RatesTicker rates={routes.map((r) => ({ id: r.id, from: r.origin_city, to: r.dest_city, price: n(r.client_rate_da) }))} />

        <section id="produits" className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Sélectionnés et vérifiés par CabaHub</span>
                <h2 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">Produits prêts à commander</h2>
                <p className="muted mt-1">Prix tout compris livré en Algérie, fournisseur vérifié, commande sans compte.</p>
              </div>
              <div className="flex gap-2">
                <Link href="/demander" className="btn-secondary">Envoyer un lien</Link>
                <Link href="/produits" className="btn-primary">Tous les produits</Link>
              </div>
            </div>
            {products.length === 0 ? (
              <div className="card mt-6 p-8 text-center muted">
                Les premiers produits arrivent. Vous avez vu un produit en Chine ? <Link href="/demander" className="link">Envoyez-nous le lien</Link> : nous vérifions le fournisseur et vous donnons le prix livré.
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {products.slice(0, 8).map((c) => <ProductCard key={c.slug} p={c} />)}
              </div>
            )}
          </div>
        </section>

        <section id="voyages" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Réservez vos kilos maintenant</span>
              <h2 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">Prochains voyages</h2>
              <p className="muted mt-1">Choisissez un voyage et commandez en 1 minute, même sans compte.</p>
            </div>
            <Link href="/voyages" className="btn-secondary">Voir tous les voyages</Link>
          </div>
          {trips.length === 0 ? (
            <div className="card mt-6 p-8 text-center muted">
              Les premiers voyages arrivent bientôt. Vous pouvez déjà publier une commande ouverte : les importateurs du trajet la verront.
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {trips.slice(0, 9).map((t) => (
                <TripCard key={t.id} t={t} clientRate={rateByRoute[t.route_id]} href={`/voyages/${t.id}`} />
              ))}
            </div>
          )}
        </section>

        <section id="comment" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14">
          <h2 className="text-2xl font-bold tracking-tight">Comment ça marche</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              ['1', 'Vous commandez', 'Choisissez un voyage ou publiez une commande ouverte. Transport seul, achat déjà payé ou achat par l’importateur. Joignez liens, photos, PDF ou Excel.'],
              ['2', 'Vous payez par étapes, avec preuve', 'Vous payez l’importateur directement. Chaque paiement est prouvé et confirmé dans l’app. Pour un achat, il n’achète qu’une fois votre paiement confirmé.'],
              ['3', 'Vous suivez jusqu’à la remise', 'Photo du ticket, pesée, numéro de vol, arrivée. À la remise, vous donnez votre code à 4 chiffres. Les documents sont générés automatiquement.'],
            ].map(([k, t, x]) => (
              <div key={k} className="card p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 font-bold text-white">{k}</div>
                <div className="mt-4 font-semibold">{t}</div>
                <p className="mt-2 muted">{x}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="card p-6">
              <div className="font-semibold">Vos coordonnées restent protégées</div>
              <p className="mt-2 muted">Client et importateur échangent par la messagerie CabaHub. Les numéros et adresses sont masqués automatiquement, et ne sont partagés qu’avec l’accord de l’équipe CabaHub.</p>
            </div>
            <div className="card p-6">
              <div className="font-semibold">Vous voyagez ? Rentabilisez vos kilos</div>
              <p className="mt-2 muted">Publiez vos voyages, recevez des commandes à un tarif net au kilo fixé par trajet, et suivez vos gains. <Link href="/inscription?role=importer" className="link">Devenir importateur</Link></p>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
