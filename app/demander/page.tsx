import Link from 'next/link';
import { createProductRequest } from '@/app/actions/catalog';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { Flash } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { getUser } from '@/lib/auth';
import { WILAYAS } from '@/lib/wilayas';

export const metadata = {
  title: 'Devis : envoyez un lien Alibaba, 1688 ou une photo, prix livré en Algérie',
  description: 'Vous avez trouvé un produit en Chine ? Envoyez le lien, une photo ou la référence : CabaHub vérifie le fournisseur et vous donne le prix tout compris livré en Algérie, gratuitement.',
  alternates: { canonical: '/demander' },
};

export default async function RequestProduct({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await getUser();
  return (
    <div className="min-h-screen bg-canvas">
      <PublicHeader loggedIn={!!(await getUser())} />
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10 lg:grid-cols-[1fr_420px]">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Vous ne cherchez plus, nous trouvons</span>
          <h1 className="h1 mt-1">Envoyez-nous le lien du produit</h1>
          <p className="muted mt-3">Made-in-China, Alibaba, 1688, AliExpress ou n’importe quel site, ou même une simple photo.</p>
          <ol className="mt-6 space-y-4">
            {[
              ['Vous envoyez le lien', 'Avec la quantité voulue. Cela prend 30 secondes.'],
              ['CabaHub vérifie le fournisseur', 'Licence, prix, minimum de commande, documents, livraison à notre importateur.'],
              ['Vous recevez le prix tout compris sur WhatsApp', 'Une page produit à votre nom : prix livré en Algérie, date de livraison, paiement en 2 fois.'],
              ['Vous commandez en 1 clic', 'L’importateur achète sur place et vous ramène la marchandise.'],
            ].map(([a, b], i) => (
              <li key={a} className="flex gap-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                <div><div className="font-semibold">{a}</div><div className="muted">{b}</div></div>
              </li>
            ))}
          </ol>
          <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            CabaHub refuse les fournisseurs douteux et les{' '}
            <Link href="/marchandises-autorisees" className="font-semibold underline hover:text-amber-950">
              produits interdits à l’importation
            </Link>
            . Vous ne payez rien tant que vous n’avez pas validé le prix.
          </p>
        </div>
        <div className="card p-6">
          <Flash sp={sp} />
          <form action={createProductRequest} className="space-y-3">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
            <label className="block"><span className="label">Lien du produit</span><input name="url" type="url" className="input" placeholder="https://…" /></label>
            <label className="block"><span className="label">Ou décrivez le produit</span><input name="title" className="input" placeholder="Ex. taurate de magnésium 98 % en sachets de 1 kg" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="label">Quantité</span><input name="quantity" className="input" placeholder="20 kg" /></label>
              <label className="block"><span className="label">Budget (facultatif)</span><input name="budget" className="input" placeholder="100 000 DA" /></label>
            </div>
            <label className="block"><span className="label">Photo ou capture (facultatif)</span><input type="file" name="photo" accept="image/*" className="input" /></label>
            <label className="block"><span className="label">Précisions</span><textarea name="notes" rows={2} className="input" placeholder="Couleur, taille, étiquetage…" /></label>
            <label className="block"><span className="label">Nom et prénom</span><input name="name" required defaultValue={u?.full_name || u?.company || ''} className="input" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="label">Téléphone WhatsApp</span><input name="phone" required type="tel" defaultValue={(u?.phone ?? '').replace('+213', '0')} className="input" placeholder="0555 12 34 56" /></label>
              <label className="block"><span className="label">Wilaya</span>
                <select name="wilaya" className="input" defaultValue=""><option value="">Choisir…</option>{WILAYAS.map((w) => <option key={w}>{w}</option>)}</select>
              </label>
            </div>
            <SubmitButton className="btn-primary w-full py-3" pendingText="Envoi…">Recevoir mon prix tout compris</SubmitButton>
          </form>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
