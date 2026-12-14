'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isAdmin, requireUser } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { getSettings, importerBalance, resolvePricing } from '@/lib/pricing';
import { audit, notify, notifyAdmins, num, saveFile, str } from '@/lib/util';

function fail(path: string, msg: string): never {
  redirect(`${path}${path.includes('?') ? '&' : '?'}err=${encodeURIComponent(msg)}`);
}
function done(path: string, msg: string): never {
  revalidatePath(path);
  redirect(`${path}${path.includes('?') ? '&' : '?'}ok=${encodeURIComponent(msg)}`);
}

export async function createTrip(fd: FormData) {
  const u = await requireUser(['importer']);
  const admin = isAdmin(u);
  const formPath = str(fd.get('form_path')) || '/importateur/voyages/nouveau';
  const importerId = admin ? Number(fd.get('importer_id')) : u.id;
  const imp = await one(`SELECT * FROM users WHERE id = $1 AND role = 'importer'`, [importerId]);
  if (!imp) fail(formPath, 'Choisissez un importateur.');
  if (!admin) {
    const s = await getSettings();
    const bal = await importerBalance(u.id, s.settlement_days);
    if (bal.overdue > 0) fail(formPath, 'Votre solde CabaHub est en retard. Réglez-le pour publier un nouveau voyage.');
  }
  const routeId = Number(fd.get('route_id'));
  const route = await one('SELECT * FROM routes WHERE id = $1 AND active', [routeId]);
  if (!route) fail(formPath, 'Choisissez un trajet ouvert.');
  const dep = str(fd.get('depart_date'));
  const arr = str(fd.get('arrive_date'));
  const deadline = str(fd.get('order_deadline'));
  if (!dep || !arr || !deadline) fail(formPath, 'Indiquez les dates.');
  if (arr < dep) fail(formPath, 'La date d’arrivée doit être après le départ.');
  if (deadline > arr) fail(formPath, 'La date limite de commande doit être avant l’arrivée.');
  const cap = num(fd.get('capacity_kg'));
  if (cap <= 0) fail(formPath, 'Indiquez votre capacité en kg.');
  const transport = fd.get('accepts_transport') === 'on';
  const buy = fd.get('accepts_buy') === 'on';
  if (!transport && !buy) fail(formPath, 'Acceptez au moins un service.');
  const status = admin || imp.verified ? 'published' : 'pending';
  const t = await one(
    `INSERT INTO trips (importer_id, route_id, depart_date, arrive_date, order_deadline, capacity_kg, accepts_transport, accepts_buy,
       buy_budget_eur, categories, handover_place, status, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [importerId, routeId, dep, arr, deadline, cap, transport, buy, buy ? num(fd.get('buy_budget')) : 0, str(fd.get('categories')) || null,
      str(fd.get('handover_place')) || null, status, u.id],
  );
  if (str(fd.get('china_address'))) await qp('UPDATE trips SET china_address = $1 WHERE id = $2', [str(fd.get('china_address')).slice(0, 500), t!.id]);
  await audit(u.id, 'voyage_cree', 'trip', t!.id, { importerId, status });
  if (status === 'pending') await notifyAdmins(`Voyage à valider (${imp.company})`, `/admin/voyages`);
  if (admin) await notify(importerId, 'CabaHub a créé un voyage pour vous.', `/voyages-gestion/${t!.id}`);
  redirect(`/voyages-gestion/${t!.id}?ok=${encodeURIComponent(status === 'pending' ? 'Voyage enregistré. Il sera publié après vérification de votre identité par CabaHub.' : 'Voyage publié.')}`);
}

export async function updateTrip(fd: FormData) {
  const u = await requireUser(['importer']);
  const id = Number(fd.get('trip_id'));
  const t = await one('SELECT * FROM trips WHERE id = $1', [id]);
  const path = `/voyages-gestion/${id}`;
  if (!t || (!isAdmin(u) && t.importer_id !== u.id)) redirect('/espace');
  const what = str(fd.get('what'));
  if (what === 'capacity') {
    const cap = num(fd.get('capacity_kg'));
    if (cap <= 0) fail(path, 'Capacité invalide.');
    await qp('UPDATE trips SET capacity_kg = $1, buy_budget_eur = $2, handover_place = $3, flight_number = $4, china_address = $6 WHERE id = $5', [
      cap, num(fd.get('buy_budget')), str(fd.get('handover_place')) || null, str(fd.get('flight_number')) || null, id, str(fd.get('china_address')).slice(0, 500) || null,
    ]);
  } else if (what === 'status') {
    const st = str(fd.get('status'));
    const allowed = isAdmin(u) ? ['pending', 'published', 'full', 'in_transit', 'delivered', 'cancelled'] : ['published', 'full', 'in_transit', 'delivered', 'cancelled'];
    if (!allowed.includes(st)) fail(path, 'Statut non autorisé.');
    if (t.status === 'pending' && !isAdmin(u)) fail(path, 'Ce voyage attend la validation de CabaHub.');
    if (st === 'cancelled') {
      const active = await one(`SELECT COUNT(*)::int AS c FROM orders WHERE trip_id = $1 AND status NOT IN ('open','cancelled','completed')`, [id]);
      if ((active?.c ?? 0) > 0 && !isAdmin(u)) fail(path, 'Des commandes acceptées sont en cours : contactez CabaHub pour annuler.');
      const opens = await qp(`SELECT id, client_id, number FROM orders WHERE trip_id = $1 AND status = 'open'`, [id]);
      for (const o of opens) {
        await qp('UPDATE orders SET trip_id = NULL, importer_id = NULL WHERE id = $1', [o.id]);
        await notify(o.client_id, `Le voyage de ${o.number} est annulé. Votre commande reste ouverte aux autres importateurs.`, `/commandes/${o.id}`);
      }
    }
    await qp('UPDATE trips SET status = $1 WHERE id = $2', [st, id]);
    if (isAdmin(u) && st === 'published' && t.status === 'pending') await notify(t.importer_id, 'Votre voyage est validé et publié.', path);
  }
  await audit(u.id, 'voyage_modifie', 'trip', id, { what });
  done(path, 'Voyage mis à jour.');
}

export async function createPriceRequest(fd: FormData) {
  const u = await requireUser(['importer']);
  if (u.role !== 'importer') fail('/importateur/prix', 'Réservé aux importateurs.');
  const routeId = Number(fd.get('route_id'));
  const field = str(fd.get('field'));
  if (!['importer_rate_da', 'purchase_pct'].includes(field)) fail('/importateur/prix', 'Élément inconnu.');
  const pending = await one(`SELECT id FROM price_requests WHERE importer_id = $1 AND route_id = $2 AND status IN ('pending','countered')`, [u.id, routeId]);
  if (pending) fail('/importateur/prix', 'Vous avez déjà une demande en cours sur ce trajet.');
  const pricing = await resolvePricing({ routeId, importerId: u.id });
  if (!pricing) fail('/importateur/prix', 'Trajet introuvable.');
  const current = field === 'importer_rate_da' ? pricing.importerRateDa : pricing.purchasePct;
  const requested = num(fd.get('requested_value'));
  if (requested <= 0) fail('/importateur/prix', 'Indiquez la valeur demandée.');
  const reason = str(fd.get('reason_category'));
  const file = await saveFile(fd.get('proof'), u.id, 'justificatif_prix').catch((e) => fail('/importateur/prix', (e as Error).message));
  if (!file && reason !== 'Autre') fail('/importateur/prix', 'Un justificatif est obligatoire (sauf pour le motif « Autre »).');
  const r = await one(
    `INSERT INTO price_requests (importer_id, route_id, field, current_value, requested_value, reason_category, justification, file_id, scope)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [u.id, routeId, field, current, requested, reason, str(fd.get('justification')) || null, file?.id ?? null, str(fd.get('scope')) === 'route' ? 'route' : 'importer'],
  );
  await audit(u.id, 'demande_prix', 'price_request', r!.id);
  await notifyAdmins(`Demande de changement de prix de ${u.company}`, '/admin/demandes-prix');
  done('/importateur/prix', 'Demande envoyée. CabaHub répond sous 48 h.');
}

export async function answerCounter(fd: FormData) {
  const u = await requireUser(['importer']);
  const r = await one(`SELECT * FROM price_requests WHERE id = $1 AND importer_id = $2 AND status = 'countered'`, [Number(fd.get('request_id')), u.id]);
  if (!r) fail('/importateur/prix', 'Demande introuvable.');
  const accept = str(fd.get('decision')) === 'accept';
  await qp('UPDATE price_requests SET status = $1 WHERE id = $2', [accept ? 'counter_accepted' : 'counter_refused', r.id]);
  if (accept) {
    await qp(
      `INSERT INTO price_overrides (route_id, importer_id, field, value, reason, created_by) VALUES ($1,$2,$3,$4,$5,$6)`,
      [r.route_id, r.scope === 'route' ? null : u.id, r.field, r.counter_value, 'Contre-proposition acceptée (demande #' + r.id + ')', u.id],
    );
  }
  await audit(u.id, accept ? 'contre_proposition_acceptee' : 'contre_proposition_refusee', 'price_request', r.id);
  await notifyAdmins(`${u.company} a ${accept ? 'accepté' : 'refusé'} la contre-proposition`, '/admin/demandes-prix');
  done('/importateur/prix', accept ? 'Nouveau tarif appliqué.' : 'Réponse envoyée.');
}

export async function submitSettlement(fd: FormData) {
  const u = await requireUser(['importer']);
  const amount = num(fd.get('amount'));
  if (amount <= 0) fail('/importateur/solde', 'Indiquez le montant réglé.');
  const method = str(fd.get('method'));
  const file = await saveFile(fd.get('proof'), u.id, 'reglement').catch((e) => fail('/importateur/solde', (e as Error).message));
  if (!file) fail('/importateur/solde', 'Ajoutez la preuve du règlement.');
  const r = await one('INSERT INTO settlements (importer_id, amount_da, method, proof_file, note) VALUES ($1,$2,$3,$4,$5) RETURNING id', [
    u.id, amount, method || null, file.id, str(fd.get('note')) || null,
  ]);
  if (file.duplicate) await notifyAdmins(`Preuve de règlement réutilisée par ${u.company}`, '/admin/soldes');
  await audit(u.id, 'reglement_envoye', 'settlement', r!.id, { amount });
  await notifyAdmins(`Règlement de ${amount} DA envoyé par ${u.company}`, '/admin/soldes');
  done('/importateur/solde', 'Règlement envoyé. CabaHub va le valider.');
}

/** Un importateur propose une nouvelle destination : elle reste fermée jusqu’à validation et tarification par CabaHub. */
export async function proposeRoute(fd: FormData) {
  const u = await requireUser(['importer']);
  const back = '/importateur/prix';
  const origin = str(fd.get('origin_city'));
  const country = str(fd.get('origin_country'));
  const dest = str(fd.get('dest_city')) || 'Alger';
  const currency = str(fd.get('currency'));
  const rate = num(fd.get('proposed_rate_da'));
  if (origin.length < 2 || country.length < 2) fail(back, 'Indiquez la ville et le pays de départ.');
  if (!(rate > 0)) fail(back, 'Indiquez le tarif au kg que vous proposez.');
  const cur = await one('SELECT code FROM currencies WHERE code = $1', [currency]);
  if (!cur) fail(back, 'Choisissez la devise utilisée sur place.');
  const dup = await one(
    `SELECT id, approval FROM routes WHERE lower(origin_city) = lower($1) AND lower(dest_city) = lower($2) AND approval <> 'refused'`,
    [origin, dest],
  );
  if (dup) fail(back, dup.approval === 'pending' ? 'Cette destination est déjà en attente de validation.' : 'Ce trajet existe déjà : choisissez-le pour votre voyage.');
  const open = await one(`SELECT COUNT(*)::int AS c FROM routes WHERE proposed_by = $1 AND approval = 'pending'`, [u.id]);
  if (Number(open?.c ?? 0) >= 5) fail(back, 'Vous avez déjà 5 propositions en attente.');
  const r = await one(
    `INSERT INTO routes (origin_city, origin_country, dest_city, currency, importer_rate_da, active, approval, proposed_by, proposed_rate_da, proposal_note)
     VALUES ($1,$2,$3,$4,$5,false,'pending',$6,$5,$7) RETURNING id`,
    [origin, country, dest, currency, rate, u.id, str(fd.get('note')) || null],
  );
  await audit(u.id, 'destination_proposee', 'route', r!.id, { origin, dest, rate });
  await notifyAdmins(`Nouvelle destination proposée : ${origin} → ${dest} (${rate} DA/kg) par ${u.company ?? u.full_name}`, '/admin/prix#propositions');
  done(back, 'Destination proposée. CabaHub vérifie et fixe le prix, vous serez prévenu.');
}
