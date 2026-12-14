import Link from 'next/link';
import { createUserByAdmin } from '@/app/actions/admin';
import { Badge, Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d } from '@/lib/format';

export const metadata = { title: 'Utilisateurs' };

const ROLE: Record<string, string> = { client: 'Client', importer: 'Importateur', admin: 'Admin', superadmin: 'Super admin' };

export default async function Users({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const where: string[] = ['TRUE'];
  const params: unknown[] = [];
  if (sp.role) {
    params.push(sp.role);
    where.push(`role = $${params.length}`);
  }
  if (sp.filtre === 'a_verifier') where.push(`role = 'importer' AND NOT verified AND status = 'active'`);
  if (sp.q) {
    params.push('%' + sp.q + '%');
    where.push(`(company ILIKE $${params.length} OR phone ILIKE $${params.length} OR email ILIKE $${params.length} OR full_name ILIKE $${params.length})`);
  }
  const users = await qp(
    `SELECT u.*, (SELECT COUNT(*) FROM orders o WHERE o.client_id = u.id OR o.importer_id = u.id)::int AS orders FROM users u WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 300`,
    params,
  );
  return (
    <>
      <PageHeader title="Utilisateurs" />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <form className="mb-4 flex flex-wrap gap-2">
            <input name="q" defaultValue={sp.q ?? ''} placeholder="Société, téléphone, e-mail…" className="input max-w-xs" />
            <select name="role" defaultValue={sp.role ?? ''} className="input max-w-[180px]">
              <option value="">Tous</option><option value="client">Clients</option><option value="importer">Importateurs</option><option value="admin">Admins</option>
            </select>
            <button className="btn-secondary">Filtrer</button>
            <Link href="/admin/utilisateurs?filtre=a_verifier" className="btn-ghost">À vérifier</Link>
          </form>
          <div className="card overflow-x-auto">
            <table className="table">
              <thead><tr><th>Société</th><th>Rôle</th><th>Contact</th><th>Cmd</th><th>État</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><Link href={`/admin/utilisateurs/${u.id}`} className="link">{u.company}</Link><div className="text-xs text-ink-soft">CB-{String(u.id).padStart(3, '0')} · {d(u.created_at)} · <a href={`/voir-en-tant/commencer?u=${u.id}`} className="link">voir en tant que</a></div></td>
                    <td>{ROLE[u.role]}</td>
                    <td className="text-xs">{u.phone}<div>{u.email}</div></td>
                    <td>{u.orders}</td>
                    <td className="space-y-1">
                      {u.verified ? <Badge tone="green">Vérifié</Badge> : <Badge tone="amber">Non vérifié</Badge>}
                      {u.status !== 'active' && <div><Badge tone="red">{u.status === 'suspended' ? 'Suspendu' : 'Liste noire'}</Badge></div>}
                      {u.contact_violations > 0 && <div><Badge tone="red">{u.contact_violations} coord. masquée(s)</Badge></div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <Section title="Créer un compte">
          <form action={createUserByAdmin} className="space-y-3">
            <select name="role" defaultValue={sp.nouveau ?? 'client'} className="input">
              <option value="client">Client</option><option value="importer">Importateur</option>
              {me.role === 'superadmin' && <option value="admin">Admin</option>}
            </select>
            <input name="company" placeholder="Nom de la société" required className="input" />
            <input name="phone" placeholder="Téléphone" className="input" />
            <input name="email" placeholder="E-mail (facultatif)" className="input" />
            <input name="password" type="text" minLength={8} placeholder="Mot de passe provisoire (8 car. min.)" required className="input" autoComplete="off" />
            <button className="btn-primary w-full">Créer</button>
            <p className="hint">Utile pour la commande assistée : créez le compte, puis la commande au nom du client.</p>
          </form>
        </Section>
      </div>
    </>
  );
}
