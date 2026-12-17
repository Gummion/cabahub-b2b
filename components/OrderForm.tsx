'use client';

import { useMemo, useState } from 'react';
import { SubmitButton } from '@/components/SubmitButton';
import { computeTotals, PriceInput } from '@/lib/calc';

type RouteOpt = { id: number; name: string; currency: string; pricing: PriceInput };
type TripOpt = {
  id: number;
  route_id: number;
  label: string;
  left_kg: number;
  accepts_transport: boolean;
  accepts_buy: boolean;
  pricing: PriceInput;
};
type Item = { label: string; url: string; qty: string; price: string; details: string; repl: boolean };

const fmt = (v: number) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DA';
const emptyItem = (): Item => ({ label: '', url: '', qty: '1', price: '', details: '', repl: false });

export function OrderForm({
  action,
  routes,
  trips,
  initialRoute,
  initialTrip,
  clients,
  formPath,
}: {
  action: (fd: FormData) => void;
  routes: RouteOpt[];
  trips: TripOpt[];
  initialRoute?: number;
  initialTrip?: number;
  clients?: { id: number; label: string }[];
  formPath: string;
}) {
  const t0 = trips.find((t) => t.id === initialTrip);
  const [routeId, setRouteId] = useState<number>(t0?.route_id ?? initialRoute ?? routes[0]?.id ?? 0);
  const [tripId, setTripId] = useState<number>(t0?.id ?? 0);
  const [type, setType] = useState<string>('transport');
  const [weight, setWeight] = useState<string>('5');
  const [items, setItems] = useState<Item[]>([emptyItem()]);
  const [fees, setFees] = useState('');

  const route = routes.find((r) => r.id === routeId);
  const routeTrips = trips.filter((t) => t.route_id === routeId);
  const trip = trips.find((t) => t.id === tripId);
  const pricing = trip?.pricing ?? route?.pricing;
  const goods =
    items.reduce((s, i) => s + (Number(i.qty.replace(',', '.')) || 0) * (Number(i.price.replace(',', '.')) || 0), 0) +
    (type === 'buy_advance' ? Number(fees.replace(',', '.')) || 0 : 0);
  const totals = useMemo(
    () =>
      pricing
        ? computeTotals(pricing, { type, weightKg: Number(weight.replace(',', '.')) || 0, goodsForeign: type === 'buy_advance' ? goods : 0 })
        : null,
    [pricing, type, weight, goods],
  );
  const setItem = (i: number, k: keyof Item, v: string | boolean) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const typeOk = (tp: string) => !trip || (tp === 'transport' ? trip.accepts_transport : trip.accepts_buy);

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <input type="hidden" name="form_path" value={formPath} />
      <input type="hidden" name="route_id" value={routeId} />
      <input type="hidden" name="trip_id" value={tripId || ''} />
      <input type="hidden" name="type" value={type} />
      <div className="space-y-6">
        {clients && (
          <section className="card p-5">
            <div className="h2 mb-3">Client</div>
            <select name="client_id" required className="input">
              <option value="">Choisir le client…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <p className="hint">La commande est créée au nom de ce client. Il est prévenu et peut la vérifier.</p>
          </section>
        )}

        <section className="card p-5">
          <div className="h2 mb-3">1. Trajet et voyage</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Trajet</span>
              <select
                className="input"
                value={routeId}
                onChange={(e) => {
                  setRouteId(Number(e.target.value));
                  setTripId(0);
                }}
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Voyage</span>
              <select className="input" value={tripId} onChange={(e) => setTripId(Number(e.target.value))}>
                <option value={0}>Commande ouverte (le premier importateur disponible)</option>
                {routeTrips.map((t) => (
                  <option key={t.id} value={t.id} disabled={t.left_kg <= 0}>
                    {t.label} · {t.left_kg} kg dispo
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!tripId && (
            <p className="hint mt-2">Votre commande sera visible des importateurs qui font ce trajet. Si personne ne la prend sous 48 h, CabaHub l’attribue.</p>
          )}
        </section>

        <section className="card p-5">
          <div className="h2 mb-3">2. Type de commande</div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['transport', 'Transport seul', 'Vous avez déjà la marchandise, vous déposez vos colis.'],
              ['buy_paid', 'Achat déjà payé', 'Vous avez payé le fournisseur, l’importateur récupère.'],
              ['buy_advance', 'Achat par l’importateur', 'Il achète pour vous, avec l’argent que vous lui versez avant.'],
            ].map(([k, t, x]) => (
              <button
                type="button"
                key={k}
                disabled={!typeOk(k)}
                onClick={() => setType(k)}
                className={`rounded-xl p-4 text-left ring-1 transition disabled:opacity-40 ${type === k ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-slate-200 hover:ring-brand-300'}`}
              >
                <div className="font-semibold">{t}</div>
                <div className="mt-1 text-xs text-ink-soft">{x}</div>
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Poids estimé (kg)</span>
              <input name="est_weight_kg" value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" required className="input" />
              <span className="hint block">Le poids réel est pesé par l’importateur. S’il est plus élevé, vous devrez l’accepter.</span>
            </label>
            {type === 'buy_advance' && (
              <label className="block">
                <span className="label">Frais sur place ({route?.currency})</span>
                <input name="local_fees" value={fees} onChange={(e) => setFees(e.target.value)} inputMode="decimal" className="input" placeholder="Livraison du fournisseur, taxi…" />
                <span className="hint block">Ajoutés à la marchandise que vous payez avant l’achat.</span>
              </label>
            )}
          </div>
          {type !== 'transport' && (
            <div className="mt-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <div className="text-sm font-semibold">Fournisseur</div>
              <p className="hint mb-3">Pour faciliter le travail de l’importateur. Visible par lui seulement après acceptation.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <input name="supplier_info" className="input" placeholder="Magasin / fournisseur, n° de commande" />
                <input name="supplier_contact" className="input" placeholder="Téléphone, WhatsApp, WeChat, e-mail" />
                <input name="supplier_address" className="input" placeholder="Adresse du fournisseur" />
              </div>
            </div>
          )}
          <div className="hidden">
          </div>
        </section>

        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="h2">3. {type === 'transport' ? 'Contenu des colis' : 'Articles'}</div>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setItems((x) => [...x, emptyItem()])}>
              + Ajouter une ligne
            </button>
          </div>
          <div className="space-y-4">
            {items.map((it, i) => (
              <div key={i} className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                <div className="grid gap-3 sm:grid-cols-[2fr_2fr_80px_120px]">
                  <input name="item_label" value={it.label} onChange={(e) => setItem(i, 'label', e.target.value)} placeholder={type === 'transport' ? 'Description (ex. 2 cartons de vêtements)' : 'Article (ex. Baskets taille 42)'} className="input" />
                  <input name="item_url" value={it.url} onChange={(e) => setItem(i, 'url', e.target.value)} placeholder="Lien produit (facultatif)" className="input" />
                  <input name="item_qty" value={it.qty} onChange={(e) => setItem(i, 'qty', e.target.value)} placeholder="Qté" inputMode="decimal" className="input" />
                  <input name="item_price" value={it.price} onChange={(e) => setItem(i, 'price', e.target.value)} placeholder={`Prix unit. ${route?.currency ?? ''}`} inputMode="decimal" className="input" disabled={type === 'transport'} />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
                  <input name="item_details" value={it.details} onChange={(e) => setItem(i, 'details', e.target.value)} placeholder="Taille, couleur, remarques" className="input" />
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={it.repl} onChange={(e) => setItem(i, 'repl', e.target.checked)} />
                    Remplacement accepté
                    <input type="hidden" name="item_repl" value={it.repl ? 'oui' : 'non'} />
                  </label>
                  {items.length > 1 && (
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setItems((x) => x.filter((_, j) => j !== i))}>
                      Retirer
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <label className="mt-4 block">
            <span className="label">Pièces jointes</span>
            <input type="file" name="attachments" multiple accept="image/*,application/pdf,.xlsx,.xls,.csv,.docx" className="input" />
            <span className="hint block">Photos, captures, facture pro forma, catalogue PDF, liste Excel. 3,5 Mo maximum par fichier.</span>
          </label>
          <label className="mt-4 block">
            <span className="label">Remarques pour l’importateur</span>
            <textarea name="notes" rows={3} className="input" placeholder="Ne partagez pas vos coordonnées ici : elles seraient masquées." />
          </label>
        </section>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        <div className="card p-5">
          <div className="h2">Prix total</div>
          {totals ? (
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-ink-soft">Transport ({totals.billableKg} kg)</dt><dd>{fmt(totals.transportClient)}</dd></div>
              {type === 'buy_advance' && (
                <>
                  <div className="flex justify-between"><dt className="text-ink-soft">Marchandise ({goods} {route?.currency})</dt><dd>{fmt(totals.goodsDa)}</dd></div>
                  <div className="flex justify-between"><dt className="text-ink-soft">Commission d’achat</dt><dd>{fmt(totals.purchaseClient)}</dd></div>
                </>
              )}
              <div className="flex justify-between"><dt className="text-ink-soft">Frais de service</dt><dd>{fmt(totals.serviceFee)}</dd></div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold"><dt>Total</dt><dd className="text-brand-600">{fmt(totals.total)}</dd></div>
              {type === 'buy_advance' && (
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                  Avant l’achat, vous versez à l’importateur un <b>acompte de {pricing?.advancePct ?? 70} %</b> : {fmt(totals.goodsPayment)}. Le solde ({fmt(totals.total - totals.goodsPayment)}) se paie à la remise de la marchandise.
                </p>
              )}
              <p className="text-xs text-ink-soft">
                Taux CabaHub : 1 {route?.currency} = {pricing?.rateDa} DA. Prix figé à la commande.
              </p>
            </dl>
          ) : (
            <p className="muted mt-2">Choisissez un trajet.</p>
          )}
          <SubmitButton className="btn-primary mt-5 w-full py-3" pendingText="Envoi…">Envoyer la commande</SubmitButton>
          <p className="mt-3 text-center text-xs text-ink-soft">
            <a href="/marchandises-autorisees" target="_blank" rel="noopener noreferrer" className="link">
              Vérifier les marchandises autorisées et interdites
            </a>
          </p>
        </div>
      </aside>
    </form>
  );
}
