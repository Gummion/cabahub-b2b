import Link from 'next/link';
import { getUser } from '@/lib/auth';
import { PublicHeader, PublicFooter } from '@/components/brand';
import { ProductCard } from '@/components/ProductCard';
import { catalogCards } from '@/lib/catalog';
import { qp } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Produits à commander depuis la Chine',
  description: 'Produits sélectionnés par CabaHub chez des fournisseurs vérifiés : prix tout compris livré en Algérie, date de livraison connue, paiement en 2 fois.',
};

export default async function Catalog({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const cat = sp.categorie ?? '';
  const [cards, cats] = await Promise.all([
    catalogCards(cat ? 'p.category = $1' : 'TRUE', cat ? [cat] : []),
    qp(`SELECT category, COUNT(*)::int AS c FROM products WHERE status = 'published' AND category IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`),
  ]);
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader loggedIn={!!(await getUser())} />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Sélectionnés et vérifiés par CabaHub</span>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">Produits à commander</h1>
        <p className="muted mt-2 max-w-2xl">
          Prix tout compris livré en Algérie, date de livraison connue, fournisseur évalué par notre équipe. Vous commandez en 1 minute, nous
          nous occupons du reste avec l’importateur.
        </p>
        {cats.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2 text-sm">
            <Link href="/produits" className={`rounded-full px-3 py-1 ring-1 ${!cat ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-slate-200'}`}>Tout</Link>
            {cats.map((c) => (
              <Link key={c.category} href={`/produits?categorie=${encodeURIComponent(c.category)}`} className={`rounded-full px-3 py-1 ring-1 ${cat === c.category ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-slate-200'}`}>
                {c.category} <span className="opacity-70">({c.c})</span>
              </Link>
            ))}
          </div>
        )}
        {cards.length === 0 ? (
          <div className="card mt-8 p-8 text-center muted">Les premiers produits arrivent bientôt.</div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map((c) => <ProductCard key={c.slug} p={c} />)}</div>
        )}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl bg-white p-6 ring-1 ring-slate-200 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold">Vous avez vu un produit ailleurs ?</h2>
            <p className="muted">Envoyez-nous le lien Made-in-China, Alibaba, 1688 ou une photo : nous vérifions le fournisseur et vous donnons le prix tout compris.</p>
          </div>
          <Link href="/demander" className="btn-primary shrink-0">Envoyer un lien</Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
