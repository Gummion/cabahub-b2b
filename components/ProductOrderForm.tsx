'use client';

import { useMemo, useRef, useState } from 'react';
import { SubmitButton } from '@/components/SubmitButton';
import { ProductCalc, quote } from '@/lib/catalog-shared';

const fmt = (v: number) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DA';
const num2 = (v: number) => (Math.round(v * 100) / 100).toString().replace('.', ',');

function Line({ label, hint, value, strong }: { label: string; hint?: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-start justify-between gap-3 py-1.5 ${strong ? 'font-bold' : ''}`}>
      <div>
        <div>{label}</div>
        {hint && <div className="text-xs font-normal text-ink-soft">{hint}</div>}
      </div>
      <div className="shrink-0 text-right">{value}</div>
    </div>
  );
}

export function ProductOrderForm({
  action,
  productId,
  calc,
  wilayas,
  deadline,
  deliveryDate,
  defaults,
  initialQty,
  variants = [],
}: {
  action: (fd: FormData) => void;
  productId: number;
  calc: ProductCalc;
  wilayas: string[];
  deadline: string;
  deliveryDate: string;
  defaults?: { name?: string; phone?: string; wilaya?: string };
  initialQty?: number;
  variants?: { name: string; values: string[] }[];
}) {
  const [qty, setQty] = useState(initialQty ?? calc.moq);
  const [details, setDetails] = useState(false);
  const [mode, setMode] = useState<'cabahub' | 'self'>('cabahub');
  const started = useRef(false);
  const self = mode === 'self';
  const q = useMemo(() => quote(calc, qty, self ? 'buy_paid' : 'buy_advance'), [calc, qty, self]);
  const goodsForeign = Math.round(q.qty * q.unitPrice * 100) / 100;
  const set = (v: number) => setQty(Math.min(calc.maxUnits, Math.max(calc.moq, Math.round(v / calc.step) * calc.step)));
  const before = q.t.goodsPayment;
  const after = q.t.total - before;
  const u = calc.unitLabel;
  return (
    <form
      action={action}
      className="space-y-5"
      onFocusCapture={() => {
        if (started.current) return;
        started.current = true;
        import('@/lib/track').then(({ track }) => track('InitiateCheckout', { content_ids: [`P-${productId}`], content_type: 'product', value: Math.round(q.t.total), currency: 'DZD', num_items: qty }));
      }}
    >
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="qty" value={qty} />
      <input type="hidden" name="mode" value={mode} />
      <div role="radiogroup" aria-label="Mode d’achat" className="grid gap-2">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"><span className="label m-0">Qui paie le fournisseur ?</span><a href="/comment-acheter" target="_blank" className="text-xs font-semibold text-brand-700 underline">Comparer les deux façons</a></span>
        {[
          ['cabahub', 'CabaHub achète pour moi', `Le plus simple. CabaHub vous appelle sur WhatsApp, vous versez ${calc.pricing.advancePct ?? 70} % en dinars à l’importateur, il achète, contrôle et ramène. Vous payez le solde à la livraison.`],
          ['self', 'J’achète moi-même depuis l’Algérie', 'Vous négociez et payez le fournisseur vous-même (carte internationale, virement). CabaHub vous donne le contact, un message prêt à envoyer et l’adresse de livraison en Chine, et vous aide si besoin. Vous ne payez à CabaHub que le transport et le service.'],
        ].map(([k, t, x]) => (
          <button
            type="button"
            key={k}
            role="radio"
            aria-checked={mode === k}
            onClick={() => setMode(k as 'cabahub' | 'self')}
            className={`rounded-xl p-3 text-left text-sm ring-1 transition ${mode === k ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-white ring-slate-200 hover:ring-slate-300'}`}
          >
            <span className="flex items-center gap-2 font-semibold"><span className={`grid h-4 w-4 place-items-center rounded-full ring-2 ${mode === k ? 'ring-brand-600' : 'ring-slate-300'}`}>{mode === k && <span className="h-2 w-2 rounded-full bg-brand-600" />}</span>{t}</span>
            <span className="mt-1 block text-xs text-ink-soft">{x}</span>
          </button>
        ))}
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      {variants.map((v, i) => (
        <div key={v.name} role="group" aria-label={v.name}>
          <span className="label">{v.name}</span>
          <input type="hidden" name={`variant_name_${i}`} value={v.name} />
          {v.values.length <= 6 && v.values.every((x) => x.length <= 24) ? (
            <div className="flex flex-wrap gap-2">
              {v.values.map((x, j) => (
                <label key={x} className="cursor-pointer">
                  <input type="radio" name={`variant_${i}`} value={x} defaultChecked={j === 0} className="peer sr-only" required />
                  <span className="inline-block rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-300 peer-checked:bg-brand-600 peer-checked:text-white peer-checked:ring-brand-600">{x}</span>
                </label>
              ))}
            </div>
          ) : (
            <select name={`variant_${i}`} required className="input" defaultValue="">
              <option value="" disabled>Choisir…</option>
              {v.values.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          )}
        </div>
      ))}

      <div>
        <div className="label">Quantité ({u})</div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => set(qty - calc.step)} disabled={qty <= calc.moq} className="h-12 w-12 rounded-xl bg-slate-100 text-2xl font-semibold disabled:opacity-40" aria-label="Moins">−</button>
          <input
            type="number"
            inputMode="numeric"
            value={qty}
            min={calc.moq}
            max={calc.maxUnits}
            step={calc.step}
            onChange={(e) => setQty(Number(e.target.value) || calc.moq)}
            onBlur={() => set(qty)}
            className="input h-12 flex-1 text-center text-xl font-bold"
            aria-label="Quantité"
          />
          <button type="button" onClick={() => set(qty + calc.step)} disabled={qty >= calc.maxUnits} className="h-12 w-12 rounded-xl bg-slate-100 text-2xl font-semibold disabled:opacity-40" aria-label="Plus">+</button>
        </div>
        <div className="mt-1 flex flex-wrap gap-2">
          {[calc.moq, 5, 10, 25, 50].filter((x, i, a) => x >= calc.moq && x <= calc.maxUnits && a.indexOf(x) === i).map((x) => (
            <button type="button" key={x} onClick={() => set(x)} className={`rounded-full px-3 py-1 text-xs ring-1 ${qty === x ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-slate-200'}`}>{x} {u}</button>
          ))}
        </div>
        <span className="hint block">Minimum {calc.moq} {u}{calc.maxUnits < 9999 ? ` · encore ${calc.maxUnits} ${u} disponibles` : ''}.</span>
      </div>

      <div className="rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-ink-soft">{self ? 'À payer à CabaHub (transport + service)' : 'Total tout compris, livré en Algérie'}</div>
            <div className="text-3xl font-extrabold text-brand-600">{fmt(q.t.total)}</div>
          </div>
          <div className="text-right text-xs text-ink-soft">soit {fmt(q.perUnit)}{self ? ' de transport' : ''} / {u}</div>
        </div>
        <button type="button" onClick={() => setDetails((x) => !x)} className="mt-2 text-xs font-semibold text-brand-700 underline">
          {details ? 'Masquer' : 'Voir'} le détail du prix
        </button>
        {details && self && (
          <div className="mt-2 divide-y divide-slate-200">
            <Line label="Transport Chine → Algérie" hint={`${q.t.billableKg} kg × ${fmt(q.t.billableKg ? q.t.transportClient / q.t.billableKg : 0)}/kg (poids réel pesé au départ)`} value={fmt(q.t.transportClient)} />
            <Line label="Frais de service CabaHub" hint="Récupération chez l’importateur, suivi, documents, remise" value={fmt(q.t.serviceFee)} />
            <Line label="Total CabaHub" value={fmt(q.t.total)} strong />
          </div>
        )}
        {details && !self && (
          <div className="mt-2 divide-y divide-slate-200">
            <Line label={`Prix du fournisseur`} hint={`${qty} ${u} × ${num2(q.unitPrice)} ${calc.priceCurrency}, au taux CabaHub (1 ${calc.priceCurrency} = ${calc.priceRateDa} DA)`} value={fmt(q.supplierDa)} />
            <Line label={`Frais de paiement en Chine (${calc.feePct} %)`} hint="Paiement Alipay ou carte internationale de l’importateur" value={fmt(q.feeDa)} />
            <Line label="Commission d’achat" hint="L’importateur commande, paie, vérifie et récupère la marchandise" value={fmt(q.t.purchaseClient)} />
            <Line label={`Transport Chine → Algérie`} hint={`${q.t.billableKg} kg × ${fmt(q.t.billableKg ? q.t.transportClient / q.t.billableKg : 0)}/kg (poids réel pesé au départ)`} value={fmt(q.t.transportClient)} />
            <Line label="Frais de service CabaHub" hint="Suivi, documents, contrôle et garantie de remise" value={fmt(q.t.serviceFee)} />
            <Line label="Total" value={fmt(q.t.total)} strong />
          </div>
        )}
        {self ? (
          <div className="mt-3 space-y-2 rounded-lg bg-white p-3 ring-1 ring-slate-200">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Ce que vous payez, et à qui</div>
            <div className="flex justify-between gap-3"><span><b>1.</b> Au fournisseur, directement par vous (prix affiché par le fournisseur, hors frais de votre banque)</span><b className="shrink-0">≈ {num2(goodsForeign)} {calc.priceCurrency}</b></div>
            <div className="flex justify-between gap-3"><span><b>2.</b> À payer à CabaHub aujourd’hui</span><b className="shrink-0 text-emerald-700">0 DA</b></div>
            <div className="flex justify-between gap-3"><span><b>3.</b> À la remise ({deliveryDate}) : transport + service, à l’importateur</span><b className="shrink-0">{fmt(q.t.total)}</b></div>
            <p className="text-xs text-ink-soft">Le prix du fournisseur peut changer : vous le confirmez avec lui avant de payer. CabaHub n’encaisse jamais la marchandise et n’est pas responsable du paiement que vous faites au fournisseur.</p>
          </div>
        ) : (
          <div className="mt-3 space-y-2 rounded-lg bg-white p-3 ring-1 ring-slate-200">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Vous payez en 2 fois, jamais sur le site</div>
            <div className="flex justify-between gap-3"><span><b>1.</b> À payer à l’achat ({deadline}) : acompte {calc.pricing.advancePct ?? 70} %, à l’importateur</span><b className="shrink-0">{fmt(before)}</b></div>
            <div className="flex justify-between gap-3"><span><b>2.</b> À la remise ({deliveryDate}) : solde {100 - (calc.pricing.advancePct ?? 70)} %</span><b className="shrink-0">{fmt(after)}</b></div>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="label">Nom et prénom</span><input name="guest_name" required minLength={2} defaultValue={defaults?.name} autoComplete="name" className="input" /></label>
        <label className="block"><span className="label">Téléphone (WhatsApp)</span><input name="guest_phone" required type="tel" inputMode="tel" defaultValue={defaults?.phone} autoComplete="tel" pattern="[0-9 +]{9,16}" className="input" placeholder="0555 12 34 56" /></label>
        <label className="block"><span className="label">Wilaya</span>
          <select name="guest_wilaya" required className="input" defaultValue={defaults?.wilaya && wilayas.includes(defaults.wilaya) ? defaults.wilaya : ''}>
            <option value="" disabled>Choisir…</option>
            {wilayas.map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </label>
        <label className="block sm:col-span-2"><span className="label">Précision (facultatif)</span><input name="notes" maxLength={300} className="input" placeholder="Étiquette en arabe, conditionnement particulier…" /></label>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="cgu" required className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600" />
        <span>{self ? 'J’ai compris que je paie moi-même le fournisseur et que CabaHub ramène la marchandise.' : 'J’ai compris le prix et le paiement en 2 fois.'} J’accepte les conditions de CabaHub, qui m’appelle sur WhatsApp pour confirmer.</span>
      </label>
      <SubmitButton className="btn-primary w-full py-4 text-base" pendingText="Envoi…">{self ? `Réserver le transport · 0 DA aujourd’hui` : `Commander · ${fmt(q.t.total)}`}</SubmitButton>
      <p className="text-center text-xs text-ink-soft">Sans création de compte · Confirmation WhatsApp sous 24 h · Prix figé à la commande</p>
    </form>
  );
}
