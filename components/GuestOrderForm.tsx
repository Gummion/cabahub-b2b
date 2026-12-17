'use client';

import { useMemo, useRef, useState } from 'react';
import { Package, ShoppingCart } from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { computeTotals, PriceInput } from '@/lib/calc';

const fmt = (v: number) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DA';

export function GuestOrderForm({
  action,
  tripId,
  pricing,
  currency,
  leftKg,
  acceptsTransport,
  acceptsBuy,
  buyLeft,
  wilayas,
}: {
  action: (fd: FormData) => void;
  tripId: number;
  pricing: PriceInput;
  currency: string;
  leftKg: number;
  acceptsTransport: boolean;
  acceptsBuy: boolean;
  buyLeft: number;
  wilayas: string[];
}) {
  const started = useRef(false);
  const types = [
    acceptsTransport && ['transport', 'Transport seul', 'J’ai déjà la marchandise : vous la ramenez au kilo'],
    acceptsBuy && buyLeft > 0 && ['buy_advance', 'Achat + transport', `L’importateur achète pour moi sur place (jusqu’à ${Math.floor(buyLeft)} ${currency})`],
    acceptsBuy && ['buy_paid', 'Transport d’un achat déjà payé', 'J’ai payé le fournisseur : l’importateur récupère et ramène'],
  ].filter(Boolean) as string[][];
  const [type, setType] = useState(types[0]?.[0] ?? 'transport');
  const [weight, setWeight] = useState(5);
  const [price, setPrice] = useState('');
  const [fees, setFees] = useState('');
  const goods = type === 'buy_advance' ? (Number(price.replace(',', '.')) || 0) + (Number(fees.replace(',', '.')) || 0) : 0;
  const totals = useMemo(() => computeTotals(pricing, { type, weightKg: weight, goodsForeign: goods }), [pricing, type, weight, goods]);
  const maxKg = Math.max(1, Math.floor(leftKg));
  const step = (d: number) => setWeight((w) => Math.min(maxKg, Math.max(1, w + d)));

  return (
    <form
      action={action}
      className="space-y-5"
      onFocusCapture={() => {
        if (started.current) return;
        started.current = true;
        import('@/lib/track').then(({ track }) => track('InitiateCheckout', { content_ids: [`V-${tripId}`], content_type: 'product', value: Math.round(totals.total), currency: 'DZD' }));
      }}
    >
      <input type="hidden" name="trip_id" value={tripId} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="est_weight_kg" value={weight} />
      <input type="hidden" name="item_qty" value="1" />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      <div>
        <div className="label">Que voulez-vous ?</div>
        <div className="grid gap-2">
          {types.map(([k, t, x]) => (
            <button
              type="button"
              key={k}
              onClick={() => setType(k)}
              className={`flex items-center gap-3 rounded-xl p-3 text-left ring-1 transition ${type === k ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-slate-200'}`}
            >
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ${type === k ? 'ring-brand-500' : 'ring-slate-300'}`}>
                {type === k && <span className="h-2.5 w-2.5 rounded-full bg-brand-500" />}
              </span>
              <span>
                <span className="flex items-center gap-1.5 font-semibold">
                  {k === 'buy_advance' ? <ShoppingCart className="h-4 w-4 shrink-0 text-amber-600" strokeWidth={2} aria-hidden /> : <Package className="h-4 w-4 shrink-0 text-brand-600" strokeWidth={2} aria-hidden />}
                  {t}
                </span>
                <span className="block text-xs text-ink-soft">{x}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="label">Poids estimé</div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => step(-1)} className="h-12 w-12 rounded-xl bg-slate-100 text-2xl font-semibold" aria-label="Moins">−</button>
          <div className="min-w-20 flex-1 rounded-xl bg-white py-2.5 text-center text-xl font-bold ring-1 ring-slate-200">{weight} kg</div>
          <button type="button" onClick={() => step(1)} className="h-12 w-12 rounded-xl bg-slate-100 text-2xl font-semibold" aria-label="Plus">+</button>
        </div>
        <span className="hint block">Le poids réel est pesé par l’importateur. Il reste {Math.floor(leftKg)} kg sur ce voyage.</span>
      </div>

      <label className="block">
        <span className="label">{type === 'transport' ? 'Que faut-il transporter ?' : 'Quels articles ?'}</span>
        <textarea
          name="item_label"
          required
          rows={3}
          maxLength={500}
          className="input"
          placeholder={type === 'transport' ? 'Ex. 2 cartons de vêtements, 1 valise de cosmétiques' : 'Ex. 10 paires de baskets Nike, tailles 40 à 44'}
        />
      </label>

      {type !== 'transport' && (
        <div className="space-y-3">
          <label className="block">
            <span className="label">Lien du produit (facultatif)</span>
            <input name="item_url" type="url" className="input" placeholder="https://…" />
          </label>
          {type === 'buy_advance' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Prix des articles ({currency})</span>
                <input name="item_price" value={price} onChange={(e) => setPrice(e.target.value)} required inputMode="decimal" className="input" placeholder="Ex. 300" />
                <span className={`hint block ${goods > buyLeft ? 'text-red-600' : ''}`}>Budget d’achat restant sur ce voyage : {Math.floor(buyLeft)} {currency}</span>
              </label>
              <label className="block">
                <span className="label">Frais sur place ({currency})</span>
                <input name="local_fees" value={fees} onChange={(e) => setFees(e.target.value)} inputMode="decimal" className="input" placeholder="Ex. 20" />
                <span className="hint block">Livraison du fournisseur, taxi jusqu’au magasin…</span>
              </label>
            </div>
          )}
          <details className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200" open={type === 'buy_paid'}>
            <summary className="cursor-pointer text-sm font-semibold">Fournisseur (pour faciliter le travail de l’importateur)</summary>
            <div className="mt-3 grid gap-3">
              <input name="supplier_info" className="input" placeholder="Nom du magasin / fournisseur, n° de commande" />
              <input name="supplier_contact" className="input" placeholder="Contact du fournisseur : téléphone, WhatsApp, WeChat, e-mail" />
              <input name="supplier_address" className="input" placeholder="Adresse du fournisseur" />
              <span className="hint">Visible par l’importateur seulement après acceptation de votre commande.</span>
            </div>
          </details>
          {type === 'buy_advance' && (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
              <b>Important :</b> avant l’achat, vous versez à l’importateur un <b>acompte de {pricing.advancePct ?? 70} % du total</b> (marchandise,
              frais sur place, commission, transport et service). Il achète seulement après avoir confirmé votre acompte, et vous envoie le ticket
              de caisse. Le <b>solde de {100 - (pricing.advancePct ?? 70)} %</b> se paie à la remise.
            </p>
          )}
        </div>
      )}

      <label className="block">
        <span className="label">{type === 'transport' ? 'Photo (facultatif)' : 'Photos, facture pro forma, documents du fournisseur (facultatif)'}</span>
        <input type="file" name="attachments" multiple accept="image/*,application/pdf" className="input" />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="label">Nom et prénom</span>
          <input name="guest_name" required minLength={2} autoComplete="name" className="input" />
        </label>
        <label className="block">
          <span className="label">Téléphone</span>
          <input name="guest_phone" required type="tel" inputMode="tel" autoComplete="tel" pattern="[0-9 +]{9,16}" className="input" placeholder="0555 12 34 56" />
        </label>
        <label className="block">
          <span className="label">Wilaya</span>
          <select name="guest_wilaya" required className="input" defaultValue="">
            <option value="" disabled>Choisir…</option>
            {wilayas.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
        <div className="flex justify-between"><span className="text-ink-soft">Transport ({totals.billableKg} kg)</span><span>{fmt(totals.transportClient)}</span></div>
        {type === 'buy_advance' && (
          <>
            <div className="flex justify-between"><span className="text-ink-soft">Marchandise ({goods || 0} {currency})</span><span>{fmt(totals.goodsDa)}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Commission d’achat</span><span>{fmt(totals.purchaseClient)}</span></div>
          </>
        )}
        <div className="flex justify-between"><span className="text-ink-soft">Frais de service</span><span>{fmt(totals.serviceFee)}</span></div>
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-lg font-bold"><span>Total estimé</span><span className="text-brand-600">{fmt(totals.total)}</span></div>
        <div className="mt-2 space-y-1 rounded-lg bg-white p-2 text-sm ring-1 ring-slate-200" aria-live="polite">
          {type === 'buy_advance' ? (
            <>
              <div className="flex justify-between"><span>À payer à l’achat <span className="text-ink-soft">(acompte {pricing.advancePct ?? 70} %, à l’importateur)</span></span><b>{fmt(totals.goodsPayment)}</b></div>
              <div className="flex justify-between"><span>À la remise <span className="text-ink-soft">(solde {100 - (pricing.advancePct ?? 70)} %)</span></span><b>{fmt(totals.total - totals.goodsPayment)}</b></div>
            </>
          ) : (
            <>
              <div className="flex justify-between"><span>À payer aujourd’hui</span><b className="text-emerald-700">0 DA</b></div>
              <div className="flex justify-between"><span>À la remise <span className="text-ink-soft">(à l’importateur, selon le poids pesé)</span></span><b>{fmt(totals.total)}</b></div>
              {type === 'buy_paid' && <div className="text-xs text-ink-soft">Le produit est réglé par vous directement au fournisseur, en dehors de CabaHub.</div>}
            </>
          )}
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="cgu" required className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600" />
        <span>
          J’accepte les conditions d’utilisation de CabaHub (
          <a href="/marchandises-autorisees" target="_blank" rel="noopener noreferrer" className="link">
            marchandises autorisées et interdites
          </a>
          ). CabaHub peut m’appeler pour confirmer la commande.
        </span>
      </label>

      <SubmitButton className="btn-primary w-full py-4 text-base" pendingText="Confirmation…">Confirmer ma commande</SubmitButton>
      <p className="text-center text-xs text-ink-soft">Sans création de compte · Aucun paiement en ligne · Prix figé à la commande</p>
    </form>
  );
}
