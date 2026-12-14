import Link from 'next/link';

export function Logo({ className = 'h-9' }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.svg" alt="CabaHub" className={className + ' w-auto'} />;
}

export function PublicHeader({ loggedIn }: { loggedIn: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <Logo className="h-9 sm:h-11" />
          <span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white">B2B</span>
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href="/voyages" className="btn-ghost hidden sm:inline-flex">Voyages</Link>
          <Link href="/produits" className="btn-ghost hidden sm:inline-flex">Produits</Link>
          <Link href="/comment-acheter" className="btn-ghost hidden sm:inline-flex">Comment acheter</Link>
          {loggedIn ? (
            <Link href="/espace" className="btn-primary">Mon espace</Link>
          ) : (
            <>
              <Link href="/connexion" className="btn-ghost">Connexion</Link>
              <Link href="/inscription" className="btn-primary">S’inscrire</Link>
            </>
          )}
        </nav>
      </div>
      <nav aria-label="Navigation" className="flex gap-1 overflow-x-auto border-t border-slate-200/70 px-3 py-1.5 text-sm font-semibold sm:hidden [scrollbar-width:none]">
        {[
          ['/produits', 'Produits'],
          ['/voyages', 'Voyages'],
          ['/comment-acheter', 'Comment acheter'],
          ['/demander', 'Envoyer un lien'],
        ].map(([h, l]) => (
          <Link key={h} href={h} className="shrink-0 rounded-lg px-3 py-2 text-ink-soft active:bg-slate-100">{l}</Link>
        ))}
      </nav>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Logo className="h-7" />
          <span>Transport au kilo et achats à l’étranger, à prix fixes.</span>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:justify-end sm:gap-x-4">
          <Link href="/voyages" className="hover:text-ink">Voyages</Link>
          <Link href="/produits" className="hover:text-ink">Produits</Link>
          <Link href="/comment-acheter" className="hover:text-ink">Comment acheter</Link>
          <Link href="/confidentialite" className="hover:text-ink">Confidentialité</Link>
          <Link href="/demander" className="hover:text-ink">Envoyer un lien produit</Link>
          <Link href="/fournisseurs" className="hover:text-ink">Fournisseurs vérifiés</Link>
          <Link href="/inscription?role=importer" className="hover:text-ink">Devenir importateur</Link>
          <Link href="/connexion" className="hover:text-ink">Connexion</Link>
        </div>
      </div>
    </footer>
  );
}
