'use server';

import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { audit, normPhone, notify, num, str } from '@/lib/util';

function fail(path: string, msg: string): never {
  redirect(`${path}${path.includes('?') ? '&' : '?'}err=${encodeURIComponent(msg)}`);
}
function done(path: string, msg: string): never {
  revalidatePath(path);
  redirect(`${path}${path.includes('?') ? '&' : '?'}ok=${encodeURIComponent(msg)}`);
}

/* ---------- Paramètres et champs ---------- */

export async function saveSettings(fd: FormData) {
  const u = await requireAdmin();
  const rows = await qp('SELECT key, value FROM settings');
  const changes: Record<string, [number, number]> = {};
  for (const r of rows) {
    if (!fd.has(r.key)) continue;
    const v = num(fd.get(r.key), Number(r.value));
    if (v !== Number(r.value)) {
      await qp('UPDATE settings SET value = $1, updated_at = now() WHERE key = $2', [v, r.key]);
      changes[r.key] = [Number(r.value), v];
    }
  }
  await audit(u.id, 'parametres_modifies', 'settings', null, changes);
  done('/admin/parametres', 'Paramètres enregistrés.');
}

export async function toggleField(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id'));
  const what = str(fd.get('what'));
  if (what === 'required') await qp('UPDATE field_rules SET required = NOT required, enabled = true WHERE id = $1 AND NOT locked', [id]);
  if (what === 'enabled') await qp('UPDATE field_rules SET enabled = NOT enabled, required = CASE WHEN enabled THEN false ELSE required END WHERE id = $1 AND NOT locked', [id]);
  if (what === 'delete') await qp('DELETE FROM field_rules WHERE id = $1 AND NOT builtin', [id]);
  await audit(u.id, 'champ_' + what, 'field_rule', id);
  done('/admin/parametres', 'Champ mis à jour.');
}

export async function addField(fd: FormData) {
  const u = await requireAdmin();
  const label = str(fd.get('label'));
  const role = str(fd.get('role')) === 'importer' ? 'importer' : 'client';
  if (!label) fail('/admin/parametres', 'Donnez un nom au champ.');
  const key = 'x_' + label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').slice(0, 40);
  await qp(
    `INSERT INTO field_rules (role, field_key, label, field_type, builtin, enabled, required, sort) VALUES ($1,$2,$3,$4,false,true,$5,200)
     ON CONFLICT (role, field_key) DO NOTHING`,
    [role, key, label, str(fd.get('type')) === 'file' ? 'file' : 'text', fd.get('required') === 'on'],
  );
  await audit(u.id, 'champ_ajoute', 'field_rule', null, { role, label });
  done('/admin/parametres', 'Champ ajouté.');
}

/* ---------- Devises ---------- */

export async function updateRates(fd: FormData) {
  const u = await requireAdmin();
  const cur = await qp('SELECT code, rate_da FROM currencies');
  for (const c of cur) {
    if (!fd.has('rate_' + c.code)) continue;
    const v = num(fd.get('rate_' + c.code));
    if (v > 0 && v !== Number(c.rate_da)) {
      await qp('UPDATE currencies SET rate_da = $1, updated_at = now(), updated_by = $2 WHERE code = $3', [v, u.id, c.code]);
      await qp('INSERT INTO rate_history (code, rate_da, by_user) VALUES ($1,$2,$3)', [c.code, v, u.id]);
      await audit(u.id, 'taux_modifie', 'currency', null, { code: c.code, from: Number(c.rate_da), to: v });
    } else if (v > 0) {
      await qp('UPDATE currencies SET updated_at = now(), updated_by = $1 WHERE code = $2', [u.id, c.code]);
    }
  }
  const back = str(fd.get('back')) || '/admin/devises';
  done(back, 'Taux enregistrés.');
}

export async function addCurrency(fd: FormData) {
  const u = await requireAdmin();
  const code = str(fd.get('code')).toUpperCase().slice(0, 5);
  const name = str(fd.get('name'));
  const rate = num(fd.get('rate'));
  if (!code || !name || rate <= 0) fail('/admin/devises', 'Code, nom et taux obligatoires.');
  await qp('INSERT INTO currencies (code, name, rate_da, updated_by) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING', [code, name, rate, u.id]);
  await qp('INSERT INTO rate_history (code, rate_da, by_user) VALUES ($1,$2,$3)', [code, rate, u.id]);
  await audit(u.id, 'devise_ajoutee', 'currency', null, { code });
  done('/admin/devises', 'Devise ajoutée.');
}

/* ---------- Trajets et grille ---------- */

const optNum = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === '' ? null : num(v));

export async function saveRoute(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || null;
  const vals = [
    str(fd.get('origin_city')), str(fd.get('origin_country')), str(fd.get('dest_city')) || 'Alger', str(fd.get('currency')) || 'EUR',
    num(fd.get('importer_rate_da')), optNum(fd.get('margin_pct')), optNum(fd.get('purchase_pct')), optNum(fd.get('service_fee_da')),
    fd.get('active') === 'on',
  ];
  if (!vals[0] || !vals[1] || Number(vals[4]) <= 0) fail('/admin/prix', 'Ville, pays et tarif obligatoires.');
  if (id) {
    const before = await one('SELECT * FROM routes WHERE id = $1', [id]);
    await qp(
      `UPDATE routes SET origin_city=$1, origin_country=$2, dest_city=$3, currency=$4, importer_rate_da=$5, margin_pct=$6, purchase_pct=$7, service_fee_da=$8, active=$9 WHERE id=$10`,
      [...vals, id],
    );
    await audit(u.id, 'trajet_modifie', 'route', id, { before, after: vals });
    if (before && Number(before.importer_rate_da) !== Number(vals[4])) {
      const imps = await qp(`SELECT DISTINCT importer_id FROM trips WHERE route_id = $1 AND status IN ('published','full','pending')`, [id]);
      for (const i of imps) await notify(i.importer_id, `Le tarif du trajet ${vals[0]} → ${vals[2]} passe à ${vals[4]} DA/kg pour les nouvelles commandes.`, '/importateur/prix');
    }
  } else {
    const r = await one(
      `INSERT INTO routes (origin_city, origin_country, dest_city, currency, importer_rate_da, margin_pct, purchase_pct, service_fee_da, active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      vals,
    );
    await audit(u.id, 'trajet_cree', 'route', r!.id);
  }
  done('/admin/prix', 'Trajet enregistré.');
}

export async function bulkAdjust(fd: FormData) {
  const u = await requireAdmin();
  const pct = num(fd.get('pct'));
  const country = str(fd.get('country'));
  if (!pct) fail('/admin/prix', 'Indiquez un pourcentage.');
  const rows = await qp(
    `UPDATE routes SET importer_rate_da = ROUND(importer_rate_da * (1 + $1 / 100.0)) WHERE active ${country ? 'AND origin_country = $2' : ''} RETURNING id, origin_city, importer_rate_da`,
    country ? [pct, country] : [pct],
  );
  await audit(u.id, 'grille_ajustee', 'route', null, { pct, country, routes: rows.map((r) => r.id) });
  done('/admin/prix', `${rows.length} trajet(s) ajusté(s) de ${pct} %.`);
}

export async function addOverride(fd: FormData) {
  const u = await requireAdmin();
  const field = str(fd.get('field'));
  if (!['importer_rate_da', 'margin_pct', 'purchase_pct', 'service_fee_da'].includes(field)) fail('/admin/prix', 'Réglage inconnu.');
  const value = num(fd.get('value'), NaN);
  if (!Number.isFinite(value)) fail('/admin/prix', 'Valeur invalide.');
  const r = await one(
    `INSERT INTO price_overrides (route_id, importer_id, client_id, field, value, starts_on, ends_on, reason, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      Number(fd.get('route_id')) || null, Number(fd.get('importer_id')) || null, Number(fd.get('client_id')) || null, field, value,
      str(fd.get('starts_on')) || null, str(fd.get('ends_on')) || null, str(fd.get('reason')) || null, u.id,
    ],
  );
  await audit(u.id, 'regle_prix_ajoutee', 'price_override', r!.id);
  const imp = Number(fd.get('importer_id'));
  if (imp) await notify(imp, 'CabaHub a mis à jour un de vos tarifs.', '/importateur/prix');
  done('/admin/prix', 'Règle de prix ajoutée.');
}

export async function toggleOverride(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id'));
  await qp('UPDATE price_overrides SET active = NOT active WHERE id = $1', [id]);
  await audit(u.id, 'regle_prix_basculee', 'price_override', id);
  done('/admin/prix', 'Règle mise à jour.');
}

/* ---------- Demandes ---------- */

export async function decidePriceRequest(fd: FormData) {
  const u = await requireAdmin();
  const r = await one(`SELECT * FROM price_requests WHERE id = $1 AND status = 'pending'`, [Number(fd.get('id'))]);
  if (!r) fail('/admin/demandes-prix', 'Demande introuvable ou déjà traitée.');
  const decision = str(fd.get('decision'));
  const note = str(fd.get('note')) || null;
  if (decision === 'accept') {
    if (r.scope === 'route' && r.field === 'importer_rate_da') {
      await qp('UPDATE routes SET importer_rate_da = $1 WHERE id = $2', [r.requested_value, r.route_id]);
    } else if (r.scope === 'route') {
      await qp('UPDATE routes SET purchase_pct = $1 WHERE id = $2', [r.requested_value, r.route_id]);
    } else {
      await qp(`INSERT INTO price_overrides (route_id, importer_id, field, value, reason, created_by) VALUES ($1,$2,$3,$4,$5,$6)`, [
        r.route_id, r.importer_id, r.field, r.requested_value, `Demande #${r.id} acceptée : ${r.reason_category}`, u.id,
      ]);
    }
    await qp(`UPDATE price_requests SET status = 'accepted', admin_note = $1, decided_by = $2, decided_at = now() WHERE id = $3`, [note, u.id, r.id]);
    await notify(r.importer_id, 'Votre demande de changement de prix est acceptée.', '/importateur/prix');
  } else if (decision === 'counter') {
    const cv = num(fd.get('counter_value'));
    if (cv <= 0) fail('/admin/demandes-prix', 'Indiquez la contre-proposition.');
    await qp(`UPDATE price_requests SET status = 'countered', counter_value = $1, admin_note = $2, decided_by = $3, decided_at = now() WHERE id = $4`, [cv, note, u.id, r.id]);
    await notify(r.importer_id, `CabaHub vous fait une contre-proposition : ${cv}.`, '/importateur/prix');
  } else {
    await qp(`UPDATE price_requests SET status = 'refused', admin_note = $1, decided_by = $2, decided_at = now() WHERE id = $3`, [note, u.id, r.id]);
    await notify(r.importer_id, 'Votre demande de changement de prix est refusée. Le prix de la grille reste.', '/importateur/prix');
  }
  await audit(u.id, 'demande_prix_' + decision, 'price_request', r.id, { note });
  done('/admin/demandes-prix', 'Décision enregistrée.');
}

export async function decideContact(fd: FormData) {
  const u = await requireAdmin();
  const r = await one(`SELECT cr.*, o.number, o.client_id, o.importer_id FROM contact_requests cr JOIN orders o ON o.id = cr.order_id WHERE cr.id = $1`, [Number(fd.get('id'))]);
  if (!r) fail('/admin/contacts', 'Demande introuvable.');
  const ok = str(fd.get('decision')) === 'approve';
  await qp('UPDATE contact_requests SET status = $1, decided_by = $2 WHERE id = $3', [ok ? 'approved' : 'rejected', u.id, r.id]);
  if (ok) await qp('UPDATE orders SET contact_shared = true WHERE id = $1', [r.order_id]);
  await qp('INSERT INTO order_events (order_id, note, actor_id) VALUES ($1,$2,$3)', [r.order_id, ok ? 'Partage des coordonnées autorisé par CabaHub' : 'Partage des coordonnées refusé par CabaHub', u.id]);
  for (const id of [r.client_id, r.importer_id]) await notify(id, `${r.number} : partage des coordonnées ${ok ? 'autorisé' : 'refusé'} par CabaHub.`, `/commandes/${r.order_id}`);
  await audit(u.id, ok ? 'contact_autorise' : 'contact_refuse', 'order', r.order_id);
  done('/admin/contacts', 'Décision enregistrée.');
}

export async function decideSettlement(fd: FormData) {
  const u = await requireAdmin();
  const r = await one(`SELECT * FROM settlements WHERE id = $1`, [Number(fd.get('id'))]);
  if (!r) fail('/admin/soldes', 'Règlement introuvable.');
  const ok = str(fd.get('decision')) === 'validate';
  await qp('UPDATE settlements SET status = $1, validated_by = $2, note = COALESCE($3, note) WHERE id = $4', [ok ? 'validated' : 'rejected', u.id, str(fd.get('note')) || null, r.id]);
  await notify(r.importer_id, `Votre règlement de ${r.amount_da} DA est ${ok ? 'validé' : 'refusé'}.`, '/importateur/solde');
  await audit(u.id, ok ? 'reglement_valide' : 'reglement_refuse', 'settlement', r.id);
  done('/admin/soldes', 'Décision enregistrée.');
}

export async function recordSettlement(fd: FormData) {
  const u = await requireAdmin();
  const imp = Number(fd.get('importer_id'));
  const amount = num(fd.get('amount'));
  if (!imp || amount <= 0) fail('/admin/soldes', 'Importateur et montant obligatoires.');
  await qp(`INSERT INTO settlements (importer_id, amount_da, method, status, note, validated_by) VALUES ($1,$2,$3,'validated',$4,$5)`, [
    imp, amount, str(fd.get('method')) || null, str(fd.get('note')) || 'Saisi par CabaHub', u.id,
  ]);
  await notify(imp, `CabaHub a enregistré votre règlement de ${amount} DA.`, '/importateur/solde');
  await audit(u.id, 'reglement_saisi', 'user', imp, { amount });
  done('/admin/soldes', 'Règlement enregistré.');
}

/* ---------- Utilisateurs ---------- */

export async function updateUser(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id'));
  const target = await one('SELECT * FROM users WHERE id = $1', [id]);
  const path = `/admin/utilisateurs/${id}`;
  if (!target) fail('/admin/utilisateurs', 'Utilisateur introuvable.');
  if (target.role === 'superadmin' && u.role !== 'superadmin') fail(path, 'Seul le super admin peut modifier ce compte.');
  const what = str(fd.get('what'));
  if (what === 'verify') {
    await qp('UPDATE users SET verified = NOT verified WHERE id = $1', [id]);
    if (!target.verified) {
      await notify(id, 'Votre compte est vérifié par CabaHub.', '/profil');
      if (target.role === 'importer') {
        const pend = await qp(`UPDATE trips SET status = 'published' WHERE importer_id = $1 AND status = 'pending' RETURNING id`, [id]);
        if (pend.length) await notify(id, `${pend.length} voyage(s) publié(s).`, '/importateur/voyages');
      }
    }
  } else if (what === 'status') {
    const st = str(fd.get('status'));
    if (!['active', 'suspended', 'blacklisted'].includes(st)) fail(path, 'Statut inconnu.');
    if (target.role === 'superadmin') fail(path, 'Le super admin ne peut pas être suspendu.');
    await qp('UPDATE users SET status = $1 WHERE id = $2', [st, id]);
    if (st === 'blacklisted')
      await qp('INSERT INTO blacklist (phone, id_card_number, reason, created_by) VALUES ($1,$2,$3,$4)', [target.phone, target.id_card_number, str(fd.get('reason')) || null, u.id]);
  } else if (what === 'details') {
    await qp('UPDATE users SET company = $1, purchase_cap_eur = $2, admin_note = $3, phone = $4, email = $5 WHERE id = $6', [
      str(fd.get('company')) || target.company, num(fd.get('purchase_cap_eur'), Number(target.purchase_cap_eur)), str(fd.get('admin_note')) || null,
      str(fd.get('phone')) ? normPhone(str(fd.get('phone'))) : target.phone, str(fd.get('email')).toLowerCase() || null, id,
    ]);
  } else if (what === 'password') {
    const pw = str(fd.get('password'));
    if (pw.length < 8) fail(path, 'Au moins 8 caractères.');
    await qp('UPDATE users SET password_hash = $1, must_change_password = true WHERE id = $2', [await bcrypt.hash(pw, 10), id]);
  } else if (what === 'role') {
    if (u.role !== 'superadmin') fail(path, 'Seul le super admin peut changer les rôles.');
    const role = str(fd.get('role'));
    if (!['admin', 'client', 'importer'].includes(role) || target.role === 'superadmin') fail(path, 'Rôle non autorisé.');
    await qp('UPDATE users SET role = $1 WHERE id = $2', [role, id]);
  }
  await audit(u.id, 'utilisateur_' + what, 'user', id, what === 'password' ? null : Object.fromEntries([...fd.entries()].filter(([k]) => typeof fd.get(k) === 'string' && k !== 'password')));
  done(path, 'Utilisateur mis à jour.');
}

export async function createUserByAdmin(fd: FormData) {
  const u = await requireAdmin();
  const role = str(fd.get('role'));
  if (!['client', 'importer', 'admin'].includes(role)) fail('/admin/utilisateurs', 'Rôle inconnu.');
  if (role === 'admin' && u.role !== 'superadmin') fail('/admin/utilisateurs', 'Seul le super admin peut créer des admins.');
  const phone = str(fd.get('phone')) ? normPhone(str(fd.get('phone'))) : null;
  const email = str(fd.get('email')).toLowerCase() || null;
  const company = str(fd.get('company'));
  const pw = str(fd.get('password'));
  if (!company || (!phone && !email) || pw.length < 8) fail('/admin/utilisateurs', 'Société, téléphone ou e-mail, et mot de passe (8 caractères min.) obligatoires.');
  if (phone && (await one('SELECT id FROM users WHERE phone = $1', [phone]))) fail('/admin/utilisateurs', 'Ce téléphone existe déjà.');
  if (email && (await one('SELECT id FROM users WHERE lower(email) = $1', [email]))) fail('/admin/utilisateurs', 'Cet e-mail existe déjà.');
  const r = await one(
    'INSERT INTO users (role, phone, email, password_hash, company, verified, must_change_password) VALUES ($1,$2,$3,$4,$5,$6,true) RETURNING id',
    [role, phone, email, await bcrypt.hash(pw, 10), company, role === 'admin'],
  );
  await audit(u.id, 'utilisateur_cree', 'user', r!.id, { role });
  redirect(`/admin/utilisateurs/${r!.id}?ok=${encodeURIComponent('Compte créé. Transmettez le mot de passe à la personne de façon privée.')}`);
}

/** Validation (avec prix fixé par CabaHub) ou refus d’une destination proposée par un importateur. */
export async function decideRoute(fd: FormData) {
  const u = await requireAdmin();
  const back = '/admin/prix';
  const id = Number(fd.get('id')) || 0;
  const r = await one(`SELECT * FROM routes WHERE id = $1 AND approval = 'pending'`, [id]);
  if (!r) fail(back, 'Proposition introuvable ou déjà traitée.');
  const decision = str(fd.get('decision'));
  const note = str(fd.get('admin_note')) || null;
  if (decision === 'refuse') {
    await qp(`UPDATE routes SET approval = 'refused', active = false, admin_note = $1 WHERE id = $2`, [note, id]);
    await audit(u.id, 'destination_refusee', 'route', id);
    if (r!.proposed_by) await notify(r!.proposed_by, `Votre destination ${r!.origin_city} → ${r!.dest_city} n’a pas été retenue.${note ? ' ' + note : ''}`, '/importateur/prix');
    done(back, 'Proposition refusée.');
  }
  const rate = num(fd.get('importer_rate_da'));
  if (!(rate > 0)) fail(back, 'Fixez le tarif importateur au kg.');
  await qp(
    `UPDATE routes SET approval = 'approved', active = true, importer_rate_da = $1, margin_pct = $2, purchase_pct = $3, service_fee_da = $4,
       origin_city = $5, origin_country = $6, dest_city = $7, currency = $8, admin_note = $9 WHERE id = $10`,
    [rate, optNum(fd.get('margin_pct')), optNum(fd.get('purchase_pct')), optNum(fd.get('service_fee_da')), str(fd.get('origin_city')) || r!.origin_city,
     str(fd.get('origin_country')) || r!.origin_country, str(fd.get('dest_city')) || r!.dest_city, str(fd.get('currency')) || r!.currency, note, id],
  );
  await audit(u.id, 'destination_validee', 'route', id, { rate });
  if (r!.proposed_by) await notify(r!.proposed_by, `Destination validée : ${r!.origin_city} → ${r!.dest_city} à ${rate} DA/kg. Vous pouvez publier un voyage.`, '/importateur/voyages/nouveau');
  done(back, 'Destination validée et ouverte aux voyages.');
}

/** Réglages Meta : ID du pixel et code de test (le jeton de l’API Conversions reste dans les variables d’environnement). */
export async function saveMetaConfig(fd: FormData) {
  const u = await requireAdmin();
  const pixel = str(fd.get('meta_pixel_id')).replace(/\s/g, '');
  if (pixel && !/^\d{10,20}$/.test(pixel)) fail('/admin/parametres', 'L’ID du pixel est un nombre de 15 à 16 chiffres (Gestionnaire d’événements Meta).');
  const test = str(fd.get('meta_test_event_code')).replace(/\s/g, '').slice(0, 40);
  for (const [k, v] of [['meta_pixel_id', pixel], ['meta_test_event_code', test]] as const) {
    await qp(
      `INSERT INTO app_config (key, value, updated_by, updated_at) VALUES ($1,$2,$3,now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [k, v || null, u.id],
    );
  }
  await audit(u.id, 'meta_configure', 'settings', null, { pixel: !!pixel, test: !!test });
  revalidatePath('/', 'layout');
  done('/admin/parametres', pixel ? 'Pixel Meta enregistré : il est actif sur les pages publiques.' : 'Pixel Meta désactivé.');
}
