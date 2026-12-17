import Link from 'next/link';
import { Menu, Plane, User } from 'lucide-react';
import { CategoryIcon } from '@/components/Icons';
import { publicNav } from '@/lib/nav';

export function Logo({ className = 'h-9' }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.svg" alt="CabaHub" className={className + ' w-auto'} />;
}

const SERVICES: [string, string][] = [
  ['/voyages', 'Départs'],
  ['/demander', 'Obtenir un prix livré'],
  ['/services', 'Comment ça marche'],
  ['/fournisseurs', 'Fournisseurs vérifiés'],
  ['/suivi', 'Suivre ma commande'],
];

/**
 * En-tête public façon marketplace B2B (Made-in-China, Amazon) :
 * bandeau utilitaire, grande recherche produits / voyages, menu des catégories et des services.
 */
export async function PublicHeader({ loggedIn }: { loggedIn: boolean }) {
  const { categories } = await publicNav();
  return (
    <header className="sticky top-0 z-30 bg-white shadow-[0_1px_0_rgba(15,35,45,.08)]">
      {/* Bandeau utilitaire */}
      <div className="hidden bg-ink text-xs text-white/75 md:block">
        <div className="mx-auto flex h-8 max-w-7xl items-center justify-between px-4">
          <span>
            Livré en Algérie depuis <b className="text-white">Chine · France · Turquie · et autres</b> par des micro-importateurs vérifiés
          </span>
          <nav className="flex items-center gap-5">
            <Link href="/services" className="hover:text-white">Nos services</Link>
            <Link href="/comment-acheter" className="hover:text-white">Comment acheter</Link>
            <Link href="/inscription?role=importer" className="hover:text-white">Devenir importateur</Link>
          </nav>
        </div>
      </div>

      {/* Logo, recherche, compte */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 md:flex-nowrap md:py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="CabaHub, accueil">
          <Logo className="h-9 md:h-11" />
          <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white">B2B</span>
        </Link>
        <form action="/recherche" role="search" className="order-3 flex w-full overflow-hidden rounded-xl ring-2 ring-brand-600 md:order-none md:mx-2 md:flex-1">
          <label className="sr-only" htmlFor="scope">Rechercher dans</label>
          <select id="scope" name="scope" className="hidden shrink-0 whitespace-nowrap border-0 border-r border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-ink focus:outline-none sm:block">
            <option value="produits">Produits</option>
            <option value="voyages">Voyages</option>
          </select>
          <label className="sr-only" htmlFor="q">Rechercher</label>
          <input id="q" name="q" type="search" placeholder="Que voulez-vous importer ? (ex. magnésium, téléphones, emballages)" className="min-w-0 flex-1 border-0 px-3 py-2.5 text-base focus:outline-none sm:text-sm" />
          <button className="shrink-0 bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 sm:px-6">Rechercher</button>
        </form>
        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
          {loggedIn ? (
            <Link href="/espace" className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-50">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-brand-700" aria-hidden><User className="h-4 w-4" strokeWidth={2} /></span>
              <span className="hidden text-left leading-tight lg:block"><span className="block text-[11px] text-ink-soft">Bonjour</span><span className="text-sm font-semibold">Mon espace</span></span>
            </Link>
          ) : (
            <>
              <Link href="/connexion" className="hidden text-left leading-tight lg:block">
                <span className="block text-[11px] text-ink-soft">Bonjour, identifiez-vous</span>
                <span className="text-sm font-semibold">Connexion</span>
              </Link>
              <Link href="/connexion" className="btn-ghost whitespace-nowrap px-2.5 py-2 text-xs sm:px-4 sm:py-2.5 sm:text-sm lg:hidden">Connexion</Link>
              <Link href="/inscription" className="btn-primary whitespace-nowrap px-3 py-2 text-xs sm:px-4 sm:py-2.5 sm:text-sm">Créer un compte</Link>
            </>
          )}
        </div>
      </div>

      {/* Catégories et services */}
      <nav aria-label="Catégories et services" className="border-t border-slate-200/80">
        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-2 pr-6 text-sm [mask-image:linear-gradient(90deg,#000_92%,transparent)] [scrollbar-width:none] md:px-4 md:[mask-image:none]">
          <details className="group relative hidden shrink-0 md:block">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2.5 font-semibold hover:bg-slate-50">
              <Menu className="h-4 w-4" strokeWidth={2} aria-hidden /> Toutes les catégories
            </summary>
            <div className="absolute left-0 top-full z-40 mt-1 w-72 rounded-xl bg-white p-2 shadow-xl ring-1 ring-slate-200">
              {categories.length === 0 && <p className="p-3 text-ink-soft">Pas encore de catégories : voir tout le catalogue.</p>}
              {categories.map((c) => (
                <Link key={c.name} href={`/produits?categorie=${encodeURIComponent(c.name)}`} className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 hover:bg-slate-50">
                  <span className="flex items-center gap-2"><CategoryIcon category={c.name} />{c.name}</span>
                  <span className="text-xs text-ink-soft">{c.count}</span>
                </Link>
              ))}
              <Link href="/produits" className="mt-1 block rounded-lg px-3 py-2 font-semibold text-brand-700 hover:bg-brand-50">Tout le catalogue →</Link>
            </div>
          </details>
          <Link href="/produits" className="shrink-0 rounded-lg px-3 py-2.5 font-semibold hover:bg-slate-50 md:font-medium">Produits</Link>
          {SERVICES.map(([h, l]) => (
            <Link key={h} href={h} className={`shrink-0 rounded-lg px-3 py-2.5 hover:bg-slate-50 ${h === '/voyages' ? 'font-semibold text-ink' : 'text-ink-soft'}`}>
              {h === '/voyages' && <Plane className="mr-1 inline h-3.5 w-3.5" strokeWidth={2} aria-hidden />}
              {l}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}

export function PublicFooter() {
  const cols: [string, [string, string][]][] = [
    ['Acheter', [['/importer-de-chine-en-algerie', 'Importer de Chine en Algérie'], ['/produits', 'Catalogue produits'], ['/fournisseurs', 'Fournisseurs vérifiés'], ['/demander', 'Demander un prix par lien'], ['/comment-acheter', 'Comment acheter']]],
    ['Expédier', [['/services#transport', 'Transport seul au kilo'], ['/services#achat', 'Achat + transport'], ['/voyages', 'Prochains départs'], ['/marchandises-autorisees', 'Marchandises autorisées']]],
    ['Micro-importateurs', [['/inscription?role=importer', 'Devenir importateur'], ['/connexion', 'Espace importateur']]],
    ['CabaHub', [['/suivi', 'Suivre ma commande'], ['/services', 'Nos services'], ['/confidentialite', 'Confidentialité'], ['/connexion', 'Connexion']]],
  ];
  return (
    <footer className="mt-20 bg-ink text-sm text-white/70">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <div className="inline-block rounded-xl bg-white p-2"><Logo className="h-9" /></div>
          <p className="mt-4 max-w-xs">La marketplace B2B des importations par micro-importateurs vérifiés : transport au kilo et achats à l’étranger, à prix fixes, livrés en Algérie.</p>
        </div>
        {cols.map(([t, links]) => (
          <div key={t}>
            <div className="font-semibold text-white">{t}</div>
            <ul className="mt-3 space-y-2">
              {links.map(([h, l]) => (
                <li key={h + l}><Link href={h} className="hover:text-white">{l}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 py-4 text-xs text-white/50">
          <span>© {new Date().getFullYear()} CabaHub B2B · Algérie</span>
          <span>Paiements directs à l’importateur, preuves enregistrées · Aucun paiement sur le site</span>
        </div>
      </div>
    </footer>
  );
}
