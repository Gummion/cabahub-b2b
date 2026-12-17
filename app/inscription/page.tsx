import Link from 'next/link';
import { redirect } from 'next/navigation';
import { register } from '@/app/actions/auth';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { SubmitButton } from '@/components/SubmitButton';
import { ProfileFields } from '@/components/ProfileFields';
import { Flash } from '@/components/ui';
import { getUser, homeFor } from '@/lib/auth';
import { qp } from '@/lib/db';

export const metadata = { title: 'Inscription' };
export const dynamic = 'force-dynamic';

export default async function Inscription({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await getUser();
  if (u) redirect(homeFor(u.role));
  const role = sp.role === 'importer' ? 'importer' : 'client';
  const rules = await qp('SELECT * FROM field_rules WHERE role = $1 AND enabled ORDER BY sort', [role]);
  return (
    <>
      <PublicHeader loggedIn={false} />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="h1">Créer un compte</h1>
        <p className="muted mt-1">Gratuit. Seuls le téléphone et le nom de la société sont obligatoires.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Link href="/inscription?role=client" className={`card p-4 ${role === 'client' ? 'ring-2 ring-brand-500' : ''}`}>
            <div className="font-semibold">Je suis client</div>
            <div className="muted">Boutique, revendeur, entreprise : je fais venir des marchandises.</div>
          </Link>
          <Link href="/inscription?role=importer" className={`card p-4 ${role === 'importer' ? 'ring-2 ring-brand-500' : ''}`}>
            <div className="font-semibold">Je suis micro-importateur</div>
            <div className="muted">Je voyage et je transporte ou j’achète pour des clients.</div>
          </Link>
        </div>
        <form action={register} className="card mt-6 space-y-6 p-6 sm:p-8">
          <Flash sp={sp} />
          <input type="hidden" name="role" value={role} />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Téléphone <span className="text-red-600">*</span></span>
              <input name="phone" required className="input" placeholder="0555 12 34 56" inputMode="tel" autoComplete="tel" />
              <span className="hint block">Il sert à vous connecter. Il n’est jamais montré aux autres utilisateurs.</span>
            </label>
            <label className="block">
              <span className="label">Nom de la société {role === 'importer' && 'ou nom commercial'} <span className="text-red-600">*</span></span>
              <input name="company" required className="input" autoComplete="organization" />
            </label>
            <label className="block">
              <span className="label">Mot de passe <span className="text-red-600">*</span></span>
              <input name="password" type="password" minLength={6} required className="input" autoComplete="new-password" />
            </label>
          </div>
          {rules.length > 0 && (
            <div>
              <div className="mb-3 text-sm font-semibold">Informations complémentaires</div>
              {role === 'importer' && (
                <p className="mb-3 text-sm text-ink-soft">
                  Votre carte d’identité sera vérifiée par l’équipe CabaHub avant la publication de votre premier voyage. Vous pouvez aussi l’ajouter plus tard.
                </p>
              )}
              <ProfileFields rules={rules.map((r) => ({ ...r, required: false }))} />
            </div>
          )}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="cgu" required className="mt-0.5" />
            <span>
              J’accepte les conditions d’utilisation de CabaHub : paiements entre client et importateur prouvés dans l’app, pas d’échange de
              coordonnées en dehors de la plateforme sans accord de CabaHub,{' '}
              <a href="/marchandises-autorisees" target="_blank" rel="noopener noreferrer" className="link">
                marchandises interdites refusées
              </a>
              .
            </span>
          </label>
          <SubmitButton className="btn-primary w-full py-3" pendingText="Création…">Créer mon compte</SubmitButton>
          <p className="text-center muted">Déjà inscrit ? <Link href="/connexion" className="link">Connexion</Link></p>
        </form>
      </main>
      <PublicFooter />
    </>
  );
}
