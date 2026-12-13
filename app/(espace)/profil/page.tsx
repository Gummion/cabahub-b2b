import { updateProfile } from '@/app/actions/auth';
import { ProfileFields } from '@/components/ProfileFields';
import { Badge, Flash, PageHeader, Section } from '@/components/ui';
import { alias, isAdmin, requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';

export const metadata = { title: 'Mon profil' };

export default async function Profil({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const rules = isAdmin(u) ? [] : await qp('SELECT * FROM field_rules WHERE role = $1 AND enabled ORDER BY sort', [u.role]);
  return (
    <>
      <PageHeader
        title="Mon profil"
        subtitle={isAdmin(u) ? 'Compte administrateur' : <>Votre identifiant public : <b>{alias(u)}</b>. Votre nom et vos coordonnées ne sont jamais montrés aux autres utilisateurs.</>}
        action={u.verified ? <Badge tone="green">Compte vérifié</Badge> : !isAdmin(u) ? <Badge tone="amber">En attente de vérification</Badge> : null}
      />
      <Flash sp={sp} />
      <form action={updateProfile} className="space-y-6">
        <Section title="Informations">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Téléphone de connexion</span>
              <input value={u.phone ?? u.email ?? ''} disabled className="input bg-slate-50" />
            </label>
            <label className="block">
              <span className="label">Nom de la société <span className="text-red-600">*</span></span>
              <input name="company" defaultValue={u.company} required className="input" />
            </label>
            {isAdmin(u) && (
              <>
                <label className="block"><span className="label">Nom</span><input name="full_name" defaultValue={u.full_name ?? ''} className="input" /></label>
                <label className="block"><span className="label">E-mail</span><input name="email" defaultValue={u.email ?? ''} className="input" /></label>
              </>
            )}
          </div>
          {rules.length > 0 && <div className="mt-4"><ProfileFields rules={rules} user={u} /></div>}
        </Section>
        <Section title="Changer de mot de passe">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Mot de passe actuel</span><input name="current_password" type="password" className="input" autoComplete="current-password" /></label>
            <label className="block"><span className="label">Nouveau mot de passe</span><input name="new_password" type="password" minLength={8} className="input" autoComplete="new-password" /></label>
          </div>
        </Section>
        <button className="btn-primary">Enregistrer</button>
      </form>
    </>
  );
}
