'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getUser, isAdmin, requireAdmin, requireUser } from '@/lib/auth';
import { slugify } from '@/lib/catalog';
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
  ];
  const cols = `name, platform, store_url, city, country, kind, contact_name, contact, payment_methods, card_fee_pct, hotel_delivery,
    hotel_delivery_days, hotel_delivery_free, pickup_possible, docs_proforma, docs_invoice, docs_lab, license_checked, custom_labels,
    moq_note, trust_level, public_note, internal_note`;
  let sid = id;
  if (id) {
    const sets = cols.split(',').map((c, i) => `${c.trim()} = $${i + 1}`).join(', ');
    await qp(`UPDATE suppliers SET ${sets}, updated_at = now() WHERE id = $${vals.length + 1}`, [...vals, id]);
    await audit(u.id, 'fournisseur_modifie', 'supplier', id);
  } else {
    const ph = vals.map((_, i) => `$${i + 1}`).join(',');
    const r = await one(`INSERT INTO suppliers (${cols}, created_by) VALUES (${ph}, $${vals.length + 1}) RETURNING id`, [...vals, u.id]);
    sid = r!.id;
    await audit(u.id, 'fournisseur_cree', 'supplier', sid);
  }
  done(`/admin/fournisseurs/${sid}`, 'Fournisseur enregistré.');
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

export type LinkInfo = { ok: boolean; title?: string; image?: string; price?: number; currency?: string; moq?: number; unit?: string; platform?: string; message?: string };

export async function fetchProductInfo(url: string): Promise<LinkInfo> {
  await requireAdmin();
  const u = safeUrl(url.trim());
  if (!u) return { ok: false, message: 'Lien invalide.' };
  const host = u.hostname;
  const platform = host.includes('made-in-china') ? 'made-in-china' : host.includes('1688') ? '1688' : host.includes('aliexpress') ? 'aliexpress' : host.includes('alibaba') ? 'alibaba' : 'autre';
  try {
    const res = await fetch(u, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
        'Accept-Language': 'en,fr;q=0.8',
        Accept: 'text/html',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(9000),
    });
    const html = (await res.text()).slice(0, 1_500_000);
    let title = meta(html, 'og:title') || decode(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? '');
    title = title.replace(/\s*[-|]\s*(Made-in-China\.com|Alibaba\.com|1688\.com|AliExpress).*$/i, '');
    let image = meta(html, 'og:image') || meta(html, 'twitter:image');
    if (image.startsWith('//')) image = 'https:' + image;
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
    let price: number | undefined;
    let currency: string | undefined;
    const usd = text.match(/US\s?\$\s?([\d.,]+)/i);
    const eur = text.match(/€\s?([\d.,]+)|([\d.,]+)\s?€/);
    const cny = text.match(/[¥￥]\s?([\d.,]+)/);
    if (usd) { price = Number(usd[1].replace(/,/g, '')); currency = 'USD'; }
    else if (cny) { price = Number(cny[1].replace(/,/g, '')); currency = 'CNY'; }
    else if (eur) { price = Number((eur[1] ?? eur[2]).replace(',', '.')); currency = 'EUR'; }
    const moqM = text.match(/([\d.,]+)\s*(kg|kilograms?|pieces?|pcs|units?|sets?|bags?)\s*\(\s*MOQ\s*\)/i) ?? text.match(/Min\.?\s*Order:?\s*([\d.,]+)\s*(kg|pieces?|pcs|units?|sets?|bags?)/i);
    const moq = moqM ? Number(moqM[1].replace(/,/g, '')) : undefined;
    const unit = moqM ? (/^kg|kilo/i.test(moqM[2]) ? 'kg' : 'pièce') : undefined;
    if (!title && !image) return { ok: false, platform, message: 'Le site n’a pas laissé lire la page (fréquent sur 1688 et Alibaba). Remplissez les champs à la main.' };
    return { ok: true, title: title.slice(0, 200), image: image || undefined, price: price && Number.isFinite(price) ? price : undefined, currency, moq, unit, platform };
  } catch {
    return { ok: false, platform, message: 'Page inaccessible depuis notre serveur. Remplissez les champs à la main.' };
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
  const supplierId = Number(fd.get('supplier_id')) || null;
  const status = str(fd.get('status')) || 'draft';
  if (status === 'published' && (!tripId || !supplierId)) fail(back, 'Pour publier, choisissez un fournisseur et un voyage.');
  if (tripId) {
    const t = await one('SELECT accepts_buy FROM trips WHERE id = $1', [tripId]);
    if (!t?.accepts_buy) fail(back, 'Ce voyage n’accepte pas les achats. Choisissez un voyage avec « Achat pour vous ».');
  }
  const prev = id ? await one('SELECT images FROM products WHERE id = $1', [id]) : null;
  const remove = new Set(fd.getAll('remove_image').map(Number));
  const images: number[] = ((prev?.images as number[]) ?? []).filter((x) => !remove.has(x));
  for (const f of fd.getAll('images')) {
    const r = await saveFile(f, u.id, 'produit').catch((e) => fail(back, (e as Error).message));
    if (r) images.push(r.id);
  }
  const imgUrl = str(fd.get('image_url'));
  if (imgUrl) {
    const r = await downloadImage(imgUrl, u.id);
    if (r) images.unshift(r);
  }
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
  ];
  const cols = `title, category, description, specs, supplier_id, source_url, show_source, images, unit_label, unit_price, price_currency,
    unit_weight_kg, moq_units, step_units, max_units, payment_fee_pct, trip_id, delivery_date, status, featured`;
  let pid = id;
  if (id) {
    const sets = cols.split(',').map((c, i) => `${c.trim()} = $${i + 1}`).join(', ');
    await qp(`UPDATE products SET ${sets}, updated_at = now() WHERE id = $${vals.length + 1}`, [...vals, id]);
    await audit(u.id, 'produit_modifie', 'product', id);
  } else {
    const ph = vals.map((_, i) => `$${i + 1}`).join(',');
    const r = await one(
      `INSERT INTO products (${cols}, slug, created_by) VALUES (${ph}, $${vals.length + 1}, $${vals.length + 2}) RETURNING id`,
      [...vals, slugify(title) + '-' + Date.now().toString(36), u.id],
    );
    pid = r!.id;
    await qp('UPDATE products SET slug = $1 WHERE id = $2', [`${slugify(title)}-${pid}`, pid]);
    await audit(u.id, 'produit_cree', 'product', pid);
    const reqId = Number(fd.get('request_id')) || 0;
    if (reqId) {
      await qp(`UPDATE product_requests SET status = 'quoted', product_id = $1, updated_at = now() WHERE id = $2`, [pid, reqId]);
      const rq = await one('SELECT user_id FROM product_requests WHERE id = $1', [reqId]);
      if (rq?.user_id && status === 'published') await notify(rq.user_id, 'Votre produit demandé est disponible avec son prix tout compris', `/produits/${slugify(title)}-${pid}`);
    }
  }
  revalidatePath('/produits');
  done(`/admin/produits/${pid}`, status === 'published' ? 'Produit publié.' : 'Produit enregistré.');
}

export async function duplicateProduct(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || 0;
  const p = await one('SELECT * FROM products WHERE id = $1', [id]);
  if (!p) fail('/admin/produits', 'Produit introuvable.');
  const r = await one(
    `INSERT INTO products (slug, title, category, description, specs, supplier_id, source_url, show_source, images, unit_label, unit_price,
       price_currency, unit_weight_kg, moq_units, step_units, max_units, payment_fee_pct, status, created_by)
     SELECT $2, title, category, description, specs, supplier_id, source_url, show_source, images, unit_label, unit_price, price_currency,
       unit_weight_kg, moq_units, step_units, max_units, payment_fee_pct, 'draft', $3 FROM products WHERE id = $1 RETURNING id`,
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
