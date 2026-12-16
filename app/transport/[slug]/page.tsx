import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { DeparturesBoard } from '@/components/DeparturesBoard';
import { getUser } from '@/lib/auth';
import { slugify } from '@/lib/catalog-shared';
import { n } from '@/lib/format';
import { getSettings } from '@/lib/pricing';
import { activeRoutes, publicTrips } from '@/lib/queries';
import { breadcrumbLd, faqLd, JsonLd, SITE } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const routeSlug = (r: Record<string, unknown>) => `${slugify(`${r.origin_city}-${r.dest_city}`)}-${r.id}`;

async function load(slug: string) {
  const id = Number(slug.match(/-(\d+)$/)?.[1] ?? 0);
  const routes = await activeRoutes();
  return { route: routes.find((r) => Number(r.id) === id), routes };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { route: r } = await load((await params).slug);
  if (!r) return { title: 'Trajet', robots: { index: false } };
  const title = `Transport de colis ${r.origin_city} → ${r.dest_city} au kilo : ${n(r.client_rate_da)} DA/kg`;
  return {
    title,
    description: `Envoyez vos colis et marchandises de ${r.origin_city} (${r.origin_country}) vers ${r.dest_city} avec des micro-importateurs vérifiés : ${n(r.client_rate_da)} DA le kilo, prix fixe, payé à la remise en Algérie. Prochains départs et réservation en ligne.`,
    alternates: { canonical: `/transport/${routeSlug(r)}` },
    openGraph: { title, url: `/transport/${routeSlug(r)}` },
  };
}

export default async function RoutePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { route: r, routes } = await load(slug);
  if (!r) notFound();
  if (routeSlug(r) !== slug) permanentRedirect(`/transport/${routeSlug(r)}`);
  const [user, trips, s] = await Promise.all([getUser(), publicTrips(Number(r.id)), getSettings()]);
  const rate = Number(r.client_rate_da);
  const fee = r.service_fee_da != null ? Number(r.service_fee_da) : Number(s.service_fee_da ?? 0);
  const examples = [5, 20, 50].map((kg) => ({ kg, total: Math.max(kg, Number(s.min_kg ?? 1)) * rate + fee }));
  const faq: [string, string][] = [
    [`Combien coûte l’envoi d’un colis de ${r.origin_city} vers ${r.dest_city} ?`, `${n(rate)} DA par kilo, prix fixe pour ce trajet, plus ${n(fee)} DA de frais de service par commande. Exemple : 20 kg = ${n(examples[1].total)} DA au total. Le poids retenu est celui de la pesée au départ, avec photo.`],
    ['Quand dois-je payer ?', 'Rien à payer à la réservation : vous payez tout à la remise en Algérie, directement à l’importateur, et le reçu est enregistré sur votre commande.'],
    [`Où déposer ma marchandise à ${r.origin_city} ?`, `Votre fournisseur ou vous-même livrez à l’adresse de réception de l’importateur à ${r.origin_city}, affichée dans votre commande, avec votre code colis CABAHUB à écrire sur le carton.`],
    ['Combien de temps dure la livraison ?', 'Le délai dépend du voyage choisi : chaque départ affiche la date limite de dépôt et la date d’arrivée estimée en Algérie. Vous suivez chaque étape en ligne (pesée, vol, arrivée, remise).'],
    ['Est-ce légal ?', 'Oui. Les importateurs CabaHub voyagent sous le statut de micro-importateur (auto-entrepreneur) et CabaHub établit les documents de chaque commande.'],
    ['Et si je n’ai pas encore acheté la marchandise ?', 'Choisissez « Achat + transport » : l’importateur achète pour vous sur place, contrôle et ramène, avec un prix tout compris en dinars.'],
  ];
  const others = routes.filter((x) => x.id !== r.id);
  const path = `/transport/${routeSlug(r)}`;

  return (
    <div className="bg-[#f3f5f7]">
      <PublicHeader loggedIn={!!user} />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: `Transport de colis ${r.origin_city} → ${r.dest_city} au kilo`,
          serviceType: 'Transport de colis et de marchandises',
          provider: { '@type': 'Organization', '@id': `${SITE}/#organisation`, name: 'CabaHub B2B', url: SITE },
          areaServed: { '@type': 'Country', name: 'Algérie' },
          offers: {
            '@type': 'Offer',
            url: `${SITE}${path}`,
            priceCurrency: 'DZD',
            priceSpecification: { '@type': 'UnitPriceSpecification', price: rate, priceCurrency: 'DZD', unitCode: 'KGM', unitText: 'kg' },
          },
        }}
      />
      <JsonLd data={breadcrumbLd([['Accueil', '/'], ['Services', '/services'], [`${r.origin_city} → ${r.dest_city}`, path]])} />
      <JsonLd data={faqLd(faq)} />

      <section className="bg-board text-white">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <nav className="text-xs text-white/60" aria-label="Fil d’Ariane">
            <Link href="/" className="hover:text-white">Accueil</Link> › <Link href="/services" className="hover:text-white">Services</Link> › {r.origin_city} → {r.dest_city}
          </nav>
          <h1 className="h-display mt-3 max-w-3xl text-3xl sm:text-5xl">Transport de colis {r.origin_city} → {r.dest_city} au kilo</h1>
          <p className="mt-4 max-w-2xl text-white/75">
            Faites venir vos marchandises de {r.origin_city} ({r.origin_country}) jusqu’à {r.dest_city} avec des micro-importateurs vérifiés. Prix fixe de{' '}
            <b className="text-signal">{n(rate)} DA le kilo</b>, rien à payer avant la remise en Algérie.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href={`/voyages?trajet=${r.id}`} className="btn-signal">Voir les départs et réserver</Link>
            <Link href="/demander" className="inline-flex rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold ring-1 ring-white/20 hover:bg-white/15">Faire acheter un produit</Link>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-8 px-3 py-8 sm:px-4">
        <section className="grid gap-3 sm:grid-cols-3">
          {examples.map((e) => (
            <div key={e.kg} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
              <div className="text-sm text-ink-soft">Colis de {e.kg} kg</div>
              <div className="h-display mt-1 text-3xl">{n(e.total)} DA</div>
              <div className="text-xs text-ink-soft">{n(rate)} DA/kg + {n(fee)} DA de service, payé à la remise</div>
            </div>
          ))}
        </section>

        <section>
          <h2 className="h-display mb-3 text-2xl">Prochains départs {r.origin_city} → {r.dest_city}</h2>
          <DeparturesBoard trips={trips} rateByRoute={{ [r.id]: rate }} />
        </section>

        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-6">
          <h2 className="h-display text-2xl">Comment envoyer votre marchandise</h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-4">
            {[
              ['Réservez', `Choisissez un départ et indiquez le poids estimé. 0 DA à payer maintenant.`],
              ['Déposez', `Votre fournisseur livre à l’adresse de l’importateur à ${r.origin_city}, avec votre code colis.`],
              ['Pesée et vol', 'Pesée avec photo avant le départ, puis suivi en ligne jusqu’à l’arrivée.'],
              ['Remise et paiement', `Remise en Algérie contre votre code à 4 chiffres, paiement au kilo réel.`],
            ].map(([t, d], i) => (
              <li key={t}>
                <span className="flap grid h-7 w-7 place-items-center rounded bg-brand-600 text-xs text-white">{i + 1}</span>
                <h3 className="mt-2 font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-ink-soft">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-6">
          <h2 className="h-display text-2xl">Questions fréquentes</h2>
          <div className="mt-3 divide-y divide-slate-200">
            {faq.map(([q, a]) => (
              <details key={q} className="group py-3">
                <summary className="cursor-pointer list-none font-semibold"><span className="mr-2 text-brand-600 group-open:hidden">+</span><span className="mr-2 hidden text-brand-600 group-open:inline">−</span>{q}</summary>
                <p className="muted mt-2">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {others.length > 0 && (
          <section>
            <h2 className="h-display mb-3 text-xl">Autres trajets vers l’Algérie</h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((o) => (
                <li key={o.id}>
                  <Link href={`/transport/${routeSlug(o)}`} className="flex items-center justify-between rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200 hover:ring-brand-300">
                    <span>Transport {o.origin_city} → {o.dest_city}</span>
                    <span className="flap text-brand-700">{n(o.client_rate_da)} DA/kg</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
