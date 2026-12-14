'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getUser, isAdmin, requireAdmin, requireUser } from '@/lib/auth';
import { parseTiers, parseVariants, slugify } from '@/lib/catalog';
import { cleanImport, ImportData, parseText, platformOf } from '@/lib/productParse';
import { one, qp } from '@/lib/db';
import { audit, normPhone, notify, notifyAdmins, num, saveBuffer, saveFile, str } from '@/lib/util';

function fail(path: string, msg: string): never {
  redirect(`${path}${path.includes('?') ? '&' : '?'}err=${encodeURIComponent(msg)}`);
}
function done(path: string, msg: string): never {
  revalidatePath(path);
  redirect(`${path}${path.includes('?') ? '&' : '?'}ok=${encodeURIComponent(msg)}`);
}
const bool = (fd: FormData, k: string) => fd.get(k) === 'on' || fd.get(k) === '1';
/** Objet { libellé: valeur } reçu en JSON d’un champ caché (valeurs courtes uniquement). */
function jsonObj(v: FormDataEntryValue | null): Record<string, string> {
  try {
    const o = JSON.parse(String(v ?? '{}'));
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return Object.fromEntries(
      Object.entries(o)
        .filter(([k, x]) => k.length <= 60 && (typeof x === 'string' || typeof x === 'number'))
        .slice(0, 40)
        .map(([k, x]) => [k, String(x).slice(0, 400)]),
    );
  } catch {
    return {};
  }
}

/* ---------------- Fournisseurs ---------------- */

export async function saveSupplier(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || 0;
  const back = id ? `/admin/fournisseurs/${id}` : '/admin/fournisseurs/nouveau';
  const name = str(fd.get('name'));
  if (!name) fail(back, 'Indiquez le nom du fournisseur.');
  const level = str(fd.get('trust_level')) || 'nouveau';
  const vals = [
    name,
    str(fd.get('platform')) || 'made-in-china',
    str(fd.get('store_url')) || null,
    str(fd.get('city')) || null,
    str(fd.get('country')) || 'Chine',
    str(fd.get('kind')) || 'usine',
    str(fd.get('contact_name')) || null,
    str(fd.get('contact')) || null,
    fd.getAll('payment_methods').map(String),
    num(fd.get('card_fee_pct'), 3),
    bool(fd, 'hotel_delivery'),
    num(fd.get('hotel_delivery_days')) || null,
    bool(fd, 'hotel_delivery_free'),
    bool(fd, 'pickup_possible'),
    bool(fd, 'docs_proforma'),
    bool(fd, 'docs_invoice'),
    bool(fd, 'docs_lab'),
    bool(fd, 'license_checked'),
    bool(fd, 'custom_labels'),
    str(fd.get('moq_note')) || null,
    ['partenaire', 'verifie', 'nouveau', 'bloque'].includes(level) ? level : 'nouveau',
    str(fd.get('public_note')) || null,
    str(fd.get('internal_note')) || null,
    str(fd.get('address')) || null,
  ];
  const cols = `name, platform, store_url, city, country, kind, contact_name, contact, payment_methods, card_fee_pct, hotel_delivery,
    hotel_delivery_days, hotel_delivery_free, pickup_possible, docs_proforma, docs_invoice, docs_lab, license_checked, custom_labels,
    moq_note, trust_level, public_note, internal_note, address`;
  let sid = id;
  let extra = '';
  if (id) {
    const before = await one('SELECT validated FROM suppliers WHERE id = $1', [id]);
    const sets = cols.split(',').map((c, i) => `${c.trim()} = $${i + 1}`).join(', ');
    await qp(`UPDATE suppliers SET ${sets}, validated = true, updated_at = now() WHERE id = $${vals.length + 1}`, [...vals, id]);
    await audit(u.id, before?.validated ? 'fournisseur_modifie' : 'fournisseur_valide', 'supplier', id);
    if (level !== 'bloque') {
      const pub = await qp(
        `UPDATE products SET status = 'published', publish_on_validation = false, updated_at = now()
         WHERE supplier_id = $1 AND status = 'draft' AND publish_on_validation AND (route_id IS NOT NULL OR trip_id IS NOT NULL) RETURNING id`,
        [id],
      );
      if (pub.length) {
        extra = ` ${pub.length} produit(s) en attente publié(s) dans le catalogue.`;
        revalidatePath('/produits');
      }
    }
  } else {
    const ph = vals.map((_, i) => `$${i + 1}`).join(',');
    const r = await one(`INSERT INTO suppliers (${cols}, created_by) VALUES (${ph}, $${vals.length + 1}) RETURNING id`, [...vals, u.id]);
    sid = r!.id;
    await audit(u.id, 'fournisseur_cree', 'supplier', sid);
  }
  done(`/admin/fournisseurs/${sid}`, (id ? 'Fiche fournisseur enregistrée et validée.' : 'Fournisseur enregistré.') + extra);
}

export async function rateSupplier(fd: FormData) {
  const u = await requireUser(['importer', 'admin', 'superadmin']);
  const orderId = Number(fd.get('order_id')) || 0;
  const back = orderId ? `/commandes/${orderId}` : `/admin/fournisseurs/${Number(fd.get('supplier_id')) || 0}`;
  let supplierId = Number(fd.get('supplier_id')) || 0;
  if (orderId) {
    const o = await one('SELECT supplier_id, importer_id FROM orders WHERE id = $1', [orderId]);
    if (!o?.supplier_id || (!isAdmin(u) && o.importer_id !== u.id)) fail(back, 'Action non autorisée.');
    supplierId = o!.supplier_id;
  }
  if (!supplierId) fail(back, 'Fournisseur introuvable.');
  const g = (k: string) => Math.min(5, Math.max(1, Math.round(num(fd.get(k), 0))));
  if (![g('quality'), g('reliability'), g('communication')].every((x) => x >= 1)) fail(back, 'Donnez une note à chaque critère.');
  await qp(
    `INSERT INTO supplier_ratings (supplier_id, order_id, user_id, quality, reliability, communication, comment)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (order_id, user_id) DO UPDATE SET quality = EXCLUDED.quality, reliability = EXCLUDED.reliability,
       communication = EXCLUDED.communication, comment = EXCLUDED.comment`,
    [supplierId, orderId || null, u.id, g('quality'), g('reliability'), g('communication'), str(fd.get('comment')) || null],
  );
  await audit(u.id, 'fournisseur_note', 'supplier', supplierId, { order: orderId || null });
  done(back, 'Merci, votre évaluation du fournisseur est enregistrée.');
}

/* ---------------- Import d’un produit depuis un lien ---------------- */

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();

function meta(html: string, key: string) {
  const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, 'i'));
  const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, 'i'));
  return decode((a?.[1] ?? b?.[1] ?? '').trim());
}

function safeUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[)/.test(u.hostname) || u.hostname.endsWith('.local')) return null;
    return u;
  } catch {
    return null;
  }
}

export type LinkInfo = ImportData & { ok: boolean; message?: string };

const BLOCKED_MSG =
  'Ce site ne laisse pas notre serveur lire la page (fréquent sur Alibaba, 1688 et Made-in-China). Utilisez le bouton « Importer dans CabaHub » depuis la page du produit, ou collez le texte de la page.';

export async function fetchProductInfo(url: string): Promise<LinkInfo> {
  await requireAdmin();
  const u = safeUrl(url.trim());
  if (!u) return { ok: false, message: 'Lien invalide.' };
  const platform = platformOf(u.href);
  try {
    const res = await fetch(u, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
        'Accept-Language': 'fr,en;q=0.8',
        Accept: 'text/html',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(9000),
    });
    const final = new URL(res.url || u.href);
    if (final.pathname === '/' && u.pathname !== '/') return { ok: false, platform, message: BLOCKED_MSG };
    const html = (await res.text()).slice(0, 2_000_000);
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
    const parsed = parseText(decode(text).replace(/ +\n/g, '\n'));
    let title = meta(html, 'og:title') || decode(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, '') ?? '') || decode(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? '');
    const images: string[] = [];
    const og = meta(html, 'og:image');
    if (og) images.push(og.startsWith('//') ? 'https:' + og : og);
    for (const ld of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const j = JSON.parse(ld[1]);
        const prod = [j, ...(Array.isArray(j?.['@graph']) ? j['@graph'] : [])].find((x) => x?.['@type'] === 'Product');
        if (prod) {
          title = title || prod.name;
          for (const im of [].concat(prod.image ?? [])) if (typeof im === 'string') images.push(im);
          const off = [].concat(prod.offers ?? [])[0] as Record<string, any> | undefined;
          if (off && !parsed.price) Object.assign(parsed, { price: Number(off.price ?? off.lowPrice), priceMax: Number(off.highPrice) || undefined, currency: off.priceCurrency });
        }
      } catch {}
    }
    if (!title && !images.length) return { ok: false, platform, message: BLOCKED_MSG };
    const store = platform === 'made-in-china' ? (u.pathname.match(/^\/(co_[^/]+)\//)?.[1] ? `${u.protocol}//${u.hostname}/${u.pathname.match(/^\/(co_[^/]+)\//)![1]}/` : undefined) : undefined;
    const d = cleanImport({ ...parsed, url: u.origin + u.pathname, platform, title, images, supplier: { ...parsed.supplier, store } });
    return { ok: true, ...d };
  } catch {
    return { ok: false, platform, message: BLOCKED_MSG };
  }
}

async function downloadImage(url: string, owner: number) {
  const u = safeUrl(url);
  if (!u) return null;
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: u.origin }, signal: AbortSignal.timeout(9000) });
    const mime = (r.headers.get('content-type') ?? '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(mime)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return await saveBuffer(buf, mime, 'produit.' + mime.split('/')[1], owner, 'produit');
  } catch {
    return null;
  }
}

/* ---------------- Produits ---------------- */

export async function saveProduct(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || 0;
  const back = id ? `/admin/produits/${id}` : '/admin/produits/nouveau';
  const title = str(fd.get('title'));
  const unitPrice = num(fd.get('unit_price'));
  if (!title) fail(back, 'Indiquez le nom du produit.');
  if (unitPrice <= 0) fail(back, 'Indiquez le prix fournisseur.');
  const tripId = Number(fd.get('trip_id')) || null;
  let routeId = Number(fd.get('route_id')) || null;
  let supplierId = Number(fd.get('supplier_id')) || null;
  let status = str(fd.get('status')) || 'draft';
  let warn = '';
  if (tripId) {
    const t = await one('SELECT accepts_buy, route_id FROM trips WHERE id = $1', [tripId]);
    if (!t?.accepts_buy) fail(back, 'Ce voyage n’accepte pas les achats. Choisissez un voyage avec « Achat pour vous ».');
    routeId = t!.route_id;
  }
  // Fournisseur détecté à l’import : on le retrouve, sinon on crée sa fiche « à valider ».
  const supInfo = jsonObj(fd.get('supplier_info_json'));
  const ns = str(fd.get('new_supplier_name'));
  if (!supplierId && ns) {
    const store = str(fd.get('new_supplier_store'));
    const found = await one(
      `SELECT id FROM suppliers WHERE ($1 <> '' AND lower(rtrim(store_url,'/')) = lower(rtrim($1,'/'))) OR lower(name) = lower($2) LIMIT 1`,
      [store, ns],
    );
    if (found) supplierId = found.id;
    else {
      const kind = str(fd.get('new_supplier_kind'));
      const r = await one(
        `INSERT INTO suppliers (name, platform, store_url, city, source_badges, validated, created_by, internal_note, address, country, kind, source_info)
         VALUES ($1,$2,$3,$4,$5,false,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          ns,
          str(fd.get('new_supplier_platform')) || 'autre',
          store || null,
          str(fd.get('new_supplier_city')) || null,
          str(fd.get('new_supplier_badges')) || null,
          u.id,
          `Créé automatiquement à l’import de « ${title} ». À vérifier.`,
          str(fd.get('new_supplier_address')) || null,
          str(fd.get('new_supplier_country')) || 'Chine',
          ['usine', 'negoce', 'grossiste'].includes(kind) ? kind : 'usine',
          JSON.stringify(supInfo),
        ],
      );
      supplierId = r!.id;
      await audit(u.id, 'fournisseur_cree_import', 'supplier', supplierId);
    }
  }
  // Profil relevé sur la plateforme : il complète la fiche d’un fournisseur déjà connu.
  if (supplierId && Object.keys(supInfo).length) {
    await qp(`UPDATE suppliers SET source_info = source_info || $1::jsonb, updated_at = now() WHERE id = $2`, [JSON.stringify(supInfo), supplierId]);
  }
  let publishLater = false;
  if (status === 'published') {
    if (!routeId) fail(back, 'Pour publier, choisissez au moins le trajet (il sert au calcul du transport).');
    if (!supplierId) fail(back, 'Pour publier, choisissez ou importez un fournisseur.');
    const sp = await one('SELECT validated, trust_level FROM suppliers WHERE id = $1', [supplierId]);
    if (sp?.trust_level === 'bloque') fail(back, 'Ce fournisseur est bloqué.');
    if (!sp?.validated) {
      status = 'draft';
      publishLater = true;
      warn = ' Il sera publié automatiquement dès que vous validerez la fiche du fournisseur.';
    }
  }
  const tiers = parseTiers(str(fd.get('price_tiers')));
  const variants = parseVariants(str(fd.get('variants')));
  const stats = jsonObj(fd.get('source_stats'));
  const prev = id ? await one('SELECT images, unit_price, price_max, price_currency, price_tiers, moq_units FROM products WHERE id = $1', [id]) : null;
  const remove = new Set(fd.getAll('remove_image').map(Number));
  const images: number[] = ((prev?.images as number[]) ?? []).filter((x) => !remove.has(x));
  for (const f of fd.getAll('images')) {
    const r = await saveFile(f, u.id, 'produit').catch((e) => fail(back, (e as Error).message));
    if (r) images.push(r.id);
  }
  const urls = fd.getAll('image_url').map(String).filter(Boolean).slice(0, 6);
  let got = 0;
  const fetched: number[] = [];
  for (const url of urls) {
    const r = await downloadImage(url, u.id);
    if (r) {
      fetched.push(r);
      got++;
    }
  }
  images.unshift(...fetched);
  const vals = [
    title,
    str(fd.get('category')) || null,
    str(fd.get('description')) || null,
    str(fd.get('specs')) || null,
    supplierId,
    str(fd.get('source_url')) || null,
    bool(fd, 'show_source'),
    images.slice(0, 8),
    str(fd.get('unit_label')) || 'kg',
    unitPrice,
    str(fd.get('price_currency')) || 'USD',
    Math.max(0.001, num(fd.get('unit_weight_kg'), 1)),
    Math.max(1, num(fd.get('moq_units'), 1)),
    Math.max(1, num(fd.get('step_units'), 1)),
    str(fd.get('max_units')) ? num(fd.get('max_units')) : null,
    str(fd.get('payment_fee_pct')) ? num(fd.get('payment_fee_pct')) : null,
    tripId,
    str(fd.get('delivery_date')) || null,
    ['draft', 'published', 'archived'].includes(status) ? status : 'draft',
    bool(fd, 'featured'),
    routeId,
    str(fd.get('price_max')) ? num(fd.get('price_max')) : null,
    JSON.stringify(tiers),
    JSON.stringify(variants),
    /^https?:\/\//.test(str(fd.get('video_url'))) ? str(fd.get('video_url')) : null,
    str(fd.get('lead_time')) || null,
    str(fd.get('ship_from')) || null,
    str(fd.get('pack_info')) || null,
    str(fd.get('certifications')) || null,
    JSON.stringify(stats),
    publishLater,
  ];
  const cols = `title, category, description, specs, supplier_id, source_url, show_source, images, unit_label, unit_price, price_currency,
    unit_weight_kg, moq_units, step_units, max_units, payment_fee_pct, trip_id, delivery_date, status, featured, route_id, price_max,
    price_tiers, variants, video_url, lead_time, ship_from, pack_info, certifications, source_stats, publish_on_validation`;
  let pid = id;
  // Suivi des prix : on compare avec l’enregistrement précédent.
  const priceMax = str(fd.get('price_max')) ? num(fd.get('price_max')) : null;
  const curCode = str(fd.get('price_currency')) || 'USD';
  const moqNow = Math.max(1, num(fd.get('moq_units'), 1));
  const tiersKey = (t: unknown) => JSON.stringify(((t ?? []) as { min: number; price: number }[]).map((x) => [Number(x.min), Number(x.price)]));
  const priceChanged =
    !!prev &&
    (Number(prev.unit_price) !== unitPrice ||
      (prev.price_max == null ? null : Number(prev.price_max)) !== priceMax ||
      prev.price_currency !== curCode ||
      Number(prev.moq_units) !== moqNow ||
      tiersKey(prev.price_tiers) !== tiersKey(tiers));
  const checked = str(fd.get('price_check')) === '1';
  let changeNote = '';
  if (id) {
    const sets = cols.split(',').map((c, i) => `${c.trim()} = $${i + 1}`).join(', ');
    await qp(`UPDATE products SET ${sets}, updated_at = now() WHERE id = $${vals.length + 1}`, [...vals, id]);
    await audit(u.id, 'produit_modifie', 'product', id);
    if (checked) await qp('UPDATE products SET price_checked_at = now() WHERE id = $1', [id]);
    if (priceChanged || checked) {
      await qp(
        `INSERT INTO product_price_history (product_id, unit_price, price_max, price_currency, price_tiers, moq_units, source, changed, note, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [id, unitPrice, priceMax, curCode, JSON.stringify(tiers), moqNow, checked ? 'verification' : 'manuel', priceChanged,
          priceChanged ? `Avant : ${Number(prev!.unit_price)} ${prev!.price_currency}${prev!.price_max != null ? ' – ' + Number(prev!.price_max) : ''}, min ${Number(prev!.moq_units)}` : null, u.id],
      );
      if (priceChanged) {
        const pct = Number(prev!.unit_price) ? Math.round(((unitPrice - Number(prev!.unit_price)) / Number(prev!.unit_price)) * 1000) / 10 : 0;
        changeNote = ` Prix fournisseur mis à jour (${pct > 0 ? '+' : ''}${pct} %) : les nouvelles commandes utilisent ce prix, les commandes passées gardent le leur.`;
        await audit(u.id, 'prix_fournisseur_change', 'product', id, { before: prev, after: { unitPrice, priceMax, curCode, moqNow, tiers } });
      } else changeNote = ' Prix vérifiés : inchangés.';
    }
  } else {
    const ph = vals.map((_, i) => `$${i + 1}`).join(',');
    const r = await one(
      `INSERT INTO products (${cols}, slug, created_by) VALUES (${ph}, $${vals.length + 1}, $${vals.length + 2}) RETURNING id`,
      [...vals, slugify(title) + '-' + Date.now().toString(36), u.id],
    );
    pid = r!.id;
    await qp('UPDATE products SET slug = $1, price_checked_at = CASE WHEN $3 THEN now() ELSE NULL END WHERE id = $2', [`${slugify(title)}-${pid}`, pid, checked]);
    await qp(
      `INSERT INTO product_price_history (product_id, unit_price, price_max, price_currency, price_tiers, moq_units, source, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [pid, unitPrice, priceMax, curCode, JSON.stringify(tiers), moqNow, checked ? 'import' : 'manuel', u.id],
    );
    await audit(u.id, 'produit_cree', 'product', pid);
    const reqId = Number(fd.get('request_id')) || 0;
    if (reqId) {
      await qp(`UPDATE product_requests SET status = 'quoted', product_id = $1, updated_at = now() WHERE id = $2`, [pid, reqId]);
      const rq = await one('SELECT user_id FROM product_requests WHERE id = $1', [reqId]);
      if (rq?.user_id && status === 'published') await notify(rq.user_id, 'Votre produit demandé est disponible avec son prix tout compris', `/produits/${slugify(title)}-${pid}`);
    }
  }
  revalidatePath('/produits');
  done(
    `/admin/produits/${pid}`,
    (status === 'published' ? 'Produit publié.' : 'Produit enregistré.') + (urls.length ? ` Photos importées : ${got} sur ${urls.length}.` : '') + warn + changeNote,
  );
}

export async function duplicateProduct(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || 0;
  const p = await one('SELECT * FROM products WHERE id = $1', [id]);
  if (!p) fail('/admin/produits', 'Produit introuvable.');
  const r = await one(
    `INSERT INTO products (slug, title, category, description, specs, supplier_id, source_url, show_source, images, unit_label, unit_price,
       price_currency, unit_weight_kg, moq_units, step_units, max_units, payment_fee_pct, status, created_by, route_id, price_max,
       price_tiers, variants, video_url, lead_time, ship_from, pack_info, certifications, source_stats)
     SELECT $2, title, category, description, specs, supplier_id, source_url, show_source, images, unit_label, unit_price, price_currency,
       unit_weight_kg, moq_units, step_units, max_units, payment_fee_pct, 'draft', $3, route_id, price_max,
       price_tiers, variants, video_url, lead_time, ship_from, pack_info, certifications, source_stats FROM products WHERE id = $1 RETURNING id`,
    [id, `tmp-${Date.now()}`, u.id],
  );
  await qp('UPDATE products SET slug = $1 WHERE id = $2', [`${slugify(p!.title)}-${r!.id}`, r!.id]);
  done(`/admin/produits/${r!.id}`, 'Copie créée en brouillon : choisissez le nouveau voyage puis publiez.');
}

/* ---------------- Demandes par lien ---------------- */

export async function createProductRequest(fd: FormData) {
  const back = '/demander';
  if (str(fd.get('website'))) redirect(back);
  const u = await getUser();
  const url = str(fd.get('url'));
  const title = str(fd.get('title'));
  const name = str(fd.get('name')) || u?.full_name || u?.company || '';
  const phone = normPhone(str(fd.get('phone')) || u?.phone || '');
  if (!url && !title) fail(back, 'Collez le lien du produit ou décrivez-le.');
  if (url && !safeUrl(url)) fail(back, 'Le lien n’est pas valide. Il doit commencer par https://');
  if (name.length < 2) fail(back, 'Indiquez votre nom.');
  if (!/^\+\d{11,14}$/.test(phone)) fail(back, 'Numéro de téléphone invalide. Exemple : 0555 12 34 56.');
  const recent = await one(`SELECT COUNT(*)::int AS c FROM product_requests WHERE phone = $1 AND created_at > now() - interval '1 hour'`, [phone]);
  if (Number(recent?.c ?? 0) >= 6) fail(back, 'Trop de demandes depuis ce numéro. Réessayez dans une heure.');
  const f = await saveFile(fd.get('photo'), u?.id ?? 0, 'demande_produit').catch((e) => fail(back, (e as Error).message));
  const r = await one(
    `INSERT INTO product_requests (url, title, quantity, budget, notes, file_id, name, phone, wilaya, user_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [url || null, title || null, str(fd.get('quantity')) || null, str(fd.get('budget')) || null, str(fd.get('notes')) || null, f?.id ?? null, name, phone, str(fd.get('wilaya')) || null, u?.id ?? null],
  );
  await notifyAdmins(`Nouvelle demande de produit par lien : ${title || url} (${name}, ${phone})`, '/admin/demandes-produits');
  redirect(`/demander/merci?n=${r!.id}`);
}

export async function updateProductRequest(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || 0;
  const status = str(fd.get('status'));
  if (!['new', 'in_progress', 'quoted', 'refused'].includes(status)) fail('/admin/demandes-produits', 'Statut inconnu.');
  await qp('UPDATE product_requests SET status = $1, admin_note = COALESCE($2, admin_note), updated_at = now() WHERE id = $3', [status, str(fd.get('admin_note')) || null, id]);
  await audit(u.id, 'demande_produit_' + status, 'product_request', id);
  done('/admin/demandes-produits', 'Demande mise à jour.');
}
