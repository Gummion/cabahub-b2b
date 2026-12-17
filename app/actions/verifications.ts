'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getUser, requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { ensureExtraSchema } from '@/lib/schema';
import { safeExternalUrl } from '@/lib/security';
import { audit, normPhone, notify, notifyAdmins, saveFile, str } from '@/lib/util';

function fail(path: string, msg: string): never {
  const [base, hash] = path.split('#');
  redirect(`${base}${base.includes('?') ? '&' : '?'}err=${encodeURIComponent(msg)}${hash ? '#' + hash : ''}`);
}

function done(path: string, msg: string): never {
  const [base, hash] = path.split('#');
  revalidatePath(base);
  redirect(`${base}${base.includes('?') ? '&' : '?'}ok=${encodeURIComponent(msg)}${hash ? '#' + hash : ''}`);
}

/** Envoie une demande de vérification manuelle depuis /marchandises-autorisees. */
export async function createProductVerification(fd: FormData) {
  const back = '/marchandises-autorisees#verifier';
  if (str(fd.get('website'))) redirect(back);
  await ensureExtraSchema();
  const u = await getUser();
  const url = str(fd.get('url'));
  const title = str(fd.get('title'));
  const details = str(fd.get('details'));
  const photo = fd.get('photo');
  const hasPhoto = !!photo && typeof photo !== 'string' && photo.size > 0;
  const name = str(fd.get('name')) || u?.full_name || u?.company || '';
  const phone = normPhone(str(fd.get('phone')) || u?.phone || '');

  if (!url && !title && !hasPhoto) fail(back, 'Indiquez le nom du produit, son lien ou joignez une photo.');
  if (url && !safeExternalUrl(url)) fail(back, 'Le lien n’est pas valide. Il doit commencer par https://');
  if (name.length < 2) fail(back, 'Indiquez votre nom.');
  if (!/^\+\d{11,14}$/.test(phone)) fail(back, 'Numéro de téléphone invalide. Exemple : 0555 12 34 56.');

  const recent = await one(
    `SELECT COUNT(*)::int AS c FROM product_verifications WHERE phone = $1 AND created_at > now() - interval '1 hour'`,
    [phone],
  );
  if (Number(recent?.c ?? 0) >= 6) fail(back, 'Trop de demandes depuis ce numéro. Réessayez dans une heure.');

  const f = await saveFile(photo, u?.id ?? 0, 'verification_produit').catch((e) => fail(back, (e as Error).message));
  const r = await one(
    `INSERT INTO product_verifications (title, url, details, file_id, name, phone, wilaya, user_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [title || null, url || null, details || null, f?.id ?? null, name, phone, str(fd.get('wilaya')) || null, u?.id ?? null],
  );

  await audit(u?.id ?? null, 'verification_produit_demandee', 'product_verification', r!.id, {
    title: title || null,
    url: url || null,
  });
  await notifyAdmins(
    `Vérification produit à traiter : ${title || url || 'Photo jointe'} (${name}, ${phone})`,
    '/admin/verifications',
  );
  revalidatePath('/admin/verifications');
  revalidatePath('/admin');
  done(back, 'Demande envoyée ! Notre équipe vérifie ce produit et vous répond sur WhatsApp.');
}

/** Décision manuelle de l’équipe CabaHub (autorisé, sous conditions, refusé). */
export async function updateProductVerification(fd: FormData) {
  const u = await requireAdmin();
  await ensureExtraSchema();
  const id = Number(fd.get('id')) || 0;
  const status = str(fd.get('decision')) || str(fd.get('status'));
  if (!['new', 'allowed', 'conditional', 'refused'].includes(status)) {
    fail('/admin/verifications', 'Statut inconnu.');
  }
  const row = await one('SELECT * FROM product_verifications WHERE id = $1', [id]);
  if (!row) fail('/admin/verifications', 'Demande introuvable.');
  const note = str(fd.get('admin_note')) || null;

  await qp(
    `UPDATE product_verifications
     SET status = $1, admin_note = COALESCE($2, admin_note), decided_by = $3, decided_at = now(), updated_at = now()
     WHERE id = $4`,
    [status, note, u.id, id],
  );

  if (row.user_id && status !== 'new') {
    const label = row.title || row.url || 'votre produit';
    const msg =
      status === 'allowed'
        ? `Vérification produit : « ${label} » est autorisé au transport.`
        : status === 'conditional'
          ? `Vérification produit : « ${label} » est accepté sous conditions.`
          : `Vérification produit : « ${label} » ne peut pas être transporté.`;
    await notify(row.user_id, note ? `${msg} (${note})` : msg, '/marchandises-autorisees');
  }

  await audit(u.id, 'verification_produit_' + status, 'product_verification', id);
  revalidatePath('/admin');
  done('/admin/verifications', 'Vérification mise à jour.');
}
