import Link from 'next/link';
import {
  Camera,
  Compass,
  Factory,
  Link2,
  Lock,
  Luggage,
  Package,
  Plane,
  ShieldCheck,
  ShoppingCart,
  Tag,
} from 'lucide-react';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { DeparturesBoard } from '@/components/DeparturesBoard';
import { CategoryIcon } from '@/components/Icons';
import { ProductCard } from '@/components/ProductCard';
import { RatesTicker } from '@/components/RatesTicker';
import { ServiceLanes } from '@/components/ServiceLanes';
import { SupplierShowcaseCard } from '@/components/SupplierShowcaseCard';
import { getUser, homeFor } from '@/lib/auth';
import { catalogCards, publicSuppliers } from '@/lib/catalog';
import { one } from '@/lib/db';
import { n } from '@/lib/format';
import { publicNav } from '@/lib/nav';
import { getSettings } from '@/lib/pricing';
import { activeRoutes, publicTrips } from '@/lib/queries';
import { JsonLd, ORG, SITE } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const [user, routes, trips, products, nav, suppliers, s, stats] = await Promise.all([
    getUser(),
    activeRoutes(),
    publicTrips(),
    catalogCards('TRUE', [], 15),
    publicNav(),
    publicSuppliers().catch(() => []),
    getSettings(),
    one(`SELECT (SELECT COUNT(*) FROM users WHERE role = 'importer' AND verified AND status = 'active')::int AS importers,
                (SELECT COUNT(*) FROM orders WHERE status IN ('delivered','completed'))::int AS delivered`).catch(() => null),
  ]);
  const rateByRoute = Object.fromEntries(routes.map((r) => [r.id, r.client_rate_da]));
  const cheapest = routes.length ? Math.min(...routes.map((r) => Number(r.client_rate_da))) : null;
  const pct = s.advance_pct ?? 70;
  const kgOpen = trips.reduce((a, t) => a + Math.max(0, Number(t.capacity_kg) - Number(t.reserved_kg)), 0);

  return (
    <div className="bg-canvas">
      <PublicHeader loggedIn={!!user} />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            ORG,
            {
              '@type': 'WebSite',
              '@id': `${SITE}/#site`,
              url: SITE,
              name: 'CabaHub B2B',
              inLanguage: 'fr-DZ',
              publisher: { '@id': `${SITE}/#organisation` },
              potentialAction: { '@type': 'SearchAction', target: `${SITE}/produits?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
            },
          ],
        }}
      />
      <main>
        {/* ── Rangée d’ouverture : catégories · bannière des deux services · compte ── */}
        <div className="mx-auto grid max-w-7xl gap-3 px-3 pt-3 sm:px-4 sm:pt-4 lg:grid-cols-[230px_1fr_260px]">
          <aside className="hidden rounded-2xl bg-white p-2 ring-1 ring-slate-200/80 lg:block">
            <div className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-ink-soft">Catégories</div>
            <ul>
              {nav.categories.slice(0, 9).map((c) => (
                <li key={c.name}>
                  <Link href={`/produits?categorie=${encodeURIComponent(c.name)}`} className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand-50 hover:text-brand-700">
                    <span className="flex min-w-0 items-center gap-2"><CategoryIcon category={c.name} /><span className="truncate">{c.name}</span></span>
                    <span className="text-xs text-ink-soft">{c.count}</span>
                  </Link>
                </li>
              ))}
              {nav.categories.length === 0 && <li><Link href="/produits" className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-50">Tout le catalogue</Link></li>}
              <li><Link href="/demander" className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"><Link2 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden /> Autre produit ? Envoyez le lien</Link></li>
            </ul>
            <div className="mx-3 my-2 border-t border-slate-100" />
            <div className="px-3 pb-1 pt-1 text-xs font-bold uppercase tracking-wider text-ink-soft">Services</div>
            <ul className="text-sm">
              {[
                ['/services#transport', Package, 'Transport seul au kilo'],
                ['/services#achat', ShoppingCart, 'Achat + transport'],
                ['/voyages', Plane, 'Coin aéroport'],
                ['/fournisseurs', Factory, 'Fournisseurs vérifiés'],
                ['/comment-acheter', Compass, 'Guide de l’acheteur'],
              ].map(([h, Icon, l]) => {
                const NavIcon = Icon as typeof Package;
                return (
                  <li key={h as string}><Link href={h as string} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-brand-50 hover:text-brand-700"><NavIcon className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden />{l as string}</Link></li>
                );
              })}
            </ul>
          </aside>

          <section className="relative overflow-hidden rounded-2xl bg-ink text-white">
            <div className="absolute inset-0 opacity-[.07] [background-image:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_64px),repeating-linear-gradient(0deg,#fff_0_1px,transparent_1px_64px)]" aria-hidden />
            <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-600/40 blur-3xl" aria-hidden />
            <div className="relative p-5 sm:p-8">
              <span className="flap text-xs text-signal">Marketplace B2B · Algérie ⇄ Chine, Turquie, Dubaï</span>
              <h1 className="h-display mt-3 max-w-xl text-[2rem] sm:text-5xl">
                Importez pour votre commerce, <span className="text-brand-200">sans conteneur.</span>
              </h1>
              <p className="mt-3 max-w-xl text-white/75">
                Des micro-importateurs vérifiés voyagent chaque semaine. Choisissez ce dont vous avez besoin :
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <Link href="/voyages" className="group rounded-xl bg-white/[.07] p-4 ring-1 ring-white/15 transition hover:bg-white/[.12]">
                  <div className="flex items-center justify-between">
                    <span aria-hidden><Package className="h-6 w-6 text-brand-200" strokeWidth={1.85} /></span>
                    <span className="flap text-[10px] text-brand-200">Service 1</span>
                  </div>
                  <div className="h-display mt-2 text-xl">Transport seul</div>
                  <p className="mt-1 text-sm text-white/65">J’ai déjà la marchandise ou j’ai payé mon fournisseur{cheapest != null && <>. Dès <b className="tabular-nums text-white">{n(cheapest)} DA/kg</b></>}.</p>
                  <span className="mt-3 inline-flex rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-ink group-hover:bg-brand-50">Réserver un transport →</span>
                  <span className="mt-2 block text-xs font-semibold text-brand-200">0 DA aujourd’hui · paiement à la remise</span>
                </Link>
                <Link href="/demander" className="group rounded-xl bg-signal p-4 text-ink transition hover:brightness-95">
                  <div className="flex items-center justify-between">
                    <span aria-hidden><ShoppingCart className="h-6 w-6 text-ink" strokeWidth={1.85} /></span>
                    <span className="flap text-[10px] text-ink/60">Service 2</span>
                  </div>
                  <div className="h-display mt-2 text-xl">Achat + transport</div>
                  <p className="mt-1 text-sm text-ink/75">Envoyez un lien, une photo ou une référence : CabaHub achète, contrôle et livre. Prix tout compris en dinars.</p>
                  <span className="mt-3 inline-flex rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white">Obtenir un prix livré →</span>
                  <span className="mt-2 block text-xs font-semibold text-ink/70">{pct} % à payer à l’achat · {100 - pct} % à la remise</span>
                </Link>
              </div>
            </div>
          </section>

          <aside className="grid gap-3 lg:content-start">
            <div className="hidden rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 lg:block">
              {user ? (
                <>
                  <div className="text-sm text-ink-soft">Bienvenue</div>
                  <div className="font-semibold">{user.company}</div>
                  <Link href={homeFor(String(user.role))} className="btn-primary mt-3 w-full">Mon espace</Link>
                </>
              ) : (
                <>
                  <div className="font-semibold">Bienvenue sur CabaHub B2B</div>
                  <p className="mt-1 text-sm text-ink-soft">Commandez même sans compte. Avec un compte : historique, documents et suivi.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Link href="/inscription" className="btn-primary btn-sm">S’inscrire</Link>
                    <Link href="/connexion" className="btn-secondary btn-sm">Connexion</Link>
                  </div>
                </>
              )}
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80">
              <div className="text-xs font-bold uppercase tracking-wider text-ink-soft">CabaHub en chiffres</div>
              <dl className="mt-2 grid grid-cols-2 gap-3">
                {[
                  [String(trips.length), 'départs ouverts'],
                  [`${n(Math.floor(kgOpen))}`, 'kg disponibles'],
                  [String(stats?.importers ?? '—'), 'importateurs vérifiés'],
                  [String(routes.length), 'trajets à prix fixe'],
                ].map(([v, l]) => (
                  <div key={l}><dt className="h-display text-2xl tabular-nums text-ink">{v}</dt><dd className="text-xs text-ink-soft">{l}</dd></div>
                ))}
              </dl>
            </div>
          </aside>
        </div>

        {/* Garanties */}
        <div className="mx-auto mt-3 max-w-7xl px-3 sm:px-4">
          <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-slate-200/80 ring-1 ring-slate-200/80 md:grid-cols-4">
            {[
              [ShieldCheck, 'Importateurs vérifiés', 'Identité et passeport contrôlés'],
              [Tag, 'Prix fixes affichés', 'Le même trajet, le même prix'],
              [Camera, 'Preuve à chaque étape', 'Pesée, photos, numéro de vol'],
              [Lock, 'Coordonnées protégées', 'Partagées seulement avec accord'],
            ].map(([Icon, t, x]) => {
              const ItemIcon = Icon as typeof ShieldCheck;
              return (
                <li key={t as string} className="flex items-start gap-3 bg-white p-3 sm:p-4">
                  <span className="mt-0.5 text-brand-600" aria-hidden><ItemIcon className="h-5 w-5" strokeWidth={1.85} /></span>
                  <span><span className="block text-sm font-semibold">{t as string}</span><span className="block text-xs text-ink-soft">{x as string}</span></span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-3"><RatesTicker rates={routes.map((r) => ({ id: r.id, from: r.origin_city, to: r.dest_city, price: n(r.client_rate_da) }))} /></div>

        {/* ── Produits ── */}
        <section id="produits" className="mx-auto mt-6 max-w-7xl scroll-mt-28 px-3 sm:px-4">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Service 2 · Achat + transport</span>
                <h2 className="h-display mt-1 text-2xl sm:text-3xl">Produits prêts à commander</h2>
                <p className="muted mt-1 text-sm">Fournisseur vérifié, prix tout compris livré en Algérie, commande sans compte.</p>
              </div>
              <div className="flex gap-2">
                <Link href="/demander" className="btn-secondary btn-sm">Envoyer un lien</Link>
                <Link href="/produits" className="btn-primary btn-sm">Tout le catalogue →</Link>
              </div>
            </div>
            {nav.categories.length > 1 && (
              <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                {nav.categories.map((c) => (
                  <Link key={c.name} href={`/produits?categorie=${encodeURIComponent(c.name)}`} className="flex shrink-0 items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-sm ring-1 ring-slate-200 hover:ring-brand-300">
                    <CategoryIcon category={c.name} />{c.name}
                  </Link>
                ))}
              </div>
            )}
            {products.length === 0 ? (
              <div className="mt-6 rounded-xl bg-slate-50 p-8 text-center muted">
                Vous cherchez un produit précis ? <Link href="/demander" className="link">Envoyez-nous le lien ou une photo</Link> : nous vérifions le fournisseur et vous donnons le prix livré.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {products.slice(0, 15).map((c) => <ProductCard key={c.slug} p={c} />)}
              </div>
            )}
          </div>
        </section>

        {/* ── Coin aéroport ── */}
        <section id="voyages" className="mx-auto mt-6 max-w-7xl scroll-mt-28 px-3 sm:px-4">
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <div>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Service 1 · Transport seul</span>
                  <h2 className="h-display mt-1 text-2xl sm:text-3xl">Le coin aéroport des micro-importateurs</h2>
                  <p className="muted mt-1 text-sm">Chaque ligne est un vrai voyage : réservez vos kilos ou faites acheter sur place.</p>
                </div>
                <Link href="/voyages" className="btn-secondary btn-sm">Tous les départs →</Link>
              </div>
              <DeparturesBoard trips={trips} rateByRoute={rateByRoute} />
            </div>
            <aside className="flex flex-col gap-3 lg:pt-[4.6rem]">
              <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
                <div className="text-brand-600" aria-hidden><Luggage className="h-6 w-6" strokeWidth={1.85} /></div>
                <div className="h-display mt-2 text-xl">Vous voyagez ?</div>
                <p className="mt-1 text-sm text-ink-soft">Rentabilisez vos kilos : publiez vos voyages, recevez des commandes à un tarif net fixé par trajet, suivez vos gains.</p>
                <Link href="/inscription?role=importer" className="btn-primary mt-4 w-full">Devenir micro-importateur</Link>
              </div>
              <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
                <div className="font-semibold">Aucun départ ne vous convient ?</div>
                <p className="mt-1 text-sm text-ink-soft">Publiez une commande ouverte : les importateurs du trajet la voient et l’acceptent au prix de la grille.</p>
                <Link href="/client/commandes/nouvelle" className="link mt-2 inline-block text-sm">Publier une commande ouverte →</Link>
              </div>
            </aside>
          </div>
        </section>

        {/* ── Deux services expliqués ── */}
        <section className="mx-auto mt-10 max-w-7xl px-3 sm:px-4">
          <div className="mb-4 max-w-2xl">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">Deux services, un seul réseau</span>
            <h2 className="h-display mt-1 text-2xl sm:text-3xl">Transport seul, ou achat + transport ?</h2>
            <p className="muted mt-1 text-sm">La différence : qui paie le fournisseur. Dans le premier cas c’est vous, dans le second c’est CabaHub, avec un prix tout compris en dinars.</p>
          </div>
          <ServiceLanes advancePct={pct} />
          <p className="mt-3 text-center text-sm text-ink-soft">
            Vous achetez vous-même mais vous voulez de l’aide (négociation, pro forma, traduction) ? <Link href="/comment-acheter" className="link">Voir le guide de l’acheteur</Link>
          </p>
        </section>

        {/* ── Fournisseurs ── */}
        {suppliers.length > 0 && (
          <section className="mx-auto mt-10 max-w-7xl px-3 sm:px-4">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Contrôlés avant publication</span>
                <h2 className="h-display mt-1 text-2xl sm:text-3xl">Fournisseurs vérifiés</h2>
              </div>
              <Link href="/fournisseurs" className="btn-secondary btn-sm">Tous les fournisseurs →</Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{suppliers.slice(0, 4).map((x) => <SupplierShowcaseCard key={x.id} s={x} />)}</div>
          </section>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
