'use client';

import { useMemo, useState, useTransition } from 'react';
import type { LinkInfo } from '@/app/actions/catalog';
import type { PriceInput } from '@/lib/calc';
import { quote, TRUST } from '@/lib/catalog-shared';

type Trip = { id: number; label: string; pricing: PriceInput; currency: string; arrive: string };
type Supplier = { id: number; name: string; trust_level: string; card_fee_pct: number };

const fmt = (v: number) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DA';

export function ProductForm({
  p,
  suppliers,
  trips,
  rates,
  defaultFee,
  prefill,
  saveAction,
  fetchInfo,
}: {
  saveAction: (fd: FormData) => void;
  fetchInfo: (url: string) => Promise<LinkInfo>;
  p: Record<string, any> | null;
  suppliers: Supplier[];
  trips: Trip[];
  rates: Record<string, number>;
  defaultFee: number;
  prefill?: { url?: string; title?: string; supplierId?: number; requestId?: number };
}) {
  const [url, setUrl] = useState<string>(p?.source_url ?? prefill?.url ?? '');
  const [title, setTitle] = useState<string>(p?.title ?? prefill?.title ?? '');
  const [imageUrl, setImageUrl] = useState('');
  const [price, setPrice] = useState<string>(p ? String(p.unit_price) : '');
  const [cur, setCur] = useState<string>(p?.price_currency ?? 'USD');
  const [unit, setUnit] = useState<string>(p?.unit_label ?? 'kg');
  const [weight, setWeight] = useState<string>(p ? String(p.unit_weight_kg) : '1');
  const [moq, setMoq] = useState<string>(p ? String(p.moq_units) : '1');
  const [supplierId, setSupplierId] = useState<string>(String(p?.supplier_id ?? prefill?.supplierId ?? ''));
  const [tripId, setTripId] = useState<string>(String(p?.trip_id ?? ''));
  const [fee, setFee] = useState<string>(p?.payment_fee_pct != null ? String(p.payment_fee_pct) : '');
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();

  const trip = trips.find((t) => String(t.id) === tripId);
  const sup = suppliers.find((s) => String(s.id) === supplierId);
  const feePct = fee !== '' ? Number(fee.replace(',', '.')) : sup ? Number(sup.card_fee_pct) : defaultFee;
  const preview = useMemo(() => {
    if (!trip || !Number(price)) return null;
    const unitPriceRoute = (Number(price.replace(',', '.')) * (rates[cur] || trip.pricing.rateDa)) / trip.pricing.rateDa;
    const c = {
      pricing: trip.pricing, routeCurrency: trip.currency, priceCurrency: cur, unitPrice: Number(price), unitPriceRoute,
      priceRateDa: rates[cur] || trip.pricing.rateDa, feePct, unitWeight: Math.max(0.001, Number(weight.replace(',', '.')) || 1),
      unitLabel: unit, moq: Number(moq) || 1, step: 1, maxUnits: 9999,
    };
    const q = Math.max(Number(moq) || 1, 10);
    return { a: quote(c, Number(moq) || 1), b: quote(c, q), q };
  }, [trip, price, cur, rates, feePct, weight, unit, moq]);

  const importLink = () =>
    start(async () => {
      setMsg('Lecture de la page…');
      const r = await fetchInfo(url);
      if (!r.ok) return setMsg(r.message ?? 'Impossible de lire la page.');
      if (r.title) setTitle(r.title);
      if (r.image) setImageUrl(r.image);
      if (r.price) setPrice(String(r.price));
      if (r.currency) setCur(r.currency);
      if (r.moq) setMoq(String(r.moq));
      if (r.unit) setUnit(r.unit);
      setMsg('Informations récupérées : vérifiez-les avant d’enregistrer.');
    });

  return (
    <form action={saveAction} className="grid gap-6 lg:grid-cols-[1fr_340px]">
      {p && <input type="hidden" name="id" value={p.id} />}
      {prefill?.requestId && <input type="hidden" name="request_id" value={prefill.requestId} />}
      <div className="space-y-6">
        <section className="card space-y-4 p-5">
          <h3 className="font-semibold">1. Lien du produit</h3>
          <div className="flex gap-2">
            <input name="source_url" value={url} onChange={(e) => setUrl(e.target.value)} type="url" className="input" placeholder="https://www.made-in-china.com/… ou 1688, Alibaba…" />
            <button type="button" onClick={importLink} disabled={!url || pending} className="btn-secondary shrink-0">{pending ? '…' : 'Importer'}</button>
          </div>
          {msg && <p className="text-sm text-ink-soft">{msg}</p>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="show_source" defaultChecked={!!p?.show_source} /> Montrer le lien d’origine aux clients (déconseillé : ils pourraient contourner CabaHub)</label>
        </section>

        <section className="card space-y-4 p-5">
          <h3 className="font-semibold">2. Fiche produit</h3>
          <label className="block"><span className="label">Nom du produit (en français, clair)</span><input name="title" required value={title} onChange={(e) => setTitle(e.target.value)} className="input" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Catégorie</span><input name="category" defaultValue={p?.category ?? ''} className="input" placeholder="Compléments alimentaires" list="cats" /></label>
            <datalist id="cats"><option value="Compléments alimentaires" /><option value="Cosmétiques" /><option value="Vêtements" /><option value="Électronique" /><option value="Pièces auto" /><option value="Maison" /></datalist>
          </div>
          <label className="block"><span className="label">Description (ce que le client doit savoir)</span><textarea name="description" rows={5} defaultValue={p?.description ?? ''} className="input" placeholder="Usage, qualité, conditionnement, conservation…" /></label>
          <label className="block"><span className="label">Caractéristiques (une par ligne : Nom : valeur)</span><textarea name="specs" rows={4} defaultValue={p?.specs ?? ''} className="input font-mono text-xs" placeholder={'Pureté : 98 %\nN° CAS : 14783-68-7\nConservation : plus de 12 mois\nConditionnement : sachet de 1 kg étiqueté'} /></label>
          <div>
            <span className="label">Photos</span>
            {imageUrl && (
              <div className="mb-2 flex items-center gap-3 rounded-lg bg-slate-50 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt="" referrerPolicy="no-referrer" className="h-16 w-16 rounded object-cover" />
                <span className="text-xs text-ink-soft">Image du lien : elle sera copiée sur CabaHub à l’enregistrement.</span>
                <input type="hidden" name="image_url" value={imageUrl} />
              </div>
            )}
            {(p?.images?.length ?? 0) > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {(p!.images as number[]).map((i) => (
                  <label key={i} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/img/${i}`} alt="" className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200" />
                    <span className="mt-1 flex items-center gap-1 text-xs"><input type="checkbox" name="remove_image" value={i} /> retirer</span>
                  </label>
                ))}
              </div>
            )}
            <input type="file" name="images" multiple accept="image/jpeg,image/png,image/webp" className="input" />
          </div>
        </section>

        <section className="card space-y-4 p-5">
          <h3 className="font-semibold">3. Fournisseur et prix</h3>
          <label className="block"><span className="label">Fournisseur</span>
            <select name="supplier_id" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="input">
              <option value="">Choisir…</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>F-{String(s.id).padStart(3, '0')} · {s.name} ({TRUST[s.trust_level].short})</option>)}
            </select>
            <a href="/admin/fournisseurs/nouveau" target="_blank" className="hint link">+ Ajouter un fournisseur</a>
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block"><span className="label">Prix fournisseur par unité</span><input name="unit_price" required value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className="input" /></label>
            <label className="block"><span className="label">Devise</span>
              <select name="price_currency" value={cur} onChange={(e) => setCur(e.target.value)} className="input">{Object.keys(rates).map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label className="block"><span className="label">Unité vendue</span>
              <select name="unit_label" value={unit} onChange={(e) => setUnit(e.target.value)} className="input"><option value="kg">kg</option><option value="pièce">pièce</option><option value="lot">lot</option><option value="carton">carton</option><option value="paire">paire</option></select>
            </label>
            <label className="block"><span className="label">Poids d’une unité emballée (kg)</span><input name="unit_weight_kg" value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" className="input" /><span className="hint">Sert au calcul du transport.</span></label>
            <label className="block"><span className="label">Minimum par commande</span><input name="moq_units" value={moq} onChange={(e) => setMoq(e.target.value)} inputMode="numeric" className="input" /></label>
            <label className="block"><span className="label">Par multiples de</span><input name="step_units" defaultValue={p?.step_units ?? 1} inputMode="numeric" className="input" /></label>
            <label className="block"><span className="label">Stock maximum (facultatif)</span><input name="max_units" defaultValue={p?.max_units ?? ''} inputMode="numeric" className="input" /></label>
            <label className="block"><span className="label">Frais de paiement (%)</span><input name="payment_fee_pct" value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" className="input" placeholder={String(sup ? sup.card_fee_pct : defaultFee)} /><span className="hint">Vide = celui du fournisseur.</span></label>
          </div>
        </section>

        <section className="card space-y-4 p-5">
          <h3 className="font-semibold">4. Départ et livraison</h3>
          <label className="block"><span className="label">Voyage (importateur et date)</span>
            <select name="trip_id" value={tripId} onChange={(e) => setTripId(e.target.value)} className="input">
              <option value="">Aucun pour l’instant (produit « bientôt disponible »)</option>
              {trips.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className="block max-w-xs"><span className="label">Date de livraison en Algérie</span><input type="date" name="delivery_date" defaultValue={p?.delivery_date ? String(p.delivery_date).slice(0, 10) : ''} className="input" /><span className="hint">Vide = date d’arrivée du voyage{trip ? ` (${trip.arrive})` : ''}.</span></label>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm"><span className="label m-0">Statut</span>
              <select name="status" defaultValue={p?.status ?? 'draft'} className="input w-auto"><option value="draft">Brouillon</option><option value="published">Publié</option><option value="archived">Archivé</option></select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={!!p?.featured} /> Mettre en avant sur l’accueil</label>
          </div>
        </section>
        <button className="btn-primary">{p ? 'Enregistrer' : 'Créer le produit'}</button>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        <div className="card p-5">
          <h3 className="font-semibold">Prix calculé pour le client</h3>
          {!preview ? (
            <p className="muted mt-2">Choisissez un voyage et un prix pour voir le prix tout compris.</p>
          ) : (
            <div className="mt-3 space-y-3 text-sm">
              {[preview.a, preview.b].map((x, i) => (
                <div key={i} className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
                  <div className="font-semibold">Pour {x.qty} {unit}</div>
                  <div className="flex justify-between"><span>Fournisseur</span><span>{fmt(x.supplierDa)}</span></div>
                  <div className="flex justify-between"><span>Frais de paiement ({feePct} %)</span><span>{fmt(x.feeDa)}</span></div>
                  <div className="flex justify-between"><span>Commission d’achat</span><span>{fmt(x.t.purchaseClient)}</span></div>
                  <div className="flex justify-between"><span>Transport ({x.t.billableKg} kg)</span><span>{fmt(x.t.transportClient)}</span></div>
                  <div className="flex justify-between"><span>Frais de service</span><span>{fmt(x.t.serviceFee)}</span></div>
                  <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 font-bold"><span>Total</span><span>{fmt(x.t.total)}</span></div>
                  <div className="text-xs text-ink-soft">Soit {fmt(x.perUnit)} / {unit}. Part CabaHub : {fmt(x.t.cabahub)}.</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </form>
  );
}
