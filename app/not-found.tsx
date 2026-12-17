import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { PublicHeader, PublicFooter } from '@/components/brand';

export default function NotFound() {
  return (
    <div className="bg-canvas">
      <PublicHeader loggedIn={false} />
      <main className="mx-auto max-w-xl px-4 py-16">
        <div className="card space-y-4 p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <SearchX className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-700">Erreur 404</p>
          <h1 className="h1">Page introuvable</h1>
          <p className="text-sm text-ink-soft">
            Ce lien n’existe plus ou a été déplacé. Retournez au catalogue ou consultez les prochains départs.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/" className="btn-primary">Accueil</Link>
            <Link href="/produits" className="btn-secondary">Voir les produits</Link>
            <Link href="/voyages" className="btn-secondary">Voir les départs</Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
