import Link from 'next/link';
import { breadcrumbLd, faqLd, JsonLd } from '@/lib/seo';
import { CreditCard, FileCheck2, Globe, Handshake, type LucideIcon } from 'lucide-react';
import { BuyModes } from '@/components/BuyModes';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { getUser } from '@/lib/auth';
import { getSettings } from '@/lib/pricing';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Comment acheter en Chine depuis l’Algérie (Alibaba, 1688) : le guide',
  alternates: { canonical: '/comment-acheter' },
  description: 'Deux façons d’acheter avec CabaHub : CabaHub achète pour vous (acompte puis solde à la livraison) ou vous achetez vous-même et nous ramenons la marchandise.',
};

const HELP: [LucideIcon, string, string][] = [
  [Handshake, 'Négocier pour vous', 'Nous discutons le prix, le minimum et l’emballage avec le fournisseur, en anglais ou en chinois.'],
  [FileCheck2, 'Vérifier la facture pro forma', 'Envoyez-la avant de payer : nous contrôlons la société, le montant, le compte bancaire et les conditions.'],
  [Globe, 'Traduire et écrire au fournisseur', 'Message prêt à envoyer en anglais et en chinois, ou nous écrivons à votre place.'],
  [CreditCard, 'Vous aider à payer', 'Pas de carte internationale ? Passez à « CabaHub achète pour moi » à tout moment avant l’achat : vous payez en dinars.'],
];

const FAQ: [string, string][] = [
  ['Est-ce que je paie sur le site ?', 'Non. Vous payez l’importateur (CCP, BaridiMob, virement) et vous déposez le reçu sur CabaHub. Si vous achetez vous-même, vous payez le fournisseur directement.'],
  ['Le prix peut-il changer ?', 'Le prix CabaHub est figé à la commande. Seul le transport suit le poids réel pesé au départ : si l’écart dépasse l’estimation, on vous demande votre accord. Si vous achetez vous-même, le prix du fournisseur est celui que vous négociez avec lui.'],
  ['Et si la marchandise n’est pas conforme ?', 'L’importateur contrôle et envoie des photos avant le départ. S’il manque quelque chose, vous choisissez : remplacement, ou remboursement de ce qui n’a pas été acheté.'],
  ['Comment le fournisseur sait-il où livrer ?', 'Quand vous achetez vous-même, votre commande affiche l’adresse de réception en Chine et le code à écrire sur le colis. Il suffit de les transmettre au fournisseur.'],
  ['Puis-je changer de façon d’acheter ?', 'Oui, tant que rien n’a été payé au fournisseur. Demandez-le depuis votre commande ou sur WhatsApp.'],
];

export default async function HowToBuy() {
  const [user, s] = await Promise.all([getUser(), getSettings()]);
  const pct = s.advance_pct ?? 70;
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader loggedIn={!!user} />
      <JsonLd data={faqLd(FAQ)} />
      <JsonLd data={breadcrumbLd([['Accueil', '/'], ['Comment acheter', '/comment-acheter']])} />
      <section className="text-white" style={{ background: 'linear-gradient(135deg, #1463f3 0%, #0b3a9e 70%, #081f5c 100%)' }}>
        <div className="mx-auto max-w-5xl px-4 py-12">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Guide de l’acheteur</span>
          <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">Acheter en Chine depuis l’Algérie, simplement</h1>
          <p className="mt-3 max-w-2xl text-white/85">
            Deux façons de faire : CabaHub achète pour vous, ou vous achetez vous-même et nous ramenons la marchandise. Dans les deux cas, un importateur vérifié
            contrôle votre commande et vous la remet en main propre.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/produits" className="rounded-xl bg-white px-5 py-3 font-semibold text-brand-700">Voir les produits</Link>
            <Link href="/demander" className="rounded-xl bg-white/15 px-5 py-3 font-semibold ring-1 ring-white/40">Envoyer un lien produit</Link>
          </div>
        </div>
      </section>
      <main className="mx-auto max-w-5xl space-y-10 px-4 py-10">
        <section>
          <h2 className="h2">Les deux façons d’acheter</h2>
          <div className="mt-4"><BuyModes advancePct={pct} /></div>
        </section>
        <section className="card p-6">
          <h2 className="h2">Le paiement quand CabaHub achète pour vous</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-brand-50 p-4 ring-1 ring-brand-200"><div className="text-3xl font-extrabold text-brand-700">{pct} %</div><div className="font-semibold">Acompte avant l’achat</div><p className="text-sm text-ink-soft">Versé à l’importateur après l’appel de confirmation. Il lui permet de payer le fournisseur.</p></div>
            <div className="rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200"><div className="text-3xl font-extrabold text-emerald-700">{100 - pct} %</div><div className="font-semibold">Solde à la livraison</div><p className="text-sm text-ink-soft">Payé quand vous recevez votre commande en Algérie, contre votre code à 4 chiffres.</p></div>
          </div>
        </section>
        <section>
          <h2 className="h2">Vous achetez vous-même ? CabaHub vous aide</h2>
          <p className="muted mt-1">Depuis votre commande, un bouton « Demander l’aide de CabaHub » : réponse sur WhatsApp.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HELP.map(([Icon, t, x]) => (
              <div key={t} className="card p-5"><div className="text-brand-600" aria-hidden><Icon className="h-6 w-6" strokeWidth={1.85} /></div><div className="mt-2 font-semibold">{t}</div><p className="mt-1 text-sm text-ink-soft">{x}</p></div>
            ))}
          </div>
        </section>
        <section className="card p-6">
          <h2 className="h2">Questions fréquentes</h2>
          <div className="mt-3 divide-y divide-slate-200">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-3">
                <summary className="cursor-pointer list-none font-semibold"><span className="mr-2 text-brand-600 group-open:hidden">+</span><span className="mr-2 hidden text-brand-600 group-open:inline">−</span>{q}</summary>
                <p className="muted mt-2">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
