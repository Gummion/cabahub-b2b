import Link from 'next/link';
import { redirect } from 'next/navigation';
import { login } from '@/app/actions/auth';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { SubmitButton } from '@/components/SubmitButton';
import { Flash } from '@/components/ui';
import { getUser, homeFor } from '@/lib/auth';

export const metadata = { title: 'Connexion', robots: { index: false, follow: true } };

export default async function Connexion({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await getUser();
  if (u) redirect(homeFor(u.role));
  return (
    <>
      <PublicHeader loggedIn={false} />
      <main className="mx-auto max-w-md px-4 py-12">
        <div className="card p-6 sm:p-8">
          <h1 className="h1">Connexion</h1>
          <p className="muted mt-1">Avec votre numéro de téléphone ou votre e-mail.</p>
          <div className="mt-6">
            <Flash sp={sp} />
            <form action={login} className="space-y-4">
              <input type="hidden" name="next" value={sp.next ?? ''} />
              <label className="block">
                <span className="label">Téléphone ou e-mail</span>
                <input name="identifiant" required className="input" placeholder="0555 12 34 56" autoComplete="username" />
              </label>
              <label className="block">
                <span className="label">Mot de passe</span>
                <input name="password" type="password" required className="input" autoComplete="current-password" />
              </label>
              <SubmitButton className="btn-primary w-full py-3" pendingText="Connexion…">Se connecter</SubmitButton>
            </form>
          </div>
          <p className="mt-6 text-center muted">
            Pas encore de compte ? <Link href="/inscription" className="link">Inscription gratuite</Link>
          </p>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}
