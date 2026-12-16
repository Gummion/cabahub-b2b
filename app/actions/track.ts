'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { audit, normPhone } from '@/lib/util';

const back = (msg: string, num: string) => redirect(`/suivi?err=${encodeURIComponent(msg)}${num ? `&n=${encodeURIComponent(num)}` : ''}`);

/**
 * Suivi sans compte : numéro de commande + téléphone utilisé à la commande.
 * Limité à 10 essais ratés par adresse IP sur 15 minutes, pour empêcher de deviner.
 */
export async function lookupOrder(fd: FormData) {
  const raw = String(fd.get('number') ?? '').trim().toUpperCase();
  const digits = raw.replace(/\D/g, '');
  const phone = normPhone(String(fd.get('phone') ?? ''));
  const num = digits ? 'CB-' + digits.padStart(5, '0') : '';
  if (!num || phone.length < 10) back('Indiquez le numéro de commande (ex. CB-00012) et le téléphone utilisé pour commander.', raw);

  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'inconnue';
  const fails = await one(
    `SELECT COUNT(*)::int AS c FROM audit_log WHERE action = 'suivi_echec' AND created_at > now() - interval '15 minutes' AND details->>'ip' = $1`,
    [ip],
  );
  if (Number(fails?.c ?? 0) >= 10) back('Trop d’essais. Réessayez dans 15 minutes, ou contactez CabaHub sur WhatsApp.', raw);

  const o = await one(
    `SELECT o.public_token FROM orders o JOIN users u ON u.id = o.client_id WHERE o.number = $1 AND u.phone = $2`,
    [num, phone],
  );
  if (!o) {
    await audit(null, 'suivi_echec', 'order', null, { ip, number: num });
    back('Aucune commande ne correspond à ce numéro et ce téléphone. Vérifiez les deux, puis réessayez.', raw);
  }
  redirect(`/suivi/${o!.public_token}`);
}
