import Link from 'next/link';
import { getUser } from '@/lib/auth';
import { PublicHeader } from '@/components/brand';

export const metadata = { title: 'Demande envoyée', robots: { index: false } };

export default async function Thanks() {
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader loggedIn={!!(await getUser())} />
      <main className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-8 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-3xl text-emerald-700">✓</div>
          <h1 className="h1 mt-4">Demande bien reçue</h1>
          <p className="muted mt-2">Notre équipe vérifie le fournisseur et vous envoie le prix tout compris sur WhatsApp, en général sous 24 h.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/produits" className="btn-primary">Voir les produits disponibles</Link>
            <Link href="/demander" className="btn-secondary">Envoyer un autre lien</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
