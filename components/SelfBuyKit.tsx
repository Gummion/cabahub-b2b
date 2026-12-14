import { CopyBox } from '@/components/CopyBox';
import { supplierMessage } from '@/lib/selfbuy';

/** Kit d’achat du client qui achète lui-même : étapes, fournisseur, message prêt à envoyer, adresse de livraison en Chine. */
export function SelfBuyKit({
  orderNumber,
  confirmed,
  supplier,
  product,
  qty,
  unit,
  options,
  address,
  hasProforma,
  hasProof,
}: {
  orderNumber: string;
  confirmed: boolean;
  supplier: { name?: string | null; contact?: string | null; store?: string | null; payment?: string | null } | null;
  product: { title: string; url?: string | null };
  qty: number;
  unit: string;
  options?: string;
  address?: string | null;
  hasProforma: boolean;
  hasProof: boolean;
}) {
  const msg = supplierMessage({ orderNumber, title: product.title, qty, unit, options, url: product.url, address });
  const steps: [boolean, string, string][] = [
    [confirmed, 'Commande confirmée par CabaHub', 'Après notre appel WhatsApp, le fournisseur et l’adresse de livraison s’affichent ici.'],
    [hasProforma, 'Demandez la facture pro forma au fournisseur', 'Envoyez-lui le message ci-dessous. Déposez sa facture dans les pièces jointes : nous la vérifions.'],
    [hasProof, 'Payez le fournisseur et déposez la preuve', 'Carte internationale, Alipay ou virement, au nom de la société de la facture uniquement.'],
    [false, 'Le fournisseur livre l’importateur CabaHub', 'À l’adresse ci-dessous, avec le code de la commande sur chaque carton.'],
    [false, 'Vous recevez en Algérie', 'Contre votre code à 4 chiffres. Vous payez alors le transport et le service.'],
  ];
  return (
    <div className="space-y-5 rounded-2xl bg-brand-50/60 p-5 ring-1 ring-brand-200">
      <div>
        <div className="text-xs font-bold uppercase tracking-wide text-brand-600">Vous achetez vous-même</div>
        <h3 className="text-lg font-bold">Votre kit d’achat</h3>
      </div>
      <ol className="space-y-2">
        {steps.map(([done, t, x], i) => (
          <li key={t} className="flex gap-3">
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? 'bg-emerald-600 text-white' : 'bg-white text-ink-soft ring-1 ring-slate-300'}`}>{done ? '✓' : i + 1}</span>
            <div className="text-sm"><div className="font-semibold">{t}</div><div className="text-ink-soft">{x}</div></div>
          </li>
        ))}
      </ol>
      {!confirmed ? (
        <p className="rounded-lg bg-white p-3 text-sm ring-1 ring-slate-200">
          CabaHub vous appelle pour confirmer la commande. Ensuite, vous trouverez ici le contact du fournisseur, le lien du produit, un message prêt à envoyer et l’adresse de livraison.
        </p>
      ) : (
        <>
          <div className="grid gap-3 rounded-xl bg-white p-4 text-sm ring-1 ring-slate-200 sm:grid-cols-2">
            <div><div className="text-xs font-semibold uppercase text-ink-soft">Fournisseur</div><div className="font-semibold">{supplier?.name ?? 'Communiqué par CabaHub'}</div></div>
            <div><div className="text-xs font-semibold uppercase text-ink-soft">Contact</div><div className="font-semibold">{supplier?.contact || 'Via le lien de la boutique'}</div></div>
            {product.url && <div className="sm:col-span-2"><div className="text-xs font-semibold uppercase text-ink-soft">Fiche du produit chez le fournisseur</div><a href={product.url} target="_blank" rel="noopener noreferrer" className="link break-all">{product.url}</a></div>}
            {supplier?.store && <div className="sm:col-span-2"><div className="text-xs font-semibold uppercase text-ink-soft">Boutique (bouton « Contacter » ou « Discuter »)</div><a href={supplier.store} target="_blank" rel="noopener noreferrer" className="link break-all">{supplier.store}</a></div>}
            {supplier?.payment && <div className="sm:col-span-2"><div className="text-xs font-semibold uppercase text-ink-soft">Paiements acceptés par le fournisseur</div><div>{supplier.payment}</div></div>}
          </div>
          <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
            <div className="text-xs font-semibold uppercase text-ink-soft">Adresse de livraison en Chine (importateur CabaHub)</div>
            {address ? (
              <CopyBox label="À donner au fournisseur" text={`${address}\nMark: CABAHUB ${orderNumber}`} rows={4} />
            ) : (
              <p className="mt-1 text-sm">L’importateur l’indique dès qu’il a son lieu de réception. Elle s’affichera ici, et CabaHub vous la transmet aussi sur WhatsApp.</p>
            )}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <CopyBox label="Message au fournisseur (anglais)" text={msg.en} rows={12} />
            <CopyBox label="Message au fournisseur (chinois)" text={msg.zh} rows={12} />
          </div>
          <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <b>Avant de payer :</b> payez uniquement la société écrite sur la facture pro forma (jamais un compte personnel), gardez la preuve de paiement, et
            demandez-nous de vérifier la facture en cas de doute. Sur Alibaba et Made-in-China, préférez le paiement sécurisé de la plateforme quand il est proposé.
          </div>
        </>
      )}
    </div>
  );
}
