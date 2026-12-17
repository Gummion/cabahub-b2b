'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import type { LinkInfo } from '@/app/actions/catalog';
import type { PriceInput } from '@/lib/calc';
import { parseTiers, PLATFORMS, quote, TRUST } from '@/lib/catalog-shared';
import { bookmarkletHref, cleanImport, fromBookmarklet, ImportData, parseText, platformOf, UNITS } from '@/lib/productParse';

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
  const [newSup, setNewSup] = useState<{ name: string; store: string; city: string; badges: string; platform: string; address: string; country: string; kind: string } | null>(null);
  const [supInfo, setSupInfo] = useState<Record<string, string> | null>(null);
  const [description, setDescription] = useState<string>(p?.description ?? '');
  const [category, setCategory] = useState<string>(p?.category ?? '');
  const [video, setVideo] = useState<string>(p?.video_url ?? '');
  const [tiersText, setTiersText] = useState<string>(((p?.price_tiers ?? []) as { min: number; price: number }[]).map((t) => `${t.min} : ${t.price}`).join('\n'));
  const [variantsText, setVariantsText] = useState<string>(((p?.variants ?? []) as { name: string; values: string[] }[]).map((v) => `${v.name} : ${v.values.join(' | ')}`).join('\n'));
  const [leadTime, setLeadTime] = useState<string>(p?.lead_time ?? '');
  const [shipFrom, setShipFrom] = useState<string>(p?.ship_from ?? '');
  const [pack, setPack] = useState<string>(p?.pack_info ?? '');
  const [certs, setCerts] = useState<string>(p?.certifications ?? '');
  const [stats, setStats] = useState<Record<string, string>>((p?.source_stats as Record<string, string>) ?? {});
  const [routeId, setRouteId] = useState<string>(String(p?.route_id ?? ''));
  const [tripId, setTripId] = useState<string>(String(p?.trip_id ?? ''));
  const [fee, setFee] = useState<string>(p?.payment_fee_pct != null ? String(p.payment_fee_pct) : '');
  const [pasted, setPasted] = useState('');
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  const bm = useRef<HTMLAnchorElement>(null);

  const [priceCheck, setPriceCheck] = useState(false);
  const [priceDiff, setPriceDiff] = useState<string[]>([]);

  /** Fiche déjà au catalogue : on ne met à jour que les prix, le minimum et les chiffres, et on montre les changements. */
  const applyPrices = (d: ImportData) => {
    const old = { price: Number(p?.unit_price), max: p?.price_max != null ? Number(p.price_max) : undefined, cur: p?.price_currency, moq: Number(p?.moq_units), tiers: ((p?.price_tiers ?? []) as { min: number; price: number }[]).map((t) => `${Number(t.min)} : ${Number(t.price)}`).join(' / ') };
    const diffs: string[] = [];
    const newTiers = (d.tiers ?? []).map((t) => `${t.min} : ${t.price}`).join(' / ');
    if (d.price && d.price !== old.price) diffs.push(`Prix : ${old.price} → ${d.price} ${d.currency ?? old.cur}`);
    if ((d.priceMax ?? undefined) !== old.max && (d.priceMax || old.max)) diffs.push(`Prix maximum : ${old.max ?? '—'} → ${d.priceMax ?? '—'}`);
    if (d.currency && d.currency !== old.cur) diffs.push(`Devise : ${old.cur} → ${d.currency}`);
    if (d.moq && d.moq !== old.moq) diffs.push(`Minimum : ${old.moq} → ${d.moq}`);
    if (newTiers !== old.tiers && (newTiers || old.tiers)) diffs.push(`Paliers : ${old.tiers || 'aucun'} → ${newTiers || 'aucun'}`);
    if (d.price) setPrice(String(d.price));
    setPriceMax(d.priceMax ? String(d.priceMax) : '');
    if (d.currency && rates[d.currency]) setCur(d.currency);
    if (d.moq) setMoq(String(d.moq));
    setTiersText((d.tiers ?? []).map((t) => `${t.min} : ${t.price}`).join('\n'));
    if (d.stats && Object.keys(d.stats).length) setStats(d.stats);
    setSupInfo(d.supplier?.info && Object.keys(d.supplier.info).length ? d.supplier.info : null);
    setPriceCheck(true);
    setPriceDiff(diffs);
    setMsg(
      diffs.length
        ? `Attention : le fournisseur a changé ses prix. Vérifiez puis enregistrez : les nouvelles commandes prendront le nouveau prix (les commandes passées gardent le leur).`
        : 'Prix vérifiés sur le site du fournisseur : rien n’a changé. Enregistrez pour noter la date de vérification.',
    );
  };

  const apply = (raw: ImportData, source: string) => {
    const d = cleanImport(raw);
    if (p && !d.legacy) {
      applyPrices(d);
      return;
    }
    if (!d.legacy) setPriceCheck(true);
    if (d.url) setUrl(d.url);
    if (d.title) setTitle(d.title);
    if (d.images?.length) setImgUrls(d.images);
    if (d.price) setPrice(String(d.price));
    if (d.priceMax) setPriceMax(String(d.priceMax));
    if (d.currency && rates[d.currency]) setCur(d.currency);
    if (d.moq) setMoq(String(d.moq));
    if (d.unit) setUnit(UNITS.includes(d.unit) ? d.unit : 'pièce');
    if (d.unitWeightKg) setWeight(String(Math.round(d.unitWeightKg * 1000) / 1000));
    if (d.specs?.length) setSpecs(d.specs.join('\n'));
    if (d.description) setDescription(d.description);
    if (d.category) setCategory(d.category);
    if (d.video) setVideo(d.video);
    if (d.tiers?.length) setTiersText(d.tiers.map((t) => `${t.min} : ${t.price}`).join('\n'));
    if (d.variants?.length) setVariantsText(d.variants.map((v) => `${v.name} : ${v.values.join(' | ')}`).join('\n'));
    if (d.leadTime) setLeadTime(d.leadTime);
    if (d.shipFrom) setShipFrom(d.shipFrom);
    if (d.pack) setPack(d.pack);
    if (d.certifications) setCerts(d.certifications);
    if (d.stats && Object.keys(d.stats).length) setStats(d.stats);
    const s = d.supplier;
    setSupInfo(s?.info && Object.keys(s.info).length ? s.info : null);
    const found = s && suppliers.find((x) => (s.store && x.store_url && norm(x.store_url) === norm(s.store)) || (s.name && norm(x.name) === norm(s.name)));
    if (found) {
      setSupplierId(String(found.id));
      setNewSup(null);
    } else if (s?.name || s?.store) {
      setSupplierId('');
      setNewSup({ name: s.name ?? '', store: s.store ?? '', city: s.city ?? '', badges: s.badges ?? '', platform: d.platform ?? platformOf(d.url ?? ''), address: s.address ?? '', country: s.country ?? 'Chine', kind: s.kind ?? 'usine' });
    }
    const got = [
      d.title && 'nom',
      d.images?.length && `${d.images.length} photo(s)`,
      d.price && (d.tiers?.length ? `${d.tiers.length} paliers de prix` : 'prix'),
      d.moq && 'minimum',
      d.variants?.length && `${d.variants.length} variante(s)`,
      d.video && 'vidéo',
      d.unitWeightKg && d.unit !== 'kg' && 'poids',
      d.leadTime && 'délai',
      s?.name && (found ? `fournisseur connu (${found.name})` : 'nouveau fournisseur'),
      d.specs?.length && `${d.specs.length} caractéristiques`,
      s?.info && Object.keys(s.info).length && `profil du fournisseur (${Object.keys(s.info).length} infos)`,
    ].filter(Boolean);
    const curWarn = d.currency && !rates[d.currency] ? ` Attention : la devise ${d.currency} n’existe pas dans vos devises, ajoutez-la (menu Devises) ou convertissez le prix.` : '';
    const legacy = d.legacy ? 'ANCIEN BOUTON : les données sont approximatives. Supprimez ce favori et glissez le nouveau bouton ci-dessous (onglet « Bouton CabaHub »). ' : '';
    if (d.legacy) setTab('bouton');
    setMsg(legacy + (got.length ? `${source} : ${got.join(', ')}. Vérifiez puis enregistrez.` : `${source} : rien n’a pu être lu, remplissez à la main.`) + curWarn + (d.priceMax && d.price && d.priceMax > d.price * 3 ? ' Fourchette de prix large (plusieurs qualités) : mettez le prix exact de la qualité que vous proposez.' : ''));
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
    const tiersNow = parseTiers(tiersText);
    const base = tiersNow.length ? Math.max(...tiersNow.map((t) => t.price)) : Number(price.replace(',', '.'));
    const unitPriceRoute = (base * (rates[cur] || pr.rateDa)) / pr.rateDa;
    const c = {
      pricing: pr,
      routeCurrency: ctx.currency,
      priceCurrency: cur,
      unitPrice: base,
      unitPriceRoute,
      priceRateDa: rates[cur] || pr.rateDa,
      feePct,
      unitWeight: Math.max(0.001, Number(weight.replace(',', '.')) || 1),
      unitLabel: unit,
      moq: Number(moq) || 1,
      step: 1,
      maxUnits: 9999,
      tiers: parseTiers(tiersText),
    };
    const big = tiersNow.length > 1 ? tiersNow[tiersNow.length - 1].min : Math.max(Number(moq) || 1, 10);
    return { a: quote(c, Number(moq) || 1), b: quote(c, Math.max(Number(moq) || 1, big)) };
  }, [ctx, price, cur, rates, feePct, weight, unit, moq, tiersText]);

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
      <input type="hidden" name="source_stats" value={JSON.stringify(stats)} />
      {priceCheck && <input type="hidden" name="price_check" value="1" />}
      {supInfo && <input type="hidden" name="supplier_info_json" value={JSON.stringify(supInfo)} />}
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
                navigateur et remplit tout : photos, vidéo, prix et paliers, minimum, unité, poids, variantes, caractéristiques, délais, certificats et
                profil complet du fournisseur. Le chinois est traduit en français.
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
              <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900 ring-1 ring-amber-200">
                Vous aviez déjà un bouton « Importer dans CabaHub » ? Supprimez-le de vos favoris et glissez celui-ci : c’est la dernière fois, les
                améliorations suivantes arriveront toutes seules.
              </p>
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
          {priceDiff.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
              {priceDiff.map((x) => <li key={x}>• {x}</li>)}
            </ul>
          )}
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
          <label className="block"><span className="label">Catégorie</span><input name="category" value={category} onChange={(e) => setCategory(e.target.value)} className="input" placeholder="Compléments alimentaires" list="cats" /></label>
          <datalist id="cats">
            <option value="Compléments alimentaires" /><option value="Cosmétiques" /><option value="Vêtements" /><option value="Téléphones et électronique" />
            <option value="Pièces auto" /><option value="Maison" /><option value="Matières premières" />
          </datalist>
          <label className="block"><span className="label">Description (ce que le client doit savoir)</span><textarea name="description" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} className="input" placeholder="Usage, qualité, conditionnement, conservation…" /></label>
          <label className="block">
            <span className="label">Caractéristiques (une par ligne : Nom : valeur)</span>
            <textarea name="specs" rows={6} value={specs} onChange={(e) => setSpecs(e.target.value)} className="input font-mono text-xs" placeholder={'Pureté : 98 %\nConservation : plus de 12 mois\nConditionnement : sachet de 1 kg étiqueté'} />
          </label>
          <label className="block">
            <span className="label">Variantes au choix du client (une ligne par option : Nom : choix 1 | choix 2)</span>
            <textarea name="variants" rows={3} value={variantsText} onChange={(e) => setVariantsText(e.target.value)} className="input font-mono text-xs" placeholder={'Couleur : Noir | Blanc | Or\nTaille : S | M | L'} />
            <span className="hint">Le client choisit dans une liste en commandant. Retirez les choix que vous ne voulez pas proposer.</span>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Vidéo du produit (lien .mp4)</span><input name="video_url" value={video} onChange={(e) => setVideo(e.target.value)} type="url" className="input" placeholder="facultatif" /><span className="hint">Diffusée via CabaHub : le client ne voit pas le site d’origine.</span></label>
            <label className="block"><span className="label">Certificats et conformité</span><textarea name="certifications" rows={2} value={certs} onChange={(e) => setCerts(e.target.value)} className="input text-xs" placeholder="CE, ISO 9001, COA par lot…" /></label>
          </div>
          {Object.keys(stats).length > 0 && (
            <div className="rounded-lg bg-slate-50 p-3 text-xs ring-1 ring-slate-200">
              <div className="mb-1 font-semibold">Chiffres relevés sur {PLATFORMS[platformOf(url)] ?? 'le site'} (affichés au client sans citer le site)</div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(stats).map(([k, v]) => (
                  <span key={k} className="rounded-full bg-white px-2 py-0.5 ring-1 ring-slate-200">{k} : <b>{v}</b> <button type="button" onClick={() => setStats(Object.fromEntries(Object.entries(stats).filter(([x]) => x !== k)))} className="text-red-600" aria-label="Retirer">×</button></span>
                ))}
              </div>
            </div>
          )}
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
                <label className="block sm:col-span-2"><span className="label">Adresse</span><input name="new_supplier_address" value={newSup.address} onChange={(e) => setNewSup({ ...newSup, address: e.target.value })} className="input" /></label>
                <label className="block"><span className="label">Pays</span><input name="new_supplier_country" value={newSup.country} onChange={(e) => setNewSup({ ...newSup, country: e.target.value })} className="input" /></label>
                <label className="block"><span className="label">Type</span>
                  <select name="new_supplier_kind" value={newSup.kind} onChange={(e) => setNewSup({ ...newSup, kind: e.target.value })} className="input"><option value="usine">Usine / fabricant</option><option value="negoce">Société de négoce</option><option value="grossiste">Grossiste / marché</option></select>
                </label>
              </div>
              <input type="hidden" name="new_supplier_platform" value={newSup.platform} />
              <input type="hidden" name="new_supplier_badges" value={newSup.badges} />
              {newSup.badges && <div className="text-xs text-ink-soft">Badges sur {PLATFORMS[newSup.platform] ?? newSup.platform} : {newSup.badges}</div>}
              {supInfo && <SupplierInfo info={supInfo} />}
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
              {supInfo && <span className="mt-2 block"><SupplierInfo info={supInfo} note="Ces informations complèteront la fiche du fournisseur." /></span>}
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block"><span className="label">Prix fournisseur par unité</span><input name="unit_price" required value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className="input" /><span className="hint">Prix de votre quantité habituelle.</span></label>
            <label className="block"><span className="label">Prix maximum (fourchette)</span><input name="price_max" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} inputMode="decimal" className="input" placeholder="facultatif" /></label>
            <label className="block"><span className="label">Devise</span><select name="price_currency" value={cur} onChange={(e) => setCur(e.target.value)} className="input">{Object.keys(rates).map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="block"><span className="label">Unité vendue</span>
              <select name="unit_label" value={unit} onChange={(e) => setUnit(e.target.value)} className="input">{UNITS.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            </label>
            <label className="block"><span className="label">Poids d’une unité emballée (kg)</span><input name="unit_weight_kg" value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" className="input" /><span className="hint">Sert au transport.</span></label>
            <label className="block"><span className="label">Minimum par commande</span><input name="moq_units" value={moq} onChange={(e) => setMoq(e.target.value)} inputMode="numeric" className="input" /></label>
            <label className="block"><span className="label">Par multiples de</span><input name="step_units" defaultValue={p?.step_units ?? 1} inputMode="numeric" className="input" /></label>
            <label className="block"><span className="label">Stock maximum</span><input name="max_units" defaultValue={p?.max_units ?? ''} inputMode="numeric" className="input" placeholder="illimité" /></label>
            <label className="block"><span className="label">Frais de paiement (%)</span><input name="payment_fee_pct" value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" className="input" placeholder={String(sup ? sup.card_fee_pct : defaultFee)} /></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Prix dégressifs (une ligne : à partir de quantité : prix)</span>
              <textarea name="price_tiers" rows={3} value={tiersText} onChange={(e) => setTiersText(e.target.value)} className="input font-mono text-xs" placeholder={'100 : 4.50\n1000 : 4.20'} />
              <span className="hint">Le client voit le prix baisser selon sa quantité. Laissez vide pour un prix unique.</span>
            </label>
            <div className="space-y-3">
              <label className="block"><span className="label">Délai du fournisseur</span><input name="lead_time" value={leadTime} onChange={(e) => setLeadTime(e.target.value)} className="input" placeholder="Expédié sous 7 jours" /></label>
              <label className="block"><span className="label">Expédié depuis</span><input name="ship_from" value={shipFrom} onChange={(e) => setShipFrom(e.target.value)} className="input" placeholder="Shenzhen, Guangdong" /></label>
              <label className="block"><span className="label">Colis d’une unité</span><input name="pack_info" value={pack} onChange={(e) => setPack(e.target.value)} className="input" placeholder="20 × 9 × 6 cm, 480 g" /></label>
            </div>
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
        <SaveButton label={p ? 'Enregistrer' : 'Créer le produit'} />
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

function SupplierInfo({ info, note }: { info: Record<string, string>; note?: string }) {
  return (
    <details className="rounded-lg bg-white p-3 text-xs ring-1 ring-slate-200" open>
      <summary className="cursor-pointer font-semibold">Profil relevé sur la plateforme ({Object.keys(info).length} informations)</summary>
      {note && <p className="mt-1 text-ink-soft">{note}</p>}
      <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {Object.entries(info).map(([k, v]) => (
          <div key={k} className="flex gap-2"><dt className="shrink-0 text-ink-soft">{k} :</dt><dd className="font-medium">{v}</dd></div>
        ))}
      </dl>
    </details>
  );
}

/** Bouton d’enregistrement désactivé pendant l’envoi (évite les doublons au double clic). */
function SaveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary" disabled={pending} aria-busy={pending}>
      {pending ? 'Enregistrement…' : label}
    </button>
  );
}
