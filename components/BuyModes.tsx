import { Banknote, ClipboardList, Handshake, Package, PhoneCall, SearchCheck, ShoppingCart, type LucideIcon } from 'lucide-react';

/** Explication des deux façons d’acheter (page produit et page « Comment acheter »). Composant serveur, sans état. */

type Step = [LucideIcon, string, string];

export function buySteps(advancePct: number): { cabahub: Step[]; self: Step[] } {
  const rest = 100 - advancePct;
  return {
    cabahub: [
      [ClipboardList, 'Vous commandez', 'En 1 minute, sans compte. Le prix tout compris s’affiche et il est figé.'],
      [PhoneCall, 'CabaHub vous appelle', 'Sur WhatsApp, sous 24 h : nous confirmons le produit, la quantité, les options et la date.'],
      [Banknote, `Vous versez ${advancePct} %`, 'À l’importateur, en dinars (CCP, BaridiMob, virement). Vous déposez le reçu sur CabaHub, l’importateur le confirme.'],
      [ShoppingCart, 'L’importateur achète pour vous', 'Il paie le fournisseur, contrôle la marchandise et vous envoie photos et ticket avant le départ.'],
      [Package, `Livraison et solde de ${rest} %`, 'Vous recevez en Algérie contre votre code à 4 chiffres et payez le solde à ce moment-là.'],
    ],
    self: [
      [ClipboardList, 'Vous commandez', 'Choisissez « J’achète moi-même ». Vous ne réservez que le transport.'],
      [PhoneCall, 'CabaHub confirme et vous équipe', 'Après l’appel WhatsApp, votre espace commande affiche le contact du fournisseur, un message prêt à envoyer (anglais et chinois) et l’adresse de livraison en Chine.'],
      [Handshake, 'Vous négociez et payez le fournisseur', 'Par carte internationale, Alipay ou virement. Envoyez-nous la facture pro forma : nous la vérifions avant que vous payiez.'],
      [SearchCheck, 'L’importateur réceptionne et contrôle', 'Le fournisseur livre l’importateur CabaHub en Chine. Il vérifie le colis, le pèse et vous envoie les photos.'],
      [Package, 'Livraison, vous payez le transport', 'Vous recevez en Algérie contre votre code et payez seulement le transport et le service CabaHub.'],
    ],
  };
}

export function BuyModes({ advancePct = 70, compact = false }: { advancePct?: number; compact?: boolean }) {
  const s = buySteps(advancePct);
  const rows: [string, string, string][] = [
    ['Qui négocie avec le fournisseur ?', 'CabaHub et l’importateur', 'Vous (CabaHub peut le faire pour vous)'],
    ['Qui paie le fournisseur ?', 'L’importateur, avec votre acompte', 'Vous, directement'],
    ['Ce que vous payez à CabaHub', `Tout compris : ${advancePct} % avant l’achat, ${100 - advancePct} % à la livraison`, 'Transport + service, à la livraison'],
    ['Besoin d’une carte internationale ?', 'Non, vous payez en dinars', 'Oui (ou Alipay, virement)'],
    ['Contrôle de la marchandise', 'Oui, avant l’achat et avant le départ', 'Oui, à la réception chez l’importateur'],
    ['Idéal pour', 'Commander simplement, sans risque de paiement à l’étranger', 'Les acheteurs qui ont déjà un compte ou un fournisseur habituel'],
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {([['cabahub', 'CabaHub achète pour moi', 'Le plus simple, recommandé', s.cabahub], ['self', 'J’achète moi-même depuis l’Algérie', 'Vous gardez la main sur l’achat', s.self]] as const).map(([k, t, sub, steps]) => (
          <div key={k} className={`rounded-2xl p-5 ring-1 ${k === 'cabahub' ? 'bg-brand-50/60 ring-brand-200' : 'bg-white ring-slate-200'}`}>
            <div className="text-xs font-bold uppercase tracking-wide text-brand-600">{sub}</div>
            <h3 className="mt-1 text-lg font-bold">{t}</h3>
            <ol className="mt-4 space-y-3">
              {steps.map(([Icon, a, b], i) => (
                <li key={a} className="flex gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-brand-700 shadow-sm ring-1 ring-slate-200" aria-hidden><Icon className="h-4 w-4" strokeWidth={1.85} /></span>
                  <div>
                    <div className="text-sm font-semibold"><span className="text-ink-soft">{i + 1}.</span> {a}</div>
                    {!compact && <div className="text-sm text-ink-soft">{b}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <div className="space-y-2 sm:hidden">
        {rows.map(([q, a, b]) => (
          <div key={q} className="rounded-xl bg-white p-3 text-sm ring-1 ring-slate-200">
            <div className="font-semibold">{q}</div>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-brand-50 p-2"><div className="text-[10px] font-bold uppercase tracking-wide text-brand-700">CabaHub achète</div><div className="mt-0.5">{a}</div></div>
              <div className="rounded-lg bg-slate-50 p-2"><div className="text-[10px] font-bold uppercase tracking-wide text-ink-soft">J’achète moi-même</div><div className="mt-0.5">{b}</div></div>
            </div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-2xl ring-1 ring-slate-200 sm:block">
        <table className="w-full min-w-[560px] bg-white text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-ink-soft">
            <tr><th className="px-4 py-2"></th><th className="px-4 py-2">CabaHub achète pour moi</th><th className="px-4 py-2">J’achète moi-même</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(([q, a, b]) => (
              <tr key={q}><th className="px-4 py-2 text-left font-medium text-ink-soft">{q}</th><td className="px-4 py-2">{a}</td><td className="px-4 py-2">{b}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-ink-soft">
        Dans les deux cas, vous ne payez jamais sur le site : les paiements se font à l’importateur, avec reçu enregistré sur votre commande. Vous pouvez demander l’aide de
        CabaHub à tout moment depuis votre commande (négociation, vérification de la facture, traduction, paiement).
      </p>
    </div>
  );
}
