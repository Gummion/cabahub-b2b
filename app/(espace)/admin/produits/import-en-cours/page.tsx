import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Import en cours' };

/** Onglet ouvert par le bouton « Importer dans CabaHub » pendant la lecture de la page du fournisseur. */
export default async function ImportPending() {
  await requireAdmin();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" aria-hidden />
      <h1 className="mt-6 text-xl font-bold">Lecture de la fiche du fournisseur…</h1>
      <p className="muted mt-2">Photos, prix, variantes, caractéristiques et profil du fournisseur sont lus puis traduits. Cet onglet affiche la fiche remplie dans quelques secondes.</p>
      <p className="mt-6 text-xs text-ink-soft">Rien ne se passe ? Revenez sur la page du produit, attendez qu’elle soit complètement chargée, puis cliquez à nouveau sur le bouton.</p>
    </div>
  );
}
