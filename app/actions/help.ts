'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getUser, isAdmin, requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { ensurePayments, recalc } from '@/lib/orders';
import { getSettings } from '@/lib/pricing';
import { HELP_KINDS } from '@/lib/selfbuy';
import { audit, notify, notifyAdmins, str } from '@/lib/util';

function go(path: string, key: 'ok' | 'err', msg: string): never {
  revalidatePath(path);
  redirect(`${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(msg)}`);
}

/** Le client demande l’aide de CabaHub sur sa commande (depuis son espace ou depuis le lien de suivi). */
export async function createHelpRequest(fd: FormData) {
  const u = await getUser();
  const token = str(fd.get('token'));
  const back = str(fd.get('back')) || '/espace';
  const o = token
    ? await one('SELECT id, number, client_id, product_id FROM orders WHERE public_token = $1', [token])
    : await one('SELECT id, number, client_id, product_id FROM orders WHERE id = $1', [Number(fd.get('order_id')) || 0]);
  if (!o) go(back, 'err', 'Commande introuvable.');
  if (!token && !(u && (u.id === o!.client_id || isAdmin(u)))) go(back, 'err', 'Action non autorisée.');
  const kind = str(fd.get('kind'));
  if (!HELP_KINDS[kind]) go(back, 'err', 'Choisissez le type d’aide.');
  const details = str(fd.get('details')).slice(0, 1000);
  const open = await one(`SELECT COUNT(*)::int AS c FROM help_requests WHERE order_id = $1 AND status <> 'done'`, [o!.id]);
  if (Number(open?.c ?? 0) >= 5) go(back, 'err', 'Vous avez déjà plusieurs demandes en cours : CabaHub vous répond très vite.');
  const r = await one(
    `INSERT INTO help_requests (order_id, product_id, user_id, kind, details) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [o!.id, o!.product_id ?? null, o!.client_id, kind, details || null],
  );
  await qp('INSERT INTO messages (order_id, sender_id, body, original_body, masked) VALUES ($1,$2,$3,$3,false)', [
    o!.id,
    o!.client_id,
    `🆘 Demande d’aide : ${HELP_KINDS[kind].label}${details ? ` · ${details}` : ''}`,
  ]);
  await audit(o!.client_id, 'aide_demandee', 'order', o!.id, { kind, request: r!.id });
  await notifyAdmins(`${o!.number} : demande d’aide « ${HELP_KINDS[kind].label} »`, '/admin/aide');
  go(back, 'ok', 'Demande envoyée. CabaHub vous répond sur WhatsApp et dans la messagerie de la commande.');
}

/** L’admin suit une demande d’aide (en cours / traitée) avec une réponse visible par le client. */
export async function updateHelpRequest(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || 0;
  const status = str(fd.get('decision')) || str(fd.get('status'));
  if (!['in_progress', 'done'].includes(status)) go('/admin/aide', 'err', 'Statut inconnu.');
  const h = await one('SELECT h.*, o.number FROM help_requests h LEFT JOIN orders o ON o.id = h.order_id WHERE h.id = $1', [id]);
  if (!h) go('/admin/aide', 'err', 'Demande introuvable.');
  const note = str(fd.get('admin_note')) || null;
  await qp('UPDATE help_requests SET status = $1, admin_note = COALESCE($2, admin_note), updated_at = now() WHERE id = $3', [status, note, id]);
  if (note && h!.order_id) await qp('INSERT INTO messages (order_id, sender_id, body, original_body, masked) VALUES ($1,$2,$3,$3,false)', [h!.order_id, u.id, `CabaHub : ${note}`]);
  if (h!.user_id) await notify(h!.user_id, `${h!.number ?? 'Votre commande'} : ${status === 'done' ? 'votre demande d’aide est traitée' : 'CabaHub s’occupe de votre demande'}.`, h!.order_id ? `/commandes/${h!.order_id}` : '/espace');
  await audit(u.id, 'aide_' + status, 'help_request', id);
  go('/admin/aide', 'ok', 'Demande mise à jour.');
}

/**
 * « J’achète moi-même » → « CabaHub achète pour moi » : la commande passe en achat par l’importateur,
 * avec le prix des articles déjà figé, les frais de paiement et l’acompte en vigueur.
 */
export async function convertToCabahubBuy(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('order_id')) || 0;
  const back = `/commandes/${id}`;
  const o = await one('SELECT * FROM orders WHERE id = $1', [id]);
  if (!o || o.type !== 'buy_paid') go(back, 'err', 'Seule une commande « j’achète moi-même » peut être convertie.');
  if (!['open', 'accepted'].includes(o!.status)) go(back, 'err', 'Trop tard : la marchandise est déjà achetée ou en route.');
  const items = await qp('SELECT qty, unit_price FROM order_items WHERE order_id = $1', [id]);
  const goods = items.reduce((s, x) => s + Number(x.qty) * Number(x.unit_price), 0);
  if (!(goods > 0)) go(back, 'err', 'Prix des articles manquant : complétez-les avant de convertir.');
  const s = await getSettings();
  let feePct = s.payment_fee_pct ?? 3;
  if (o!.product_id) {
    const p = await one('SELECT p.payment_fee_pct, s.card_fee_pct FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = $1', [o!.product_id]);
    feePct = p?.payment_fee_pct != null ? Number(p.payment_fee_pct) : p?.card_fee_pct != null ? Number(p.card_fee_pct) : feePct;
  }
  const fees = Math.round(goods * feePct) / 100;
  await qp(
    `UPDATE orders SET type = 'buy_advance', goods_est_foreign = $1, local_fees_foreign = $2, advance_pct = $3, updated_at = now() WHERE id = $4`,
    [Math.round((goods + fees) * 100) / 100, fees, s.advance_pct ?? 70, id],
  );
  await ensurePayments(id);
  await recalc(id);
  await qp(`UPDATE help_requests SET status = 'done', admin_note = COALESCE(admin_note, 'Commande convertie'), updated_at = now() WHERE order_id = $1 AND kind IN ('basculer','paiement') AND status <> 'done'`, [id]);
  await qp('INSERT INTO messages (order_id, sender_id, body, original_body, masked) VALUES ($1,$2,$3,$3,false)', [
    id,
    u.id,
    `CabaHub : votre commande passe en « CabaHub achète pour moi ». Vous versez un acompte de ${s.advance_pct ?? 70} % à l’importateur, il achète et contrôle, et vous payez le solde à la livraison.`,
  ]);
  for (const x of [o!.client_id, o!.importer_id].filter(Boolean)) await notify(x, `${o!.number} : CabaHub achète désormais pour le client (acompte ${s.advance_pct ?? 70} %).`, back);
  await audit(u.id, 'commande_convertie_achat_cabahub', 'order', id);
  go(back, 'ok', 'Commande convertie : CabaHub achète pour le client. Le montant de l’acompte est à jour.');
}
