'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { LinkInfo } from '@/app/actions/catalog';
import type { PriceInput } from '@/lib/calc';
import { PLATFORMS, quote, TRUST } from '@/lib/catalog-shared';
import { bookmarkletHref, cleanImport, fromBookmarklet, ImportData, parseText, platformOf } from '@/lib/productParse';

type Trip = { id: number; routeId: number; label: string; pricing: PriceInput; currency: string; arrive: string };
type Route = { id: number; label: string; pricing: PriceInput; currency: string };
type Supplier = { id: number; name: string; trust_level: string; card_fee_pct: number; store_url: string | null; validated: boolean };

const fmt = (v: number) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DA';
const norm = (s?: string | null) => (s ?? '').toLowerCase().replace(/^https?:\/\/(www\.|fr\.|french\.)?/, '').replace(/[^a-z0-9一-龥]/g, '');

export function ProductForm({
  p,
  suppliers,
  trips,
  routes,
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
  routes: Route[];
  rates: Record<string, number>;
  defaultFee: number;
  prefill?: { url?: string; title?: string; supplierId?: number; requestId?: number };
}) {
  const [tab, setTab] = useState<'bouton' | 'lien' | 'texte'>(p ? 'lien' : 'bouton');
  const [url, setUrl] = useState<string>(p?.source_url ?? prefill?.url ?? '');
  const [title, setTitle] = useState<string>(p?.title ?? prefill?.title ?? '');
  const [specs, setSpecs] = useState<string>(p?.specs ?? '');
  const [imgUrls, setImgUrls] = useState<string[]>([]);
  const [price, setPrice] = useState<string>(p ? String(p.unit_price) : '');
  const [priceMax, setPriceMax] = useState<string>(p?.price_max != null ? String(p.price_max) : '');
  const [cur, setCur] = useState<string>(p?.price_currency ?? 'USD');
  const [unit, setUnit] = useState<string>(p?.unit_label ?? 'kg');
  const [weight, setWeight] = useState<string>(p ? String(p.unit_weight_kg) : '1');
  const [moq, setMoq] = useState<string>(p ? String(p.moq_units) : '1');
  const [supplierId, setSupplierId] = useState<string>(String(p?.supplier_id ?? prefill?.supplierId ?? ''));
  const [newSup, setNewSup] = useState<{ name: string; store: string; city: string; badges: string; platform: string } | null>(null);
  const [routeId, setRouteId] = useState<string>(String(p?.route_id ?? ''));
  const [tripId, setTripId] = useState<string>(String(p?.trip_id ?? ''));
  const [fee, setFee] = useState<string>(p?.payment_fee_pct != null ? String(p.payment_fee_pct) : '');
  const [pasted, setPasted] = useState('');
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  const bm = useRef<HTMLAnchorElement>(null);

  const apply = (raw: ImportData, source: string) => {
    const d = cleanImport(raw);
    if (d.url) setUrl(d.url);
    if (d.title) setTitle(d.title);
    if (d.images?.length) setImgUrls(d.images);
    if (d.price) setPrice(String(d.price));
    if (d.priceMax) setPriceMax(String(d.priceMax));
    if (d.currency && rates[d.currency]) setCur(d.currency);
    if (d.moq) setMoq(String(d.moq));
    if (d.unit) setUnit(['kg', 'pièce', 'lot', 'carton', 'paire'].includes(d.unit) ? d.unit : 'pièce');
    if (d.specs?.length) setSpecs(d.specs.join('\n'));
    const s = d.supplier;
    const found = s && suppliers.find((x) => (s.store && x.store_url && norm(x.store_url) === norm(s.store)) || (s.name && norm(x.name) === norm(s.name)));
    if (found) {
      setSupplierId(String(found.id));
      setNewSup(null);
    } else if (s?.name || s?.store) {
      setSupplierId('');
      setNewSup({ name: s.name ?? '', store: s.store ?? '', city: s.city ?? '', badges: s.badges ?? '', platform: d.platform ?? platformOf(d.url ?? '') });
    }
    const got = [
      d.title && 'nom',
      d.images?.length && `${d.images.length} photo(s)`,
      d.price && 'prix',
      d.moq && 'minimum',
      s?.name && (found ? `fournisseur connu (${found.name})` : 'nouveau fournisseur'),
      d.specs?.length && 'caractéristiques',
    ].filter(Boolean);
    const curWarn = d.currency && !rates[d.currency] ? ` Attention : la devise ${d.currency} n’existe pas dans vos devises, ajoutez-la (menu Devises) ou convertissez le prix.` : '';
    setMsg((got.length ? `${source} : ${got.join(', ')}. Vérifiez puis enregistrez.` : `${source} : rien n’a pu être lu, remplissez à la main.`) + curWarn);
  };

  useEffect(() => {
    if (bm.current) bm.current.setAttribute('href', bookmarkletHref(window.location.origin));
    const h = window.location.hash;
    if (h.startsWith('#import=')) {
      const d = fromBookmarklet(h.slice(8));
      history.replaceState(null, '', window.location.pathname + window.location.search);
      if (d) apply(d, 'Import depuis la page du fournisseur');
      else setMsg('Les données du bouton n’ont pas pu être lues.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trip = trips.find((t) => String(t.id) === tripId);
  const route = routes.find((r) => String(r.id) === routeId);
  const ctx = trip ?? route;
  const sup = suppliers.find((s) => String(s.id) === supplierId);
  const feePct = fee !== '' ? Number(fee.replace(',', '.')) : sup ? Number(sup.card_fee_pct) : defaultFee;
  const preview = useMemo(() => {
    if (!ctx || !Number(price)) return null;
    const pr = ctx.pricing;
    const unitPriceRoute = (Number(price.replace(',', '.')) * (rates[cur] || pr.rateDa)) / pr.rateDa;
    const c = {
      pricing: pr,
      routeCurrency: ctx.currency,
      priceCurrency: cur,
      unitPrice: Number(price),
      unitPriceRoute,
      priceRateDa: rates[cur] || pr.rateDa,
      feePct,
      unitWeight: Math.max(0.001, Number(weight.replace(',', '.')) || 1),
      unitLabel: unit,
      moq: Number(moq) || 1,
      step: 1,
      maxUnits: 9999,
    };
    return { a: quote(c, Number(moq) || 1), b: quote(c, Math.max(Number(moq) || 1, 10)) };
  }, [ctx, price, cur, rates, feePct, weight, unit, moq]);

  const importLink = () =>
    start(async () => {
      setMsg('Lecture de la page…');
      const r = await fetchInfo(url);
      if (!r.ok) {
        setMsg(r.message ?? 'Impossible de lire la page.');
        setTab('bouton');
        return;
      }
      apply(r, 'Import par lien');
    });

  const tabBtn = (k: typeof tab, l: string) => (
    <button type="button" onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-brand-600 text-white' : 'bg-slate-100 text-ink'}`}>
      {l}
    </button>
  );

  return (
    <form action={saveAction} className="grid gap-6 lg:grid-cols-[1fr_340px]">
      {p && <input type="hidden" name="id" value={p.id} />}
      {prefill?.requestId && <input type="hidden" name="request_id" value={prefill.requestId} />}
      {imgUrls.map((u) => <input key={u} type="hidden" name="image_url" value={u} />)}
      <div className="space-y-6">
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">1. Importer le produit</h3>
            <div className="flex flex-wrap gap-1">{tabBtn('bouton', 'Bouton CabaHub')}{tabBtn('lien', 'Par lien')}{tabBtn('texte', 'Coller le texte')}</div>
          </div>
          {tab === 'bouton' && (
            <div className="space-y-3 text-sm">
              <p>
                <b>Le plus fiable pour Made-in-China, Alibaba, 1688 et les autres sites.</b> Le bouton lit la page déjà ouverte dans votre
                navigateur (photos, prix, minimum, fournisseur, caractéristiques) et remplit cette fiche.
              </p>
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 p-4 ring-1 ring-brand-200">
                <a
                  ref={bm}
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    alert('Glissez ce bouton dans votre barre de favoris, puis cliquez dessus depuis la page d’un produit.');
                  }}
                  className="cursor-grab rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white shadow active:cursor-grabbing"
                >
                  ⭐ Importer dans CabaHub
                </a>
                <span className="text-xs text-brand-900">← glissez ce bouton dans la barre de favoris (une seule fois)</span>
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-ink-soft">
                <li>Affichez la barre de favoris : Ctrl+Maj+B (Cmd+Maj+B sur Mac).</li>
                <li>Glissez le bouton bleu dans cette barre.</li>
                <li>Ouvrez la page d’un produit sur Made-in-China, Alibaba ou 1688, attendez qu’elle soit chargée, puis cliquez sur « Importer dans CabaHub ».</li>
                <li>Un onglet CabaHub s’ouvre avec la fiche remplie : vérifiez, choisissez le trajet, enregistrez.</li>
              </ol>
            </div>
          )}
          {tab === 'lien' && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input value={url} onChange={(e) => setUrl(e.target.value)} type="url" className="input" placeholder="https://fr.made-in-china.com/… ou Alibaba, 1688…" />
                <button type="button" onClick={importLink} disabled={!url || pending} className="btn-secondary shrink-0">{pending ? '…' : 'Importer'}</button>
              </div>
              <p className="hint">Marche sur les sites qui laissent lire leurs pages. Sinon, utilisez le bouton CabaHub.</p>
            </div>
          )}
          {tab === 'texte' && (
            <div className="space-y-2">
              <p className="hint">Sur la page du produit : Ctrl+A puis Ctrl+C, puis collez ici. Les photos se déposent ensuite à la main.</p>
              <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} className="input text-xs" placeholder="Collez le texte de la page…" />
              <button
                type="button"
                disabled={!pasted}
                onClick={() => apply({ ...parseText(pasted), url, title: title || pasted.split('\n').map((l) => l.trim()).find((l) => l.length > 15 && l.length < 200) }, 'Texte collé')}
                className="btn-secondary btn-sm"
              >
                Analyser le texte
              </button>
            </div>
          )}
          {msg && <p className="rounded-lg bg-slate-50 p-2 text-sm">{msg}</p>}
          <label className="block"><span className="label">Lien d’origine</span><input name="source_url" value={url} onChange={(e) => setUrl(e.target.value)} type="url" className="input" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="show_source" defaultChecked={!!p?.show_source} /> Montrer le lien d’origine aux clients (déconseillé : ils pourraient contourner CabaHub)</label>
        </section>

        <section className="card space-y-4 p-5">
          <h3 className="font-semibold">2. Fiche produit</h3>
          <label className="block">
            <span className="label">Nom du produit (en français, clair)</span>
            <input name="title" required value={title} onChange={(e) => setTitle(e.target.value)} className="input" />
            <span className="hint">Traduisez le nom si besoin : c’est ce que le client lit en premier.</span>
          </label>
          <label className="block"><span className="label">Catégorie</span><input name="category" defaultValue={p?.category ?? ''} className="input" placeholder="Compléments alimentaires" list="cats" /></label>
          <datalist id="cats">
            <option value="Compléments alimentaires" /><option value="Cosmétiques" /><option value="Vêtements" /><option value="Téléphones et électronique" />
            <option value="Pièces auto" /><option value="Maison" /><option value="Matières premières" />
          </datalist>
          <label className="block"><span className="label">Description (ce que le client doit savoir)</span><textarea name="description" rows={5} defaultValue={p?.description ?? ''} className="input" placeholder="Usage, qualité, conditionnement, conservation…" /></label>
          <label className="block">
            <span className="label">Caractéristiques (une par ligne : Nom : valeur)</span>
            <textarea name="specs" rows={5} value={specs} onChange={(e) => setSpecs(e.target.value)} className="input font-mono text-xs" placeholder={'Pureté : 98 %\nConservation : plus de 12 mois\nConditionnement : sachet de 1 kg étiqueté'} />
          </label>
          <div>
            <span className="label">Photos</span>
            {imgUrls.length > 0 && (
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {imgUrls.map((u) => (
                  <div key={u} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="" referrerPolicy="no-referrer" className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200" />
                    <button type="button" onClick={() => setImgUrls(imgUrls.filter((x) => x !== u))} className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-red-600 text-xs text-white" aria-label="Retirer">×</button>
                  </div>
                ))}
                <span className="text-xs text-ink-soft">Copiées sur CabaHub à l’enregistrement.</span>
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
          {newSup ? (
            <div className="space-y-3 rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200">
              <div className="text-sm">
                <b>Nouveau fournisseur détecté.</b> Sa fiche sera créée à l’enregistrement, marquée « à valider » : complétez-la (paiement, livraison,
                documents) avant de publier le produit.
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2"><span className="label">Société</span><input name="new_supplier_name" value={newSup.name} onChange={(e) => setNewSup({ ...newSup, name: e.target.value })} className="input" /></label>
                <label className="block"><span className="label">Boutique</span><input name="new_supplier_store" value={newSup.store} onChange={(e) => setNewSup({ ...newSup, store: e.target.value })} className="input" /></label>
                <label className="block"><span className="label">Ville / province</span><input name="new_supplier_city" value={newSup.city} onChange={(e) => setNewSup({ ...newSup, city: e.target.value })} className="input" /></label>
              </div>
              <input type="hidden" name="new_supplier_platform" value={newSup.platform} />
              <input type="hidden" name="new_supplier_badges" value={newSup.badges} />
              {newSup.badges && <div className="text-xs text-ink-soft">Badges sur {PLATFORMS[newSup.platform] ?? newSup.platform} : {newSup.badges}</div>}
              <button type="button" onClick={() => setNewSup(null)} className="btn-ghost btn-sm">Choisir plutôt un fournisseur existant</button>
            </div>
          ) : (
            <label className="block">
              <span className="label">Fournisseur</span>
              <select name="supplier_id" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="input">
                <option value="">Choisir…</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>F-{String(s.id).padStart(3, '0')} · {s.name} ({s.validated ? TRUST[s.trust_level].short : 'à valider'})</option>
                ))}
              </select>
              {sup && !sup.validated && <span className="hint block text-amber-700">Fiche à valider avant de publier le produit.</span>}
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block"><span className="label">Prix fournisseur par unité</span><input name="unit_price" required value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className="input" /><span className="hint">Prix de votre quantité habituelle.</span></label>
            <label className="block"><span className="label">Prix maximum (fourchette)</span><input name="price_max" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} inputMode="decimal" className="input" placeholder="facultatif" /></label>
            <label className="block"><span className="label">Devise</span><select name="price_currency" value={cur} onChange={(e) => setCur(e.target.value)} className="input">{Object.keys(rates).map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="block"><span className="label">Unité vendue</span>
              <select name="unit_label" value={unit} onChange={(e) => setUnit(e.target.value)} className="input"><option value="kg">kg</option><option value="pièce">pièce</option><option value="lot">lot</option><option value="carton">carton</option><option value="paire">paire</option></select>
            </label>
            <label className="block"><span className="label">Poids d’une unité emballée (kg)</span><input name="unit_weight_kg" value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" className="input" /><span className="hint">Sert au transport.</span></label>
            <label className="block"><span className="label">Minimum par commande</span><input name="moq_units" value={moq} onChange={(e) => setMoq(e.target.value)} inputMode="numeric" className="input" /></label>
            <label className="block"><span className="label">Par multiples de</span><input name="step_units" defaultValue={p?.step_units ?? 1} inputMode="numeric" className="input" /></label>
            <label className="block"><span className="label">Stock maximum</span><input name="max_units" defaultValue={p?.max_units ?? ''} inputMode="numeric" className="input" placeholder="illimité" /></label>
            <label className="block"><span className="label">Frais de paiement (%)</span><input name="payment_fee_pct" value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" className="input" placeholder={String(sup ? sup.card_fee_pct : defaultFee)} /></label>
          </div>
        </section>

        <section className="card space-y-4 p-5">
          <h3 className="font-semibold">4. Trajet, départ et livraison</h3>
          <label className="block">
            <span className="label">Trajet (sert au prix du transport)</span>
            <select name={trip ? undefined : 'route_id'} value={trip ? String(trip.routeId) : routeId} onChange={(e) => { setRouteId(e.target.value); setTripId(''); }} className="input" disabled={!!trip}>
              <option value="">Choisir…</option>
              {routes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            {trip && <input type="hidden" name="route_id" value={trip.routeId} />}
          </label>
          <label className="block">
            <span className="label">Départ avec un importateur (facultatif)</span>
            <select name="trip_id" value={tripId} onChange={(e) => setTripId(e.target.value)} className="input">
              <option value="">Aucun : la commande est proposée aux importateurs du trajet</option>
              {trips.filter((t) => !routeId || String(t.routeId) === routeId || String(t.id) === tripId).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <span className="hint">Avec un départ, le client voit l’importateur, la date limite et les kilos restants.</span>
          </label>
          <label className="block max-w-xs">
            <span className="label">Date de livraison en Algérie</span>
            <input type="date" name="delivery_date" defaultValue={p?.delivery_date ? String(p.delivery_date).slice(0, 10) : ''} className="input" />
            <span className="hint">{trip ? `Vide = arrivée du voyage (${trip.arrive}).` : 'Facultatif sans départ.'}</span>
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm"><span className="label m-0">Statut</span>
              <select name="status" defaultValue={p?.status ?? 'draft'} className="input w-auto"><option value="draft">Brouillon</option><option value="published">Publié</option><option value="archived">Archivé</option></select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={!!p?.featured} /> Mettre en avant</label>
          </div>
        </section>
        <button className="btn-primary">{p ? 'Enregistrer' : 'Créer le produit'}</button>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        <div className="card p-5">
          <h3 className="font-semibold">Prix calculé pour le client</h3>
          {!preview ? (
            <p className="muted mt-2">Choisissez un trajet et un prix pour voir le prix tout compris.</p>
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
