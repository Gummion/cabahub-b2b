import Link from 'next/link';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { getUser } from '@/lib/auth';
import { slugify } from '@/lib/catalog-shared';
import { n } from '@/lib/format';
import { getSettings } from '@/lib/pricing';
import { activeRoutes } from '@/lib/queries';
import { breadcrumbLd, faqLd, JsonLd, SITE } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Importer de Chine en Algérie sans conteneur : guide complet 2027',
  description:
    'Comment importer de Chine vers l’Algérie en petites et moyennes quantités : trouver un fournisseur fiable sur Alibaba, 1688 ou Made-in-China, payer sans carte internationale, transporter au kilo et recevoir dans votre wilaya.',
  alternates: { canonical: '/importer-de-chine-en-algerie' },
};

const FAQ: [string, string][] = [
  ['Peut-on importer de Chine en Algérie sans registre de commerce d’importateur ?', 'Pour de petites et moyennes quantités, oui : les micro-importateurs voyagent sous un statut légal d’auto-entrepreneur et ramènent la marchandise dans leurs bagages. CabaHub vous met en relation avec eux et établit les documents de chaque commande.'],
  ['Comment payer un fournisseur chinois depuis l’Algérie ?', 'Deux solutions : vous payez vous-même (carte internationale, Alipay), ou vous confiez l’achat à CabaHub et vous payez tout en dinars, avec un acompte avant l’achat et le solde à la livraison.'],
  ['Combien coûte le transport d’un colis de Chine vers l’Algérie ?', 'Avec CabaHub, le prix est fixe au kilo pour chaque trajet, affiché avant de commander, et payé à la remise en Algérie. Consultez les tarifs à jour sur la page de chaque trajet.'],
  ['Alibaba, 1688 ou Made-in-China : lequel choisir ?', 'Alibaba et Made-in-China sont faits pour l’export et parlent anglais ; 1688 est le marché intérieur chinois, souvent moins cher mais en chinois et sans livraison à l’étranger. CabaHub sait acheter sur les trois.'],
  ['Comment savoir si un fournisseur est fiable ?', 'Regardez l’ancienneté, les audits indépendants (SGS, Bureau Veritas, TÜV), les avis et la réactivité. Chaque fournisseur du catalogue CabaHub est contrôlé avant publication, et sa note de confiance est affichée.'],
  ['Quel est le minimum de commande ?', 'Il dépend du fournisseur (MOQ), indiqué sur chaque fiche. Pour le transport, vous pouvez envoyer à partir d’un kilo.'],
];

export default async function Guide() {
  const [user, routes, s] = await Promise.all([getUser(), activeRoutes(), getSettings()]);
  const pct = s.advance_pct ?? 70;
  return (
    <div className="bg-canvas">
      <PublicHeader loggedIn={!!user} />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: 'Importer de Chine en Algérie sans conteneur : le guide complet',
          inLanguage: 'fr-DZ',
          author: { '@type': 'Organization', name: 'CabaHub B2B', url: SITE },
          publisher: { '@id': `${SITE}/#organisation` },
          mainEntityOfPage: `${SITE}/importer-de-chine-en-algerie`,
          datePublished: '2026-12-16',
          dateModified: '2026-12-16',
        }}
      />
      <JsonLd data={faqLd(FAQ)} />
      <JsonLd data={breadcrumbLd([['Accueil', '/'], ['Importer de Chine en Algérie', '/importer-de-chine-en-algerie']])} />

      <section className="bg-ink text-white">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
          <nav className="text-xs text-white/60" aria-label="Fil d’Ariane"><Link href="/" className="hover:text-white">Accueil</Link> › Guide</nav>
          <h1 className="h-display mt-3 text-3xl sm:text-5xl">Importer de Chine en Algérie sans conteneur</h1>
          <p className="mt-4 text-white/75">
            Boutiques, revendeurs, ateliers, laboratoires : vous n’avez pas besoin d’un conteneur ni d’une carte internationale pour vous approvisionner en
            Chine. Voici la méthode, étape par étape, et ce que CabaHub fait pour vous.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 text-[15px] leading-relaxed">
        <nav className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80" aria-label="Sommaire">
          <div className="text-xs font-bold uppercase tracking-wider text-ink-soft">Sommaire</div>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-brand-700">
            <li><a href="#fournisseur" className="hover:underline">Trouver un fournisseur fiable</a></li>
            <li><a href="#payer" className="hover:underline">Payer le fournisseur depuis l’Algérie</a></li>
            <li><a href="#transport" className="hover:underline">Transporter au kilo jusqu’en Algérie</a></li>
            <li><a href="#prix" className="hover:underline">Calculer le prix livré</a></li>
            <li><a href="#faq" className="hover:underline">Questions fréquentes</a></li>
          </ol>
        </nav>

        <article className="space-y-6">
          <section id="fournisseur" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
            <h2 className="h-display text-2xl">1. Trouver un fournisseur fiable en Chine</h2>
            <p className="mt-3">
              Les trois grandes places de marché sont <b>Alibaba</b> (export, en anglais), <b>Made-in-China</b> (export, fabricants industriels) et{' '}
              <b>1688</b> (marché intérieur chinois, souvent moins cher, en chinois). Avant de commander, vérifiez l’ancienneté du fournisseur, la présence
              d’un audit indépendant (SGS, Bureau Veritas, TÜV), le minimum de commande (MOQ) et les prix par palier de quantité.
            </p>
            <p className="mt-3">
              Pour gagner du temps, le <Link href="/produits" className="link">catalogue CabaHub</Link> ne propose que des{' '}
              <Link href="/fournisseurs" className="link">fournisseurs contrôlés</Link>, avec le prix déjà converti et livré en Algérie. Vous avez trouvé
              un produit ailleurs ? <Link href="/demander" className="link">Envoyez-nous le lien</Link> : nous vérifions le fournisseur et vous donnons le prix livré.
            </p>
          </section>

          <section id="payer" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
            <h2 className="h-display text-2xl">2. Payer le fournisseur depuis l’Algérie</h2>
            <p className="mt-3">Deux possibilités, selon vos moyens de paiement :</p>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li><b>Vous payez vous-même</b> le fournisseur (carte internationale, Alipay) : CabaHub ne s’occupe que du transport, payé à la remise.</li>
              <li>
                <b>CabaHub achète pour vous</b> : vous payez tout en dinars, {pct} % d’acompte avant l’achat et {100 - pct} % à la livraison, directement à
                l’importateur, avec reçu enregistré. Pas besoin de carte internationale ni de parler chinois.
              </li>
            </ul>
            <p className="mt-3">Le détail est expliqué dans notre <Link href="/comment-acheter" className="link">guide de l’acheteur</Link>.</p>
          </section>

          <section id="transport" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
            <h2 className="h-display text-2xl">3. Transporter au kilo jusqu’en Algérie</h2>
            <p className="mt-3">
              Au lieu d’un fret maritime en conteneur, des <b>micro-importateurs vérifiés</b> ramènent la marchandise dans leurs bagages, au kilo, à prix
              fixe par trajet. Votre fournisseur livre à leur adresse de réception, la marchandise est pesée et photographiée avant le vol, et vous la
              récupérez en Algérie contre un code. Consultez la liste des{' '}
              <Link href="/marchandises-autorisees" className="link">marchandises autorisées et interdites</Link> avant d’expédier.
            </p>
            {routes.length > 0 && (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {routes.map((r) => (
                  <li key={r.id}>
                    <Link href={`/transport/${slugify(`${r.origin_city}-${r.dest_city}`)}-${r.id}`} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200 hover:ring-brand-300">
                      <span>Transport {r.origin_city} → {r.dest_city}</span>
                      <span className="flap text-brand-700">{n(r.client_rate_da)} DA/kg</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section id="prix" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
            <h2 className="h-display text-2xl">4. Calculer le prix livré en Algérie</h2>
            <p className="mt-3">
              Le prix livré additionne le prix fournisseur converti en dinars, les frais d’achat sur place, le transport au kilo et les frais de service.
              Sur CabaHub, ce calcul est fait pour vous et <b>figé à la commande</b> : seul le poids réel pesé au départ peut ajuster le transport, avec
              votre accord si l’écart est important.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/produits" className="btn-primary">Voir les prix livrés</Link>
              <Link href="/voyages" className="btn-secondary">Prochains départs</Link>
              <Link href="/demander" className="btn-secondary">Demander un devis</Link>
            </div>
          </section>

          <section id="faq" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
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
        </article>
      </main>
      <PublicFooter />
    </div>
  );
}
