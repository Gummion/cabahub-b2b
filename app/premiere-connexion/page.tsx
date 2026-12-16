import { redirect } from 'next/navigation';
import { firstPasswordChange, logout } from '@/app/actions/auth';
import { PublicHeader } from '@/components/brand';
import { Flash } from '@/components/ui';
import { getUser, homeFor } from '@/lib/auth';

export const metadata = { title: 'Choisissez votre mot de passe', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function FirstLogin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await getUser();
  if (!u) redirect('/connexion');
  if (!u.must_change_password) redirect(homeFor(u.role));
  return (
    <>
      <PublicHeader loggedIn />
      <main className="mx-auto max-w-md px-4 py-12">
        <div className="card p-6 sm:p-8">
          <h1 className="h1">Bienvenue, {u.full_name ?? u.company}</h1>
          <p className="muted mt-2">
            {u.password_unset
              ? 'Choisissez un mot de passe pour retrouver vos commandes et vous reconnecter plus tard.'
              : 'Pour sécuriser votre compte, remplacez le mot de passe reçu par e-mail par un mot de passe personnel. Cette étape est obligatoire.'}
          </p>
          <div className="mt-6">
            <Flash sp={sp} />
            <form action={firstPasswordChange} className="space-y-4">
              {!u.password_unset && (
                <label className="block"><span className="label">Mot de passe reçu par e-mail</span><input name="current_password" type="password" required className="input" autoComplete="current-password" /></label>
              )}
              <label className="block"><span className="label">Nouveau mot de passe (8 caractères minimum)</span><input name="new_password" type="password" minLength={8} required className="input" autoComplete="new-password" /></label>
              <label className="block"><span className="label">Confirmez le nouveau mot de passe</span><input name="confirm_password" type="password" minLength={8} required className="input" autoComplete="new-password" /></label>
              <button className="btn-primary w-full py-3">Enregistrer et continuer</button>
            </form>
            <form action={logout} className="mt-4 text-center"><button className="link text-sm">Se déconnecter</button></form>
          </div>
        </div>
      </main>
    </>
  );
}
