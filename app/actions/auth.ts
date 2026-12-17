'use server';

import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSession, destroySession, getUser, homeFor, Role } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { safeNextPath } from '@/lib/security';
import { audit, normPhone, notifyAdmins, saveFile, str } from '@/lib/util';

const BUILTIN_TEXT = ['full_name', 'email', 'wilaya', 'address', 'rc', 'nif', 'activity', 'id_card_number', 'payment_info', 'usual_routes'];
const BUILTIN_FILE = ['id_card_front', 'id_card_back', 'passport_file', 'selfie_file'];

function back(path: string, err: string): never {
  redirect(`${path}${path.includes('?') ? '&' : '?'}err=${encodeURIComponent(err)}`);
}

export async function login(fd: FormData) {
  const idf = str(fd.get('identifiant'));
  const pw = str(fd.get('password'));
  const next = safeNextPath(str(fd.get('next')));
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'inconnue';
  const normIdf = idf.includes('@') ? idf.toLowerCase() : normPhone(idf);
  const fails = await one(
    `SELECT
       COUNT(*) FILTER (WHERE details->>'ip' = $1)::int AS ip_fails,
       COUNT(*) FILTER (WHERE details->>'idf' = $2)::int AS idf_fails
     FROM audit_log
     WHERE action = 'connexion_echec' AND created_at > now() - interval '15 minutes'`,
    [ip, normIdf],
  );
  if (Number(fails?.ip_fails ?? 0) >= 15 || Number(fails?.idf_fails ?? 0) >= 10) {
    back('/connexion', 'Trop de tentatives échouées. Réessayez dans 15 minutes.');
  }
  const u = idf.includes('@')
    ? await one('SELECT * FROM users WHERE lower(email) = lower($1)', [idf])
    : await one('SELECT * FROM users WHERE phone = $1', [normPhone(idf)]);
  if (!u || !(await bcrypt.compare(pw, u.password_hash))) {
    await audit(null, 'connexion_echec', 'user', null, { ip, idf: normIdf });
    back('/connexion', 'Identifiant ou mot de passe incorrect.');
  }
  if (u.status !== 'active') back('/connexion', 'Ce compte est suspendu. Contactez CabaHub.');
  await createSession(u.id, u.role as Role);
  await qp('UPDATE users SET last_login = now() WHERE id = $1', [u.id]);
  if (u.must_change_password) redirect('/premiere-connexion');
  redirect(next ?? homeFor(u.role));
}

export async function firstPasswordChange(fd: FormData) {
  const u = await getUser();
  if (!u) redirect('/connexion');
  const cur = str(fd.get('current_password'));
  const pw = str(fd.get('new_password'));
  const pw2 = str(fd.get('confirm_password'));
  if (!u.password_unset && !(await bcrypt.compare(cur, u.password_hash))) back('/premiere-connexion', 'Le mot de passe reçu par e-mail est incorrect.');
  if (pw.length < 8) back('/premiere-connexion', 'Le nouveau mot de passe doit faire au moins 8 caractères.');
  if (pw !== pw2) back('/premiere-connexion', 'Les deux mots de passe ne sont pas identiques.');
  if (!u.password_unset && pw === cur) back('/premiere-connexion', 'Choisissez un mot de passe différent de celui reçu par e-mail.');
  await qp('UPDATE users SET password_hash = $1, must_change_password = false, password_unset = false WHERE id = $2', [await bcrypt.hash(pw, 10), u.id]);
  await audit(u.id, 'mot_de_passe_initialise', 'user', u.id);
  redirect(homeFor(u.role) + '?ok=' + encodeURIComponent('Mot de passe enregistré. Bienvenue sur CabaHub !'));
}

export async function logout() {
  await destroySession();
  redirect('/');
}

/** Saves profile fields from a form into the user row. Returns missing required labels. */
async function applyFields(userId: number, role: string, fd: FormData, onlyProvided: boolean) {
  const rules = await qp('SELECT * FROM field_rules WHERE role = $1 AND enabled ORDER BY sort', [role]);
  const u = await one('SELECT * FROM users WHERE id = $1', [userId]);
  const extra = { ...(u?.extra ?? {}) };
  const sets: string[] = [];
  const vals: unknown[] = [];
  const missing: string[] = [];
  for (const r of rules) {
    const key = r.field_key as string;
    if (r.field_type === 'file') {
      const saved = await saveFile(fd.get(key), userId, 'profil');
      if (saved) {
        if (BUILTIN_FILE.includes(key)) {
          sets.push(`${key} = $${vals.length + 1}`);
          vals.push(saved.id);
        } else extra[key] = saved.id;
      }
      const has = saved || (BUILTIN_FILE.includes(key) ? u?.[key] : extra[key]);
      if (r.required && !has) missing.push(r.label);
    } else {
      const present = fd.has(key);
      const v = str(fd.get(key));
      if (present || !onlyProvided) {
        if (BUILTIN_TEXT.includes(key)) {
          sets.push(`${key} = $${vals.length + 1}`);
          vals.push(key === 'email' ? (v ? v.toLowerCase() : null) : v || null);
        } else extra[key] = v;
      }
      const cur = present ? v : BUILTIN_TEXT.includes(key) ? u?.[key] : extra[key];
      if (r.required && !cur) missing.push(r.label);
    }
  }
  sets.push(`extra = $${vals.length + 1}`);
  vals.push(JSON.stringify(extra));
  vals.push(userId);
  await qp(`UPDATE users SET ${sets.join(', ')} WHERE id = $${vals.length}`, vals);
  return missing;
}

export async function register(fd: FormData) {
  const role = str(fd.get('role')) === 'importer' ? 'importer' : 'client';
  const path = `/inscription?role=${role}`;
  const phone = normPhone(str(fd.get('phone')));
  const company = str(fd.get('company'));
  const pw = str(fd.get('password'));
  if (phone.replace(/\D/g, '').length < 9) back(path, 'Numéro de téléphone invalide.');
  if (!company) back(path, 'Le nom de la société est obligatoire.');
  if (pw.length < 6) back(path, 'Le mot de passe doit faire au moins 6 caractères.');
  if (!fd.get('cgu')) back(path, 'Merci d’accepter les conditions d’utilisation.');
  if (await one('SELECT id FROM users WHERE phone = $1', [phone])) back(path, 'Ce numéro a déjà un compte. Connectez-vous.');
  const bl = await one('SELECT id FROM blacklist WHERE phone = $1 OR (id_card_number IS NOT NULL AND id_card_number = $2)', [
    phone,
    str(fd.get('id_card_number')) || '__none__',
  ]);
  if (bl) back(path, 'L’inscription n’est pas possible avec ces informations. Contactez CabaHub.');
  const email = str(fd.get('email')).toLowerCase();
  if (email && (await one('SELECT id FROM users WHERE lower(email) = $1', [email]))) back(path, 'Cet e-mail est déjà utilisé.');
  const cap = await one(`SELECT value FROM settings WHERE key = 'default_purchase_cap_eur'`);
  const u = await one(
    'INSERT INTO users (role, phone, password_hash, company, purchase_cap_eur) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [role, phone, await bcrypt.hash(pw, 10), company, Number(cap?.value ?? 500)],
  );
  try {
    await applyFields(u!.id, role, fd, false);
  } catch (e) {
    await qp('DELETE FROM users WHERE id = $1', [u!.id]);
    back(path, (e as Error).message);
  }
  await audit(u!.id, 'inscription', 'user', u!.id, { role });
  await notifyAdmins(`Nouvelle inscription ${role === 'importer' ? 'importateur' : 'client'} : ${company}`, `/admin/utilisateurs/${u!.id}`);
  await createSession(u!.id, role as Role);
  redirect(homeFor(role) + '?ok=' + encodeURIComponent('Bienvenue sur CabaHub !') + `&px=CompleteRegistration&pxid=reg-${role}-${Date.now()}`);
}

export async function updateProfile(fd: FormData) {
  const u = await getUser();
  if (!u) redirect('/connexion');
  const company = str(fd.get('company'));
  if (!company) back('/profil', 'Le nom de la société est obligatoire.');
  await qp('UPDATE users SET company = $1 WHERE id = $2', [company, u.id]);
  let missing: string[] = [];
  try {
    if (u.role === 'client' || u.role === 'importer') missing = await applyFields(u.id, u.role, fd, true);
    else if (fd.has('email')) await qp('UPDATE users SET email = $1, full_name = $2 WHERE id = $3', [str(fd.get('email')).toLowerCase() || null, str(fd.get('full_name')) || null, u.id]);
  } catch (e) {
    back('/profil', (e as Error).message);
  }
  const pw = str(fd.get('new_password'));
  if (pw) {
    if (pw.length < 8) back('/profil', 'Le nouveau mot de passe doit faire au moins 8 caractères.');
    const cur = str(fd.get('current_password'));
    if (!(await bcrypt.compare(cur, u.password_hash))) back('/profil', 'Mot de passe actuel incorrect.');
    await qp('UPDATE users SET password_hash = $1, must_change_password = false WHERE id = $2', [await bcrypt.hash(pw, 10), u.id]);
  }
  await audit(u.id, 'profil_modifie', 'user', u.id);
  if (missing.length) back('/profil', 'Il manque encore : ' + missing.join(', '));
  redirect('/profil?ok=' + encodeURIComponent('Profil enregistré.'));
}

/** Labels of required fields a user still has to fill. */
export async function missingFields(u: Record<string, unknown> & { role: string; extra: Record<string, unknown> }) {
  if (u.role !== 'client' && u.role !== 'importer') return [];
  // Un compte vérifié par l'admin peut publier et commander sans compléter son profil.
  if (u.verified) return [];
  const rules = await qp('SELECT * FROM field_rules WHERE role = $1 AND enabled AND required', [u.role]);
  return rules
    .filter((r) => {
      const v = [...BUILTIN_TEXT, ...BUILTIN_FILE].includes(r.field_key) ? u[r.field_key] : u.extra?.[r.field_key];
      return !v;
    })
    .map((r) => r.label as string);
}
