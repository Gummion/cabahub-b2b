import Link from 'next/link';
import { Eye } from 'lucide-react';
import { notFound } from 'next/navigation';
import { updateUser } from '@/app/actions/admin';
import { OrdersTable } from '@/components/OrdersTable';
import { Badge, Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, da, dt } from '@/lib/format';
import { getSettings, importerBalance } from '@/lib/pricing';
import { ordersWhere } from '@/lib/queries';

export const metadata = { title: 'Utilisateur' };

export default async function UserDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireAdmin();
  const u = await one('SELECT * FROM users WHERE id = $1', [(Number(id) || 0)]);
  if (!u) notFound();
  const rules = u.role === 'client' || u.role === 'importer' ? await qp('SELECT * FROM field_rules WHERE role = $1 ORDER BY sort', [u.role]) : [];
  const orders = await ordersWhere(u.role === 'importer' ? 'o.importer_id = $1' : 'o.client_id = $1', [u.id], 50);
  const s = await getSettings();
  const bal = u.role === 'importer' ? await importerBalance(u.id, s.settlement_days) : null;
  const log = await qp(`SELECT * FROM audit_log WHERE actor_id = $1 OR (entity = 'user' AND entity_id = $1) ORDER BY created_at DESC LIMIT 20`, [u.id]);
  const val = (k: string) => u[k] ?? u.extra?.[k];
  const form = (what: string, children: React.ReactNode, cls = '') => (
    <form action={updateUser} className={cls}>
      <input type="hidden" name="id" value={u.id} />
      <input type="hidden" name="what" value={what} />
      {children}
    </form>
  );
  return (
    <>
      <PageHeader
        title={u.company}
        subtitle={<>CB-{String(u.id).padStart(3, '0')} · {u.role} · inscrit le {d(u.created_at)} · dernière connexion {dt(u.last_login)}</>}
        action={
          <>
            {u.verified ? <Badge tone="green">Vérifié</Badge> : <Badge tone="amber">Non vérifié</Badge>}
            {u.status !== 'active' && <Badge tone="red">{u.status}</Badge>}
            <a href={`/voir-en-tant/commencer?u=${u.id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Voir en tant que</a>
            {u.role === 'importer' && <a href={`/api/pdf/solde/${u.id}`} target="_blank" className="btn-secondary btn-sm">Relevé du solde</a>}
          </>
        }
      />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Section title="Profil">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-ink-soft">Téléphone</dt><dd>{u.phone ?? '—'}</dd></div>
              <div><dt className="text-ink-soft">E-mail</dt><dd>{u.email ?? '—'}</dd></div>
              {rules.map((r) => {
                const v = val(r.field_key);
                return (
                  <div key={r.id}>
                    <dt className="text-ink-soft">{r.label}{r.required && ' *'}</dt>
                    <dd>{r.field_type === 'file' ? (v ? <a href={`/api/files/${v}`} target="_blank" className="link">Voir le fichier</a> : '—') : v || '—'}</dd>
                  </div>
                );
              })}
              {u.contact_violations > 0 && <div><dt className="text-ink-soft">Coordonnées masquées</dt><dd className="text-red-700">{u.contact_violations} tentative(s)</dd></div>}
            </dl>
          </Section>
          {bal && (
            <Section title="Solde CabaHub">
              <div className="grid gap-3 text-sm sm:grid-cols-4">
                <div><div className="text-ink-soft">Dû</div><div className="font-bold">{da(bal.owed)}</div></div>
                <div><div className="text-ink-soft">Réglé</div><div className="font-bold">{da(bal.paid)}</div></div>
                <div><div className="text-ink-soft">Reste</div><div className="font-bold">{da(bal.balance)}</div></div>
                <div><div className="text-ink-soft">En retard</div><div className={`font-bold ${bal.overdue ? 'text-red-700' : ''}`}>{da(bal.overdue)}</div></div>
              </div>
            </Section>
          )}
          <div>
            <h2 className="h2 mb-3">Commandes</h2>
            <OrdersTable rows={orders} show="admin" money="admin" />
          </div>
          <Section title="Historique">
            <ul className="space-y-1 text-xs">{log.map((l) => <li key={l.id}>{dt(l.created_at)} · {l.action.replace(/_/g, ' ')}{l.entity ? ` · ${l.entity} #${l.entity_id ?? ''}` : ''}</li>)}</ul>
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Actions">
            <div className="space-y-3">
              {form('verify', <button className={u.verified ? 'btn-secondary w-full' : 'btn-primary w-full'}>{u.verified ? 'Retirer la vérification' : 'Vérifier ce compte'}</button>)}
              {u.role === 'importer' && !u.verified && <p className="hint">Vérifier un importateur publie aussi ses voyages en attente.</p>}
              {u.role !== 'superadmin' && form('status', (
                <div className="space-y-2">
                  <select name="status" defaultValue={u.status} className="input">
                    <option value="active">Actif</option><option value="suspended">Suspendu</option><option value="blacklisted">Liste noire</option>
                  </select>
                  <input name="reason" placeholder="Motif" className="input" />
                  <button className="btn-secondary btn-sm w-full">Changer l’état</button>
                </div>
              ))}
              {u.role === 'client' && <Link href="/admin/commandes/nouvelle" className="btn-secondary w-full">Créer une commande pour lui</Link>}
              {u.role === 'importer' && <Link href="/admin/voyages/nouveau" className="btn-secondary w-full">Créer un voyage pour lui</Link>}
              {u.role === 'importer' && <Link href={`/admin/prix?importateur=${u.id}`} className="btn-secondary w-full">Tarif spécial</Link>}
              {u.role === 'client' && <Link href={`/admin/prix?client=${u.id}`} className="btn-secondary w-full">Tarif négocié</Link>}
            </div>
          </Section>
          <Section title="Modifier">
            {form('details', (
              <div className="space-y-2">
                <label className="block"><span className="label">Société</span><input name="company" defaultValue={u.company} className="input" /></label>
                <label className="block"><span className="label">Téléphone</span><input name="phone" defaultValue={u.phone ?? ''} className="input" /></label>
                <label className="block"><span className="label">E-mail</span><input name="email" defaultValue={u.email ?? ''} className="input" /></label>
                {u.role === 'importer' && <label className="block"><span className="label">Plafond d’achat avancé par voyage</span><input name="purchase_cap_eur" defaultValue={u.purchase_cap_eur} className="input" /></label>}
                <label className="block"><span className="label">Note interne</span><textarea name="admin_note" defaultValue={u.admin_note ?? ''} rows={2} className="input" /></label>
                <button className="btn-secondary btn-sm w-full">Enregistrer</button>
              </div>
            ))}
          </Section>
          {(u.role !== 'superadmin' || me.id === u.id) && (
            <Section title="Mot de passe">
              {form('password', (
                <div className="space-y-2">
                  <input name="password" type="text" minLength={8} placeholder="Nouveau mot de passe" className="input" autoComplete="off" />
                  <button className="btn-secondary btn-sm w-full">Définir</button>
                </div>
              ))}
            </Section>
          )}
          {me.role === 'superadmin' && u.role !== 'superadmin' && (
            <Section title="Rôle">
              {form('role', (
                <div className="space-y-2">
                  <select name="role" defaultValue={u.role} className="input"><option value="client">Client</option><option value="importer">Importateur</option><option value="admin">Admin</option></select>
                  <button className="btn-secondary btn-sm w-full">Changer le rôle</button>
                </div>
              ))}
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
