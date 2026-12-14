import { saveSupplier } from '@/app/actions/catalog';
import { PAY_METHODS, PLATFORMS, TRUST } from '@/lib/catalog';

type S = Record<string, any> | null;

export function SupplierForm({ s }: { s: S }) {
  const v = (k: string) => (s?.[k] ?? '') as string;
  const chk = (k: string) => !!s?.[k];
  const pm: string[] = s?.payment_methods ?? [];
  return (
    <form action={saveSupplier} className="space-y-6">
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="label">Nom de la société (comme sur la licence)</span><input name="name" required defaultValue={v('name')} className="input" /></label>
        <label className="block"><span className="label">Plateforme</span>
          <select name="platform" defaultValue={v('platform') || 'made-in-china'} className="input">{Object.entries(PLATFORMS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="block"><span className="label">Boutique sur la plateforme (lien)</span><input name="store_url" type="url" defaultValue={v('store_url')} className="input" placeholder="https://…" /></label>
        <label className="block"><span className="label">Type</span>
          <select name="kind" defaultValue={v('kind') || 'usine'} className="input"><option value="usine">Usine / fabricant</option><option value="negoce">Société de négoce</option><option value="grossiste">Grossiste / marché</option></select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Ville</span><input name="city" defaultValue={v('city')} className="input" placeholder="Guangzhou" /></label>
          <label className="block"><span className="label">Pays</span><input name="country" defaultValue={v('country') || 'Chine'} className="input" /></label>
        </div>
        <label className="block sm:col-span-2"><span className="label">Adresse</span><input name="address" defaultValue={v('address')} className="input" /><span className="hint">Jamais montrée aux clients.</span></label>
        <label className="block"><span className="label">Interlocuteur</span><input name="contact_name" defaultValue={v('contact_name')} className="input" placeholder="Markin, Mia…" /></label>
        <label className="block"><span className="label">Contact (WhatsApp, WeChat, e-mail)</span><input name="contact" defaultValue={v('contact')} className="input" /><span className="hint">Jamais montré aux clients. Visible par l’importateur après acceptation.</span></label>
      </div>

      <fieldset className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
        <legend className="px-1 text-sm font-semibold">Paiement</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(PAY_METHODS).map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name="payment_methods" value={k} defaultChecked={pm.includes(k)} /> {l}</label>
          ))}
        </div>
        <label className="mt-3 block max-w-xs"><span className="label">Frais carte / Alipay (%)</span><input name="card_fee_pct" inputMode="decimal" defaultValue={s?.card_fee_pct ?? 3} className="input" /></label>
      </fieldset>

      <fieldset className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
        <legend className="px-1 text-sm font-semibold">Livraison et documents</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            ['hotel_delivery', 'Livre à l’hôtel de l’agent'],
            ['hotel_delivery_free', 'Livraison à l’hôtel gratuite'],
            ['pickup_possible', 'Retrait possible à l’usine'],
            ['custom_labels', 'Emballage et étiquettes personnalisés'],
            ['docs_proforma', 'Facture pro forma tamponnée'],
            ['docs_invoice', 'Facture et liste de colisage au nom de l’agent'],
            ['docs_lab', 'Analyses de laboratoire (COA, tests)'],
            ['license_checked', 'Licence d’entreprise vérifiée par CabaHub'],
          ].map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={k} defaultChecked={chk(k)} /> {l}</label>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="label">Délai de livraison à l’hôtel (jours)</span><input name="hotel_delivery_days" inputMode="numeric" defaultValue={s?.hotel_delivery_days ?? ''} className="input" placeholder="3" /></label>
          <label className="block"><span className="label">Minimum de commande (note)</span><input name="moq_note" defaultValue={v('moq_note')} className="input" placeholder="1 kg par produit" /></label>
        </div>
      </fieldset>

      <fieldset className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
        <legend className="px-1 text-sm font-semibold">Crédibilité</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(TRUST).map(([k, t]) => (
            <label key={k} className="flex items-start gap-2 rounded-lg bg-white p-3 text-sm ring-1 ring-slate-200">
              <input type="radio" name="trust_level" value={k} defaultChecked={(v('trust_level') || 'nouveau') === k} className="mt-1" />
              <span><b>{t.label}</b><span className="block text-xs text-ink-soft">{t.desc}</span></span>
            </label>
          ))}
        </div>
        <label className="mt-3 block"><span className="label">Avis CabaHub (montré aux clients)</span><textarea name="public_note" rows={2} defaultValue={v('public_note')} className="input" placeholder="Usine sérieuse, analyses Eurofins fournies, emballage soigné." /></label>
        <label className="mt-3 block"><span className="label">Notes internes (jamais montrées)</span><textarea name="internal_note" rows={3} defaultValue={v('internal_note')} className="input" placeholder="Préfère Alipay. Réponse en 1 h. Prix négociable à partir de 25 kg." /></label>
      </fieldset>
      <button className="btn-primary">{s ? (s.validated ? 'Enregistrer' : 'Enregistrer et valider la fiche') : 'Créer le fournisseur'}</button>
    </form>
  );
}
