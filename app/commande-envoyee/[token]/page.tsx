import Link from 'next/link';
import { TrackEvent } from '@/components/MetaPixel';
import { notFound } from 'next/navigation';
import { setGuestPassword } from '@/app/actions/orders';
import { Logo } from '@/components/brand';
import { Flash } from '@/components/ui';
import { getUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { d, n, ORDER_TYPES } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Commande envoyée', robots: { index: false } };

export default async function OrderSent({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const o = await one(
    `SELECT o.id, o.number, o.type, o.client_id, o.total_client_da, o.est_weight_kg, o.guest_name, o.product_id, o.trip_id, o.advance_pct, r.origin_city, r.dest_city, t.depart_date
     FROM orders o JOIN routes r ON r.id = o.route_id LEFT JOIN trips t ON t.id = o.trip_id WHERE o.public_token = $1`,
    [token],
  );
  if (!o) notFound();
  const u = await getUser();
  const canSetPw = !!u && u.password_unset && u.id === o.client_id;
  return (
    <div className="min-h-screen bg-slate-50">
      <TrackEvent
        name="Purchase"
        eventId={`order-${o.id}`}
        onceKey={`order-${o.id}`}
        viaServer={false}
        params={{ content_ids: [o.product_id ? `P-${o.product_id}` : o.trip_id ? `V-${o.trip_id}` : `T-${o.type}`], content_type: 'product', value: Math.round(Number(o.total_client_da ?? 0)), currency: 'DZD', order_id: o.number }}
      />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-xl items-center px-4 py-3">
          <Link href="/"><Logo className="h-10" /></Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-5 px-4 py-8">
        <div className="card p-6 text-center sm:p-8">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-3xl text-emerald-700">✓</div>
          <h1 className="h1 mt-4">Merci {o.guest_name ?? ''}, commande reçue !</h1>
          <p className="muted mt-2">CabaHub vous appelle très vite pour la confirmer. Gardez votre téléphone à portée de main.</p>
          <div className="mt-6 rounded-xl bg-slate-50 p-4 text-left text-sm ring-1 ring-slate-200">
            <div className="flex justify-between"><span className="text-ink-soft">Numéro</span><b>{o.number}</b></div>
            <div className="flex justify-between"><span className="text-ink-soft">Voyage</span><span>{o.origin_city} → {o.dest_city}{o.depart_date ? `, ${d(o.depart_date)}` : ''}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Type</span><span>{ORDER_TYPES[o.type]}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Poids estimé</span><span>{n(o.est_weight_kg)} kg</span></div>
            <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><span>Total estimé</span><span className="text-brand-600">{n(o.total_client_da)} DA</span></div>
          </div>
          <div className="mt-5 rounded-xl bg-brand-50 p-4 text-left text-sm ring-1 ring-brand-200">
            <div className="font-semibold">Et maintenant ?</div>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {o.type === 'buy_paid' ? (
                <>
                  <li>CabaHub vous appelle sur WhatsApp pour confirmer.</li>
                  <li>Votre espace affiche alors votre <b>kit d’achat</b> : contact du fournisseur, lien du produit, message prêt à envoyer (anglais et chinois) et adresse de livraison en Chine.</li>
                  <li>Vous négociez et payez le fournisseur. Besoin d’aide ? Un bouton vous permet de demander à CabaHub de négocier, vérifier la facture ou reprendre l’achat.</li>
                  <li>À la livraison en Algérie, vous payez seulement le transport et le service.</li>
                </>
              ) : o.type === 'buy_advance' ? (
                <>
                  <li>CabaHub vous appelle sur WhatsApp pour confirmer le produit, la quantité et la date.</li>
                  <li>Vous versez l’acompte de {Number(o.advance_pct ?? 70)} % à l’importateur et déposez le reçu.</li>
                  <li>L’importateur achète, contrôle et vous envoie les photos.</li>
                  <li>À la livraison en Algérie, vous payez le solde de {100 - Number(o.advance_pct ?? 70)} %.</li>
                </>
              ) : (
                <>
                  <li>CabaHub vous appelle sur WhatsApp pour confirmer.</li>
                  <li>Vous suivez chaque étape avec le lien ci-dessous.</li>
                </>
              )}
            </ol>
          </div>
          <Link href={`/suivi/${token}`} className="btn-secondary mt-5 w-full">Suivre ma commande</Link>
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-left text-sm ring-1 ring-amber-200">
            <b>Notez votre code de suivi : {o.number}</b>
            <p className="mt-1 text-ink-soft">Pour suivre votre commande plus tard sans compte, ouvrez <b>cabahub2b.com/suivi</b> et saisissez ce numéro avec votre téléphone.</p>
          </div>
        </div>

        {canSetPw ? (
          <div className="card p-6">
            <h2 className="h2">Choisissez un mot de passe</h2>
            <p className="muted mt-1">Pour envoyer vos preuves de paiement, discuter avec CabaHub, {o.type === 'buy_paid' ? 'voir votre kit d’achat, ' : ''}demander de l’aide et retrouver vos commandes. Votre identifiant est votre numéro de téléphone.</p>
            <div className="mt-4">
              <Flash sp={sp} />
              <form action={setGuestPassword} className="space-y-3">
                <input type="hidden" name="token" value={token} />
                <input name="new_password" type="password" minLength={8} required className="input" placeholder="Mot de passe (8 caractères minimum)" autoComplete="new-password" />
                <input name="confirm_password" type="password" minLength={8} required className="input" placeholder="Confirmez le mot de passe" autoComplete="new-password" />
                <button className="btn-primary w-full py-3">Activer mon espace client</button>
              </form>
            </div>
          </div>
        ) : (
          <div className="card p-6 text-center">
            <p className="muted">Vous avez déjà un compte CabaHub avec ce numéro : la commande y a été ajoutée.</p>
            <Link href="/connexion" className="btn-primary mt-4">Me connecter</Link>
          </div>
        )}
      </main>
    </div>
  );
}
