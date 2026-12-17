import Link from 'next/link';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { Flash } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { lookupOrder } from '@/app/actions/track';
import { getUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Suivre ma commande', description: 'Suivez votre commande CabaHub avec votre numéro de commande et votre téléphone, sans compte.' };

export default async function TrackLookup({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const user = await getUser();
  return (
    <div className="bg-canvas">
      <PublicHeader loggedIn={!!user} />
      <main className="mx-auto max-w-lg px-4 py-10">
        <div className="card p-6 sm:p-8">
          <h1 className="h1">Suivre ma commande</h1>
          <p className="muted mt-2">Sans compte : entrez le numéro de votre commande et le téléphone utilisé pour commander.</p>
          <div className="mt-4"><Flash sp={sp} /></div>
          <form action={lookupOrder} className="mt-5 space-y-4">
            <label className="block">
              <span className="label">Numéro de commande</span>
              <input name="number" required defaultValue={sp.n ?? ''} autoCapitalize="characters" autoComplete="off" placeholder="CB-00012" className="input font-mono uppercase" />
              <span className="hint">Il figure sur la page de confirmation et dans le message WhatsApp de CabaHub.</span>
            </label>
            <label className="block">
              <span className="label">Téléphone utilisé pour commander</span>
              <input name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="0555 12 34 56" className="input" />
            </label>
            <SubmitButton className="btn-primary w-full py-3" pendingText="Recherche…">Voir ma commande</SubmitButton>
          </form>
          <div className="mt-6 border-t border-slate-200 pt-4 text-sm text-ink-soft">
            Vous avez un compte ? <Link href="/connexion" className="link">Connectez-vous</Link> pour voir toutes vos commandes, envoyer vos preuves de paiement et discuter avec CabaHub.
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
