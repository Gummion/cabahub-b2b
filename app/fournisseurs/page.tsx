import { PublicFooter, PublicHeader } from '@/components/brand';
import { SupplierShowcaseCard } from '@/components/SupplierShowcaseCard';
import { getUser } from '@/lib/auth';
import { publicSuppliers } from '@/lib/catalog';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Fournisseurs chinois vérifiés pour l’Algérie',
  description: 'Fournisseurs de Chine contrôlés par CabaHub (audit, ancienneté, avis) : achetez en gros en toute confiance, livré en Algérie.',
  alternates: { canonical: '/fournisseurs' },
};

export default async function Suppliers() {
  const [user, sups] = await Promise.all([getUser(), publicSuppliers()]);
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader loggedIn={!!user} />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Sélectionnés et évalués par CabaHub</span>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Nos fournisseurs vérifiés</h1>
        <p className="muted mt-2 max-w-2xl">
          Nous vérifions chaque fournisseur avant de le proposer : licence, qualité, documents, délais. Après chaque commande, nos importateurs
          l’évaluent. Leur identité reste confidentielle : vous commandez toujours via CabaHub.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{sups.map((s) => <SupplierShowcaseCard key={s.id} s={s} />)}</div>
        {sups.length === 0 && <div className="card mt-6 p-8 text-center muted">Les premiers fournisseurs arrivent bientôt.</div>}
      </main>
      <PublicFooter />
    </div>
  );
}
