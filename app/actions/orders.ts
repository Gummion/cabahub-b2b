'use server';
import { tripState } from '@/lib/tripStatus';

import { orderMetaData, requestUser, sendMetaEvent } from '@/lib/meta';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import bcrypt from 'bcryptjs';
import { createSession, getUser, isAdmin, requireUser } from '@/lib/auth';
import { PLATFORMS, productContext, quote } from '@/lib/catalog';
import { one, qp, Row, tx } from '@/lib/db';
import { ORDER_STATUS } from '@/lib/format';
import { addEvent, canView, ensurePayments, loadOrder, nextStatus, recalc, tripRemainingKg } from '@/lib/orders';
import { computeTotals, getSettings, importerBalance, resolvePricing } from '@/lib/pricing';
import { audit, code4, maskContacts, normPhone, notify, notifyAdmins, num, randomToken, saveFile, str } from '@/lib/util';

function fail(path: string, msg: string): never {
  redirect(`${path}${path.includes('?') ? '&' : '?'}err=${encodeURIComponent(msg)}`);
}
function done(path: string, msg: string): never {
  revalidatePath(path);
  redirect(`${path}${path.includes('?') ? '&' : '?'}ok=${encodeURIComponent(msg)}`);
}

async function getOrderFor(fd: FormData, roles?: string[]) {
  const u = await requireUser();
  const id = Number(fd.get('order_id'));
  const o = await loadOrder(id);
  if (!o || !(await canView(u, o))) redirect('/espace');
  if (roles && !roles.includes(u.role) && !isAdmin(u)) fail(`/commandes/${id}`, 'Action non autorisée.');
  return { u, o, path: `/commandes/${id}` };
}

/* ---------------- Création ---------------- */

export async function createOrder(fd: FormData) {
  const u = await requireUser();
  const admin = isAdmin(u);
  const formPath = str(fd.get('form_path')) || '/client/commandes/nouvelle';
  const clientId = admin ? Number(fd.get('client_id')) : u.id;
  if (!admin && u.role !== 'client') fail(formPath, 'Seuls les clients peuvent commander.');
  const client = await one(`SELECT * FROM users WHERE id = $1 AND role = 'client'`, [clientId]);
  if (!client) fail(formPath, 'Choisissez un client.');
  const r = await insertOrder(fd, { formPath, clientId, actorId: u.id, admin, source: 'app' });
  const px = admin ? '' : `&px=Purchase&pxid=order-${r.id}&pxv=${Math.round(Number(r.total) || 0)}&pxc=${fd.get('trip_id') ? `V-${fd.get('trip_id')}` : `T-${str(fd.get('type')) || 'transport'}`}`;
  redirect(`/commandes/${r.id}?ok=${encodeURIComponent('Commande ' + r.number + ' créée.')}${px}`);
}

type OrderCtx = {
  formPath: string;
  clientId: number;
  actorId: number;
  admin: boolean;
  source: 'app' | 'landing';
  guestName?: string;
  guestWilaya?: string;
  productId?: number;
  supplierId?: number;
};

/** Crée la commande (prix figé, lignes, pièces jointes, notifications). Renvoie id, numéro et jeton de suivi. */
async function insertOrder(fd: FormData, ctx: OrderCtx) {
  const { formPath, clientId, admin } = ctx;
  const type = str(fd.get('type'));
  if (!['transport', 'buy_paid', 'buy_advance'].includes(type)) fail(formPath, 'Choisissez le type de commande.');
  const tripId = Number(fd.get('trip_id')) || null;
  let routeId = Number(fd.get('route_id')) || 0;
  let trip: Row | null = null;
  if (tripId) {
    trip = await one('SELECT * FROM trips WHERE id = $1', [tripId]);
    if (!trip || trip.status !== 'published') fail(formPath, 'Ce voyage n’est plus disponible.');
    routeId = trip.route_id;
    if (!tripState(trip).bookable) fail(formPath, tripState(trip).key === 'complet' ? 'Ce départ est complet.' : 'Ce départ n’est plus réservable (date limite de dépôt passée ou départ fermé).');
    if (type === 'transport' && !trip.accepts_transport) fail(formPath, 'Ce voyage n’accepte pas le transport seul.');
    if (type !== 'transport' && !trip.accepts_buy) fail(formPath, 'Ce voyage n’accepte pas les achats.');
  }
  if (!routeId) fail(formPath, 'Choisissez un trajet.');
  const weight = num(fd.get('est_weight_kg'));
  if (weight <= 0) fail(formPath, 'Indiquez un poids estimé.');
  if (trip && weight > (await tripRemainingKg(trip.id))) fail(formPath, 'Il ne reste pas assez de kilos sur ce voyage.');

  // Lines
  const labels = fd.getAll('item_label').map(String);
  const items = labels
    .map((label, i) => ({
      label: label.trim(),
      url: String(fd.getAll('item_url')[i] ?? '').trim(),
      qty: num(fd.getAll('item_qty')[i] ?? null, 1),
      price: num(fd.getAll('item_price')[i] ?? null, 0),
      details: String(fd.getAll('item_details')[i] ?? '').trim(),
      repl: String(fd.getAll('item_repl')[i] ?? '') === 'oui',
    }))
    .filter((x) => x.label || x.url);
  if (type !== 'transport' && items.length === 0) fail(formPath, 'Ajoutez au moins un article.');
  const localFees = type === 'buy_advance' ? Math.max(0, num(fd.get('local_fees'))) : 0;
  const itemsGoods = type === 'buy_advance' ? items.reduce((s, x) => s + x.qty * x.price, 0) : 0;
  if (type === 'buy_advance' && itemsGoods <= 0) fail(formPath, 'Indiquez le prix des articles pour un achat avancé.');
  const goods = itemsGoods + localFees;

  const settings = await getSettings();
  const pricing = await resolvePricing({ routeId, importerId: trip?.importer_id ?? null, clientId, settings });
  if (!pricing) fail(formPath, 'Trajet introuvable.');
  if (trip && type === 'buy_advance') {
    const imp = await one('SELECT purchase_cap_eur FROM users WHERE id = $1', [trip.importer_id]);
    const used = await one(
      `SELECT COALESCE(SUM(goods_est_foreign),0) AS s FROM orders WHERE trip_id = $1 AND type = 'buy_advance' AND status <> 'cancelled'`,
      [trip.id],
    );
    const cap = Math.min(Number(trip.buy_budget_eur), Number(imp?.purchase_cap_eur ?? 0));
    if (Number(used?.s ?? 0) + goods > cap) fail(formPath, `Le budget d’achat restant sur ce voyage est de ${Math.max(0, cap - Number(used?.s ?? 0))} ${pricing.currency}.`);
  }
  const t = computeTotals(pricing, { type, weightKg: weight, goodsForeign: goods });
  // Réservation atomique des kilos et du budget d’achat : verrou par voyage, numéro final + lignes dans la même transaction.
  const ins = `WITH next_id AS (
       SELECT nextval(pg_get_serial_sequence('orders', 'id')) AS id
     ),
     ins AS (
       INSERT INTO orders (
         id, number, public_token, client_id, route_id, trip_id, importer_id, type, status,
         est_weight_kg, goods_est_foreign, currency, rate_da, importer_rate_da, margin_pct,
         purchase_pct, purchase_min_da, service_fee_da, min_kg, total_client_da, importer_earn_da,
         cabahub_da, delivery_code, supplier_info, notes, created_by,
         advance_pct, source, guest_name, guest_wilaya, local_fees_foreign,
         supplier_contact, supplier_address, product_id, supplier_id
       )
       SELECT
         n.id, 'CB-' || lpad(n.id::text, 5, '0'), $1, $2, $3, $4::int, $5, $6, 'open',
         $7::numeric, $8::numeric, $9, $10, $11, $12,
         $13, $14, $15, $16, $17, $18,
         $19, $20, $21, $22, $23,
         $24, $25, $26, $27, $28,
         $29, $30, $31, $32
       FROM next_id n
       WHERE $4::int IS NULL OR EXISTS (
         SELECT 1 FROM trips t
         WHERE t.id = $4::int
           AND t.status = 'published'
           AND (
             t.capacity_kg - COALESCE((SELECT SUM(COALESCE(final_weight_kg, est_weight_kg)) FROM orders WHERE trip_id = t.id AND status <> 'cancelled'), 0)
           ) >= $7::numeric
           AND (
             $6 <> 'buy_advance' OR (
               LEAST(t.buy_budget_eur, COALESCE((SELECT purchase_cap_eur FROM users WHERE id = t.importer_id), 0))
               - COALESCE((SELECT SUM(goods_est_foreign) FROM orders WHERE trip_id = t.id AND type = 'buy_advance' AND status <> 'cancelled'), 0)
             ) >= $8::numeric
           )
       )
       RETURNING id, number, public_token
     ),
     ins_items AS (
       INSERT INTO order_items (order_id, label, url, qty, unit_price, details, replacement_ok)
       SELECT ins.id, x.label, NULLIF(x.url, ''), x.qty, x.unit_price, NULLIF(x.details, ''), x.replacement_ok
       FROM ins
       CROSS JOIN jsonb_to_recordset($33::jsonb) AS x(label text, url text, qty numeric, unit_price numeric, details text, replacement_ok boolean)
       RETURNING id
     )
     SELECT id, number, public_token FROM ins`;
  const itemRows = items.map((it) => ({
    label: it.label || it.url.slice(0, 80),
    url: it.url || '',
    qty: it.qty,
    unit_price: it.price,
    details: it.details || '',
    replacement_ok: it.repl,
  }));
  const insParams = [
    randomToken(12), clientId, routeId, trip?.id ?? null, trip?.importer_id ?? null, type,
    weight, goods, pricing.currency, pricing.rateDa, pricing.importerRateDa, pricing.marginPct,
    pricing.purchasePct, pricing.purchaseMinDa, pricing.serviceFeeDa, pricing.minKg, t.total, t.importerEarn,
    t.cabahub, code4(), str(fd.get('supplier_info')) || null, str(fd.get('notes')) || null, ctx.actorId,
    type === 'buy_advance' ? (pricing.advancePct ?? 70) : null, ctx.source, ctx.guestName ?? null, ctx.guestWilaya ?? null, localFees,
    type === 'transport' ? null : str(fd.get('supplier_contact')) || null, type === 'transport' ? null : str(fd.get('supplier_address')) || null,
    ctx.productId ?? null, ctx.supplierId ?? null, JSON.stringify(itemRows),
  ];
  const res = trip
    ? await tx([
        { text: 'SELECT pg_advisory_xact_lock(7300000 + $1::int)', params: [trip.id] },
        { text: ins, params: insParams },
      ])
    : [[], await qp(ins, insParams)];
  const o = res[1][0];
  if (!o) fail(formPath, 'Capacité ou budget d’achat insuffisant sur ce voyage : un autre client vient de réserver.');
  const id = o.id as number;
  const number = o.number as string;
  try {
    for (const f of fd.getAll('attachments')) {
      const saved = await saveFile(f, clientId, 'piece_commande', id);
      if (saved) await addEvent(id, null, 'Pièce jointe ajoutée', ctx.actorId, saved.id);
    }
  } catch (e) {
    await addEvent(id, null, 'Une pièce jointe a été refusée : ' + (e as Error).message, ctx.actorId);
  }
  await addEvent(
    id,
    'open',
    admin ? 'Commande créée par CabaHub pour le client' : ctx.source === 'landing' ? 'Commande envoyée depuis la page du voyage (sans compte)' : 'Commande créée',
    ctx.actorId,
  );
  await audit(ctx.actorId, 'commande_creee', 'order', id, { number, type, total: t.total, on_behalf: admin });
  if (trip) await notify(trip.importer_id, `Nouvelle commande ${number} sur votre voyage, à accepter`, `/commandes/${id}`);
  else {
    const imps = await qp(
      `SELECT DISTINCT importer_id FROM trips WHERE route_id = $1 AND status IN ('published','full')`,
      [routeId],
    );
    for (const i of imps) await notify(i.importer_id, `Nouvelle commande ouverte ${number} sur votre trajet`, `/commandes/${id}`);
  }
  if (admin) await notify(clientId, `CabaHub a créé la commande ${number} pour vous. Vérifiez-la.`, `/commandes/${id}`);
  return { id, number, token: o.public_token as string, total: t.total };
}

/* ---------------- Commande sans compte (page publique d’un voyage) ---------------- */

export async function guestOrder(fd: FormData) {
  const tripId = Number(fd.get('trip_id')) || 0;
  if (!tripId) redirect('/voyages');
  await guestCheckout(fd, `/voyages/${tripId}`, {});
}

/** Commande d’un produit du catalogue : prix, poids et fournisseur viennent du serveur, jamais du navigateur. */
export async function productOrder(fd: FormData) {
  const pid = Number(fd.get('product_id')) || 0;
  const p = await one(`SELECT * FROM products WHERE id = $1 AND status = 'published'`, [pid]);
  if (!p) redirect('/produits');
  const formPath = `/produits/${p.slug}`;
  const ctx = await productContext(p);
  if (!ctx.calc || !ctx.open) fail(formPath, ctx.reason || 'Ce produit n’est pas disponible pour le moment.');
  const c = ctx.calc!;
  const qty = num(fd.get('qty'));
  if (!(qty >= c.moq)) fail(formPath, `Quantité minimum : ${c.moq} ${c.unitLabel}.`);
  if (qty > c.maxUnits) fail(formPath, `Il reste ${c.maxUnits} ${c.unitLabel} disponibles sur ce départ.`);
  if (Math.abs(qty / c.step - Math.round(qty / c.step)) > 1e-9) fail(formPath, `La quantité doit être un multiple de ${c.step}.`);
  const selfBuy = str(fd.get('mode')) === 'self';
  const q = quote(c, qty, selfBuy ? 'buy_paid' : 'buy_advance');
  const s = ctx.supplier;
  if (ctx.trip) fd.set('trip_id', String(ctx.trip.id));
  else {
    fd.delete('trip_id');
    fd.set('route_id', String(ctx.route!.id));
  }
  fd.set('type', selfBuy ? 'buy_paid' : 'buy_advance');
  fd.set('est_weight_kg', String(Math.round(qty * c.unitWeight * 1000) / 1000));
  fd.set('item_label', `${p.title}`);
  fd.set('item_qty', String(qty));
  fd.set('item_price', String(Math.round(q.unitPriceRoute * 10000) / 10000));
  fd.set('item_url', p.source_url ?? '');
  const opts: string[] = [];
  ((p.variants ?? []) as { name: string; values: string[] }[]).forEach((v, i) => {
    const pick = str(fd.get(`variant_${i}`));
    if (!pick || !v.values.includes(pick)) fail(formPath, `Choisissez : ${v.name}.`);
    opts.push(`${v.name} : ${pick}`);
  });
  fd.set('item_details', `Unité : ${c.unitLabel}${opts.length ? ' · ' + opts.join(' · ') : ''} · produit catalogue CabaHub P-${p.id}`);
  if (opts.length) fd.set('notes', [str(fd.get('notes')), `Options : ${opts.join(', ')}`].filter(Boolean).join(' · '));
  fd.set('local_fees', selfBuy ? '0' : String(Math.round(q.fee * 100) / 100));
  fd.set('supplier_info', s ? `${s.name} (${PLATFORMS[s.platform] ?? s.platform})` : '');
  fd.set('supplier_contact', s?.contact ?? '');
  fd.set('supplier_address', [s?.city, s?.country].filter(Boolean).join(', '));
  if (selfBuy) fd.set('notes', [str(fd.get('notes')), `ACHAT PAR LE CLIENT : il paie lui-même le fournisseur (env. ${Math.round(q.goods * 100) / 100} ${c.routeCurrency}) ; CabaHub ramène la marchandise.`].filter(Boolean).join(' · '));
  if (!str(fd.get('notes'))) fd.set('notes', `Produit du catalogue CabaHub : ${p.title}`);
  await guestCheckout(fd, formPath, { productId: p.id, supplierId: s?.id });
}

async function guestCheckout(fd: FormData, formPath: string, extra: { productId?: number; supplierId?: number }) {
  if (str(fd.get('website'))) redirect(formPath); // piège à robots
  const name = str(fd.get('guest_name'));
  const phone = normPhone(str(fd.get('guest_phone')));
  const wilaya = str(fd.get('guest_wilaya'));
  if (name.length < 2) fail(formPath, 'Indiquez votre nom et prénom.');
  if (!/^\+\d{11,14}$/.test(phone)) fail(formPath, 'Numéro de téléphone invalide. Exemple : 0555 12 34 56.');
  if (!wilaya) fail(formPath, 'Choisissez votre wilaya.');
  if (!fd.get('cgu')) fail(formPath, 'Merci d’accepter les conditions d’utilisation.');

  let client = await one('SELECT * FROM users WHERE phone = $1', [phone]);
  if (client && client.role !== 'client')
    fail(formPath, 'Ce numéro est déjà lié à un compte importateur ou CabaHub. Connectez-vous pour commander.');
  if (client && client.status !== 'active') fail(formPath, 'Ce compte est suspendu. Contactez CabaHub.');
  const recent = await one(
    `SELECT COUNT(*)::int AS c FROM orders o JOIN users u ON u.id = o.client_id
     WHERE u.phone = $1 AND o.source = 'landing' AND o.created_at > now() - interval '1 hour'`,
    [phone],
  );
  if (Number(recent?.c ?? 0) >= 5) fail(formPath, 'Trop de commandes envoyées depuis ce numéro. Réessayez dans une heure.');

  let isNew = false;
  if (!client) {
    const cap = await one(`SELECT value FROM settings WHERE key = 'default_purchase_cap_eur'`);
    client = await one(
      `INSERT INTO users (role, phone, password_hash, company, full_name, wilaya, purchase_cap_eur, must_change_password, password_unset)
       VALUES ('client',$1,$2,$3,$3,$4,$5,true,true) RETURNING *`,
      [phone, await bcrypt.hash(randomToken(24), 10), name, wilaya, Number(cap?.value ?? 500)],
    );
    isNew = true;
    await audit(client!.id, 'inscription', 'user', client!.id, { role: 'client', via: 'page_voyage' });
  }
  const r = await insertOrder(fd, {
    formPath,
    clientId: client!.id,
    actorId: client!.id,
    admin: false,
    source: 'landing',
    guestName: name,
    guestWilaya: wilaya,
    ...extra,
  });
  // Meta : commande envoyée (même identifiant que l’événement du navigateur sur la page de confirmation).
  const meta = await orderMetaData(r.id);
  if (meta) {
    const ctxReq = await requestUser();
    await qp('UPDATE orders SET meta_ctx = $1 WHERE id = $2', [JSON.stringify(ctxReq), r.id]);
    await sendMetaEvent({ name: 'Purchase', eventId: meta.eventId, url: formPath, custom: meta.custom, user: meta.user });
  }
  await notifyAdmins(`Commande sans compte ${r.number} : ${name}, ${phone}, ${wilaya}. À confirmer par téléphone.`, `/commandes/${r.id}`);
  if (!isNew) await notify(client!.id, `Commande ${r.number} reçue depuis la page du voyage. Vérifiez-la.`, `/commandes/${r.id}`);
  if (isNew) await createSession(client!.id, 'client');
  redirect(`/commande-envoyee/${r.token}`);
}

/** Mot de passe choisi par un client qui a commandé sans compte. */
export async function setGuestPassword(fd: FormData) {
  const u = await getUser();
  const token = str(fd.get('token'));
  const back = `/commande-envoyee/${token}`;
  if (!u || !u.password_unset) redirect('/connexion');
  const pw = str(fd.get('new_password'));
  if (pw.length < 8) fail(back, 'Le mot de passe doit faire au moins 8 caractères.');
  if (pw !== str(fd.get('confirm_password'))) fail(back, 'Les deux mots de passe ne sont pas identiques.');
  await qp('UPDATE users SET password_hash = $1, must_change_password = false, password_unset = false WHERE id = $2', [
    await bcrypt.hash(pw, 10),
    u.id,
  ]);
  await audit(u.id, 'mot_de_passe_initialise', 'user', u.id);
  const o = await one('SELECT id FROM orders WHERE public_token = $1 AND client_id = $2', [token, u.id]);
  redirect(o ? `/commandes/${o.id}?ok=${encodeURIComponent('Compte activé. Suivez votre commande ici.')}` : '/client');
}

/* ---------------- Importateur ---------------- */

export async function acceptOrder(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['importer']);
  if (o.status !== 'open') fail(path, 'Cette commande n’est plus en attente.');
  const tripId = Number(fd.get('trip_id') || o.trip_id);
  const trip = await one('SELECT * FROM trips WHERE id = $1', [tripId]);
  const importerId: number = isAdmin(u) ? trip?.importer_id : u.id;
  if (!isAdmin(u) && trip && trip.importer_id !== u.id) fail(path, 'Choisissez un de vos voyages.');
  if (o.importer_id && o.importer_id !== importerId && !isAdmin(u)) fail(path, 'Cette commande est réservée à un autre importateur.');
  if (o.source === 'landing' && !o.guest_confirmed_at && !isAdmin(u))
    fail(path, 'CabaHub doit d’abord confirmer cette commande avec le client. Vous serez prévenu.');
  if (!trip || !['published', 'full'].includes(trip.status)) fail(path, 'Choisissez un de vos voyages publiés.');
  if (trip.route_id !== o.route_id) fail(path, 'Le voyage doit être sur le même trajet.');
  if (Number(o.est_weight_kg) > (await tripRemainingKg(trip.id, o.id))) fail(path, 'Pas assez de kilos disponibles sur ce voyage.');
  const s = await getSettings();
  const bal = await importerBalance(importerId, s.settlement_days);
  if (bal.overdue > 0 && !isAdmin(u)) fail(path, 'Votre solde CabaHub est en retard. Réglez-le pour accepter de nouvelles commandes.');
  if (o.type === 'buy_advance') {
    const imp = await one('SELECT purchase_cap_eur FROM users WHERE id = $1', [importerId]);
    const used = await one(
      `SELECT COALESCE(SUM(goods_est_foreign),0) AS s FROM orders WHERE trip_id = $1 AND type = 'buy_advance' AND status <> 'cancelled' AND id <> $2`,
      [trip.id, o.id],
    );
    const cap = Math.min(Number(trip.buy_budget_eur), Number(imp?.purchase_cap_eur ?? 0));
    if (Number(used?.s ?? 0) + Number(o.goods_est_foreign) > cap) fail(path, 'Ce montant d’achat dépasse votre budget ou votre plafond sur ce voyage.');
  }
  const acceptRes = await tx([
    { text: 'SELECT pg_advisory_xact_lock(7300000 + $1::int)', params: [trip.id] },
    {
      text: `UPDATE orders o
             SET importer_id = $1, trip_id = $2, status = 'accepted', updated_at = now()
             WHERE o.id = $3
               AND o.status = 'open'
               AND (o.importer_id IS NULL OR o.importer_id = $1 OR $4::boolean)
               AND (
                 SELECT t.capacity_kg - COALESCE((SELECT SUM(COALESCE(final_weight_kg, est_weight_kg)) FROM orders WHERE trip_id = t.id AND status <> 'cancelled' AND id <> o.id), 0)
                 FROM trips t WHERE t.id = $2 AND t.status IN ('published', 'full')
               ) >= o.est_weight_kg
               AND (
                 o.type <> 'buy_advance' OR (
                   SELECT LEAST(t.buy_budget_eur, COALESCE(u.purchase_cap_eur, 0))
                          - COALESCE((SELECT SUM(goods_est_foreign) FROM orders WHERE trip_id = t.id AND type = 'buy_advance' AND status <> 'cancelled' AND id <> o.id), 0)
                   FROM trips t JOIN users u ON u.id = $1 WHERE t.id = $2
                 ) >= o.goods_est_foreign
               )
             RETURNING o.id`,
      params: [importerId, trip.id, o.id, isAdmin(u)],
    },
  ]);
  if (!acceptRes[1][0]) fail(path, 'Commande déjà acceptée ou capacité/budget insuffisant sur ce voyage.');
  await ensurePayments(o.id);
  await addEvent(o.id, 'accepted', isAdmin(u) ? 'Attribuée par CabaHub' : 'Acceptée par l’importateur', u.id);
  await audit(u.id, 'commande_acceptee', 'order', o.id, { importerId, tripId: trip.id });
  await notify(
    o.client_id,
    o.type === 'buy_advance'
      ? `Commande ${o.number} acceptée. Payez la marchandise et envoyez la preuve.`
      : `Commande ${o.number} acceptée par l’importateur.`,
    path,
  );
  if (isAdmin(u)) await notify(importerId, `CabaHub vous a attribué la commande ${o.number}`, path);
  done(path, 'Commande acceptée.');
}

export async function refuseOrder(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['importer']);
  if (o.status !== 'open' || o.importer_id !== u.id) fail(path, 'Action impossible.');
  const reason = str(fd.get('reason')) || 'Sans motif';
  await qp('UPDATE orders SET importer_id = NULL, trip_id = NULL, updated_at = now() WHERE id = $1', [o.id]);
  await addEvent(o.id, 'open', 'Refusée par l’importateur : ' + reason + '. La commande devient une commande ouverte.', u.id);
  await notify(o.client_id, `L’importateur n’a pas pu prendre ${o.number}. Elle reste visible des autres importateurs du trajet.`, path);
  await notifyAdmins(`Commande ${o.number} refusée par l’importateur : ${reason}`, path);
  redirect('/importateur/commandes?ok=' + encodeURIComponent('Commande refusée.'));
}

export async function advanceOrder(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['importer']);
  const target = str(fd.get('to'));
  const expected = nextStatus(o);
  if (!isAdmin(u) && o.importer_id !== u.id) fail(path, 'Action non autorisée.');
  if (target !== expected) fail(path, 'Étape inattendue.');
  if (o.approval_needed) fail(path, 'Le client doit d’abord accepter le changement de prix.');
  const proof = await saveFile(fd.get('proof'), u.id, 'preuve_etape', o.id).catch((e) => fail(path, (e as Error).message));
  let note = str(fd.get('note')) || null;
  const sets: string[] = [];
  const vals: unknown[] = [];

  if (target === 'purchased') {
    if (o.type === 'buy_advance' && !o.mandate_file) fail(path, 'Ajoutez d’abord le bon de commande signé et cacheté (section « Document d’achat »).');
    if (o.type === 'buy_advance') {
      const goods = await one(`SELECT status FROM payments WHERE order_id = $1 AND kind = 'goods'`, [o.id]);
      if (goods?.status !== 'confirmed') fail(path, 'Confirmez d’abord le paiement de la marchandise.');
      const actual = num(fd.get('goods_actual'));
      if (actual <= 0) fail(path, 'Indiquez le montant réellement payé.');
      if (!proof) fail(path, 'Ajoutez la photo du ticket.');
      sets.push(`goods_actual_foreign = $${vals.length + 1}`);
      vals.push(actual);
      if (actual > Number(o.goods_est_foreign)) {
        sets.push(`approval_needed = $${vals.length + 1}`);
        vals.push(`Le montant réel des achats (${actual} ${o.currency}) dépasse l’estimation (${o.goods_est_foreign} ${o.currency}).`);
      }
      note = `Achats payés : ${actual} ${o.currency}` + (note ? ' — ' + note : '');
    } else if (!proof) fail(path, 'Ajoutez une photo de la marchandise récupérée.');
  }
  if (target === 'weighed') {
    const w = num(fd.get('final_weight'));
    if (w <= 0) fail(path, 'Indiquez le poids pesé.');
    if (!proof) fail(path, 'Ajoutez la photo de la balance.');
    sets.push(`final_weight_kg = $${vals.length + 1}`);
    vals.push(w);
    if (w > Number(o.est_weight_kg) + 0.0001) {
      sets.push(`approval_needed = $${vals.length + 1}`);
      vals.push(`Le poids pesé (${w} kg) dépasse le poids estimé (${o.est_weight_kg} kg).`);
    }
    note = `Poids pesé : ${w} kg` + (note ? ' — ' + note : '');
  }
  if (target === 'in_transit') {
    const flight = str(fd.get('flight'));
    if (!flight) fail(path, 'Indiquez le numéro de vol.');
    await qp('UPDATE trips SET flight_number = $1 WHERE id = $2', [flight, o.trip_id]);
    note = `Vol ${flight}` + (note ? ' — ' + note : '');
  }
  if (target === 'ready') {
    const h = str(fd.get('handover'));
    if (!h) fail(path, 'Indiquez le lieu et le créneau de remise.');
    sets.push(`handover_info = $${vals.length + 1}`);
    vals.push(h);
    note = `Remise : ${h}`;
  }
  if (target === 'delivered') {
    const badCodes = await one(
      `SELECT COUNT(*)::int AS c FROM order_events WHERE order_id = $1 AND note = 'Code de remise incorrect saisi' AND created_at > now() - interval '1 hour'`,
      [o.id],
    );
    if (Number(badCodes?.c ?? 0) >= 5) {
      fail(path, 'Trop de tentatives de code erronées pour cette commande. Patientez 1 heure ou contactez CabaHub.');
    }
    if (str(fd.get('code')) !== o.delivery_code) {
      await addEvent(o.id, null, 'Code de remise incorrect saisi', u.id);
      fail(path, 'Code incorrect. Demandez au client le code affiché dans son espace.');
    }
    sets.push('delivered_at = now()');
  }
  sets.push(`status = $${vals.length + 1}`, 'updated_at = now()');
  vals.push(target);
  vals.push(o.id);
  await qp(`UPDATE orders SET ${sets.join(', ')} WHERE id = $${vals.length}`, vals);
  await recalc(o.id);
  await addEvent(o.id, target, note, u.id, proof?.id ?? null);
  await audit(u.id, 'etape_commande', 'order', o.id, { to: target });
  const fresh = await one('SELECT approval_needed FROM orders WHERE id = $1', [o.id]);
  await notify(
    o.client_id,
    fresh?.approval_needed
      ? `${o.number} : un changement de prix attend votre accord.`
      : `${o.number} : ${ORDER_STATUS[target]?.label ?? target}`,
    path,
  );
  if (target === 'delivered') await maybeComplete(o.id);
  done(path, 'Étape enregistrée.');
}

async function maybeComplete(orderId: number) {
  const o = await one('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!o || o.status !== 'delivered') return;
  const open = await one(`SELECT COUNT(*)::int AS c FROM payments WHERE order_id = $1 AND status <> 'confirmed'`, [orderId]);
  if ((open?.c ?? 1) === 0) {
    await qp(`UPDATE orders SET status = 'completed', updated_at = now() WHERE id = $1`, [orderId]);
    await addEvent(orderId, 'completed', 'Commande remise et entièrement payée', null);
    await notify(o.client_id, `${o.number} est terminée. Merci ! Vous pouvez noter l’importateur.`, `/commandes/${orderId}`);
  }
}

export async function toggleItem(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['importer']);
  if (!isAdmin(u) && o.importer_id !== u.id) fail(path, 'Action non autorisée.');
  await qp('UPDATE order_items SET purchased = NOT purchased WHERE id = $1 AND order_id = $2', [Number(fd.get('item_id')), o.id]);
  const back = str(fd.get('back')) || path;
  revalidatePath(back);
  redirect(back);
}

/* ---------------- Client ---------------- */

export async function approveChange(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['client']);
  if (!o.approval_needed) fail(path, 'Rien à approuver.');
  const accept = str(fd.get('decision')) === 'accept';
  if (accept) {
    await qp('UPDATE orders SET approval_needed = NULL, updated_at = now() WHERE id = $1', [o.id]);
    await recalc(o.id);
    await addEvent(o.id, null, 'Le client a accepté : ' + o.approval_needed, u.id);
    await notify(o.importer_id, `${o.number} : le client a accepté le nouveau prix.`, path);
  } else {
    await qp(`UPDATE orders SET status = 'disputed', updated_at = now() WHERE id = $1`, [o.id]);
    await addEvent(o.id, 'disputed', 'Le client refuse : ' + o.approval_needed, u.id);
    await notifyAdmins(`Litige ${o.number} : le client refuse un changement de prix`, path);
    await notify(o.importer_id, `${o.number} : le client refuse le changement. CabaHub va trancher.`, path);
  }
  done(path, accept ? 'Changement accepté.' : 'Refus transmis à CabaHub.');
}

export async function sendProof(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['client']);
  const pay = await one('SELECT * FROM payments WHERE id = $1 AND order_id = $2', [Number(fd.get('payment_id')), o.id]);
  if (!pay || pay.status === 'confirmed') fail(path, 'Paiement introuvable ou déjà confirmé.');
  const method = str(fd.get('method'));
  if (!method) fail(path, 'Indiquez le moyen de paiement.');
  const proof = await saveFile(fd.get('proof'), u.id, 'preuve_paiement', o.id).catch((e) => fail(path, (e as Error).message));
  if (!proof && method !== 'Espèces') fail(path, 'Ajoutez la photo du reçu ou la capture du virement.');
  await qp(`UPDATE payments SET status = 'proof_sent', method = $1, proof_file = $2, note = $3, updated_at = now() WHERE id = $4`, [
    method,
    proof?.id ?? null,
    str(fd.get('note')) || null,
    pay.id,
  ]);
  await addEvent(o.id, null, `Preuve de paiement envoyée (${method})${proof?.duplicate ? ' — ATTENTION : image déjà utilisée' : ''}`, u.id, proof?.id ?? null);
  if (proof?.duplicate) await notifyAdmins(`Preuve de paiement réutilisée sur ${o.number}`, path);
  await notify(o.importer_id, `${o.number} : le client a envoyé une preuve de paiement. Confirmez la réception.`, path);
  done(path, 'Preuve envoyée. L’importateur doit confirmer la réception.');
}

export async function confirmPayment(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['importer']);
  if (!isAdmin(u) && o.importer_id !== u.id) fail(path, 'Action non autorisée.');
  const pay = await one('SELECT * FROM payments WHERE id = $1 AND order_id = $2', [Number(fd.get('payment_id')), o.id]);
  if (!pay) fail(path, 'Paiement introuvable.');
  const decision = str(fd.get('decision'));
  if (decision === 'dispute') {
    await qp(`UPDATE payments SET status = 'disputed', updated_at = now() WHERE id = $1`, [pay.id]);
    await qp(`UPDATE orders SET status = 'disputed', updated_at = now() WHERE id = $1`, [o.id]);
    await addEvent(o.id, 'disputed', 'L’importateur conteste le paiement : ' + (str(fd.get('note')) || 'non reçu'), u.id);
    await notifyAdmins(`Paiement contesté sur ${o.number}`, path);
    await notify(o.client_id, `${o.number} : l’importateur indique ne pas avoir reçu le paiement. CabaHub va vérifier.`, path);
    done(path, 'Contestation envoyée à CabaHub.');
  }
  await qp(`UPDATE payments SET status = 'confirmed', confirmed_by = $1, method = COALESCE(method, $2), updated_at = now() WHERE id = $3`, [
    u.id,
    str(fd.get('method')) || 'Espèces',
    pay.id,
  ]);
  await addEvent(o.id, null, `Paiement ${pay.kind === 'goods' ? 'de l’acompte (avant achat)' : 'du solde (à la remise)'} confirmé : ${pay.amount_da} DA`, u.id);
  if (pay.kind === 'goods' && o.status === 'accepted') {
    await qp(`UPDATE orders SET status = 'goods_paid', updated_at = now() WHERE id = $1`, [o.id]);
    await addEvent(o.id, 'goods_paid', 'L’importateur peut acheter', u.id);
  }
  await recalc(o.id);
  await notify(o.client_id, `${o.number} : votre paiement est confirmé.`, path);
  await maybeComplete(o.id);
  done(path, 'Paiement confirmé.');
}

export async function rateOrder(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['client']);
  if (!['delivered', 'completed'].includes(o.status)) fail(path, 'Vous pourrez noter après la remise.');
  const r = Math.max(1, Math.min(5, num(fd.get('rating'), 5)));
  await qp('UPDATE orders SET rating = $1, rating_comment = $2 WHERE id = $3', [r, str(fd.get('comment')) || null, o.id]);
  await addEvent(o.id, null, `Note du client : ${r}/5`, u.id);
  done(path, 'Merci pour votre note.');
}

export async function reportProblem(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd);
  const reason = str(fd.get('reason'));
  if (!reason) fail(path, 'Décrivez le problème.');
  if (o.status === 'completed' && o.delivered_at && Date.now() - new Date(o.delivered_at).getTime() > 48 * 3600 * 1000 && !isAdmin(u))
    fail(path, 'Le délai de 48 h après la remise est dépassé. Contactez CabaHub.');
  const proof = await saveFile(fd.get('proof'), u.id, 'litige', o.id).catch((e) => fail(path, (e as Error).message));
  await qp(`UPDATE orders SET status = 'disputed', updated_at = now() WHERE id = $1`, [o.id]);
  await addEvent(o.id, 'disputed', 'Problème signalé : ' + reason, u.id, proof?.id ?? null);
  await notifyAdmins(`Litige ouvert sur ${o.number}`, path);
  await notify(u.id === o.client_id ? o.importer_id : o.client_id, `${o.number} : un problème a été signalé. CabaHub va trancher.`, path);
  done(path, 'Problème signalé. La commande est gelée jusqu’à la décision de CabaHub.');
}

export async function cancelOrder(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd);
  if (!isAdmin(u) && !(u.id === o.client_id && o.status === 'open')) fail(path, 'Annulation impossible à ce stade. Contactez CabaHub.');
  await qp(`UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1`, [o.id]);
  await addEvent(o.id, 'cancelled', str(fd.get('reason')) || 'Commande annulée', u.id);
  await audit(u.id, 'commande_annulee', 'order', o.id);
  await notify(u.id === o.client_id ? o.importer_id : o.client_id, `${o.number} a été annulée.`, path);
  done(path, 'Commande annulée.');
}

/* ---------------- Mandat d’achat cacheté ---------------- */

export async function uploadMandate(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['importer']);
  if (!isAdmin(u) && o.importer_id !== u.id) fail(path, 'Action non autorisée.');
  if (o.type === 'transport') fail(path, 'Ce document concerne les achats.');
  const f = await saveFile(fd.get('mandate'), u.id, 'mandat_cachete', o.id).catch((e) => fail(path, (e as Error).message));
  if (!f) fail(path, 'Choisissez le scan ou la photo du document cacheté.');
  await qp('UPDATE orders SET mandate_file = $1, updated_at = now() WHERE id = $2', [f.id, o.id]);
  await addEvent(o.id, null, 'Bon de commande signé et cacheté ajouté par l’importateur', u.id, f.id);
  await notify(o.client_id, `Le bon de commande cacheté de ${o.number} est disponible`, path);
  done(path, 'Document cacheté enregistré. Vous pouvez acheter.');
}

/* ---------------- Confirmation des commandes sans compte ---------------- */

export async function confirmGuestOrder(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd);
  if (!isAdmin(u)) fail(path, 'Action réservée à CabaHub.');
  await qp('UPDATE orders SET guest_confirmed_at = now() WHERE id = $1', [o.id]);
  await addEvent(o.id, null, 'Commande confirmée avec le client par CabaHub (' + (str(fd.get('channel')) || 'téléphone') + ')', u.id);
  // Meta : commande confirmée après l’appel (la conversion la plus fiable pour optimiser les publicités).
  const meta = await orderMetaData(o.id);
  if (meta) await sendMetaEvent({ name: 'CommandeConfirmee', eventId: `confirm-${o.id}`, actionSource: 'phone_call', fromRequest: false, extraUser: meta.ctx, custom: meta.custom, user: meta.user });
  if (o.importer_id) await notify(o.importer_id, `Commande ${o.number} confirmée par CabaHub : vous pouvez l’accepter`, path);
  else if (o.trip_id) {
    const t = await one('SELECT importer_id FROM trips WHERE id = $1', [o.trip_id]);
    if (t) await notify(t.importer_id, `Commande ${o.number} confirmée par CabaHub : vous pouvez l’accepter`, path);
  }
  done(path, 'Commande confirmée. L’importateur est prévenu.');
}

/* ---------------- Messagerie et contacts ---------------- */

export async function sendMessage(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd);
  const body = str(fd.get('body'));
  const att = await saveFile(fd.get('file'), u.id, 'piece_message', o.id).catch((e) => fail(path, (e as Error).message));
  if (!body && !att) redirect(path + '#messages');
  const admin = isAdmin(u);
  const m = admin || o.contact_shared ? { text: body, masked: false } : maskContacts(body);
  await qp('INSERT INTO messages (order_id, sender_id, body, original_body, masked, file_id) VALUES ($1,$2,$3,$4,$5,$6)', [
    o.id,
    u.id,
    m.text || '📎 Pièce jointe',
    m.masked ? body : null,
    m.masked,
    att?.id ?? null,
  ]);
  if (m.masked) {
    await qp('UPDATE users SET contact_violations = contact_violations + 1 WHERE id = $1', [u.id]);
    await audit(u.id, 'coordonnees_masquees', 'order', o.id, { original: body });
    await notifyAdmins(`Tentative de partage de coordonnées sur ${o.number}`, '/admin/messages');
  }
  const other = u.id === o.client_id ? o.importer_id : u.id === o.importer_id ? o.client_id : null;
  if (admin) {
    await notify(o.client_id, `Message de CabaHub sur ${o.number}`, path + '#messages');
    await notify(o.importer_id, `Message de CabaHub sur ${o.number}`, path + '#messages');
  } else await notify(other, `Nouveau message sur ${o.number}`, path + '#messages');
  revalidatePath(path);
  redirect(path + (m.masked ? '?err=' + encodeURIComponent('Les coordonnées ont été masquées. Demandez le partage à CabaHub si besoin.') : '') + '#messages');
}

export async function requestContact(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd, ['client', 'importer']);
  if (o.contact_shared) fail(path, 'Les coordonnées sont déjà partagées.');
  const pending = await one(`SELECT id FROM contact_requests WHERE order_id = $1 AND status = 'pending'`, [o.id]);
  if (pending) fail(path, 'Une demande est déjà en cours.');
  await qp('INSERT INTO contact_requests (order_id, requested_by, reason) VALUES ($1,$2,$3)', [o.id, u.id, str(fd.get('reason')) || null]);
  await notifyAdmins(`Demande de partage de coordonnées sur ${o.number}`, '/admin/contacts');
  done(path, 'Demande envoyée à CabaHub.');
}

/* ---------------- Admin sur commande ---------------- */

export async function adminOrderUpdate(fd: FormData) {
  const { u, o, path } = await getOrderFor(fd);
  if (!isAdmin(u)) fail(path, 'Réservé à l’admin.');
  const what = str(fd.get('what'));
  if (what === 'adjust') {
    const amount = num(fd.get('adjustment'));
    const reason = str(fd.get('reason'));
    if (!reason) fail(path, 'Le motif est obligatoire.');
    await qp('UPDATE orders SET adjustment_da = $1, adjustment_reason = $2 WHERE id = $3', [amount, reason, o.id]);
    await recalc(o.id);
    await addEvent(o.id, null, `Ajustement de prix par CabaHub : ${amount} DA (${reason})`, u.id);
    await notify(o.client_id, `${o.number} : CabaHub a ajusté le prix.`, path);
  } else if (what === 'status') {
    const st = str(fd.get('status'));
    if (!ORDER_STATUS[st]) fail(path, 'Statut inconnu.');
    await qp('UPDATE orders SET status = $1, approval_needed = CASE WHEN $1 = $2 THEN approval_needed ELSE NULL END, updated_at = now(), delivered_at = CASE WHEN $1 IN (\'delivered\',\'completed\') AND delivered_at IS NULL THEN now() ELSE delivered_at END WHERE id = $3', [st, o.status, o.id]);
    if (!['open', 'cancelled'].includes(st) && o.importer_id) await ensurePayments(o.id);
    await addEvent(o.id, st, 'Statut changé par CabaHub' + (str(fd.get('reason')) ? ' : ' + str(fd.get('reason')) : ''), u.id);
    await notify(o.client_id, `${o.number} : ${ORDER_STATUS[st].label}`, path);
    await notify(o.importer_id, `${o.number} : ${ORDER_STATUS[st].label}`, path);
  } else if (what === 'contact') {
    const share = str(fd.get('share')) === '1';
    await qp('UPDATE orders SET contact_shared = $1 WHERE id = $2', [share, o.id]);
    await addEvent(o.id, null, share ? 'Coordonnées partagées par CabaHub' : 'Partage des coordonnées retiré', u.id);
    if (share) {
      await notify(o.client_id, `${o.number} : CabaHub a autorisé le partage des coordonnées.`, path);
      await notify(o.importer_id, `${o.number} : CabaHub a autorisé le partage des coordonnées.`, path);
    }
  } else if (what === 'payment') {
    const pay = await one('SELECT * FROM payments WHERE id = $1 AND order_id = $2', [Number(fd.get('payment_id')), o.id]);
    const st = str(fd.get('pay_status'));
    if (!pay || !['due', 'proof_sent', 'confirmed', 'disputed'].includes(st)) fail(path, 'Paiement introuvable.');
    await qp('UPDATE payments SET status = $1, confirmed_by = $2, updated_at = now() WHERE id = $3', [st, u.id, pay.id]);
    if (pay.kind === 'goods' && st === 'confirmed' && o.status === 'accepted')
      await qp(`UPDATE orders SET status = 'goods_paid' WHERE id = $1`, [o.id]);
    await recalc(o.id);
    await addEvent(o.id, null, `Paiement marqué « ${st} » par CabaHub`, u.id);
    await maybeComplete(o.id);
  }
  await audit(u.id, 'admin_commande_' + what, 'order', o.id, Object.fromEntries([...fd.entries()].filter(([k]) => typeof fd.get(k) === 'string')));
  done(path, 'Modification enregistrée.');
}
