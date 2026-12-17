import Link from 'next/link';
import { Eye, Globe, Plane, ShieldCheck, Store, type LucideIcon } from 'lucide-react';
import { Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';

export const metadata = { title: 'Voir en tant que' };

type RoleCard = {
  key: string;
  Icon: LucideIcon;
  title: string;
  who: string;
  sees: string[];
  cannot: string[];
  pages: [string, string][];
  pick?: { id: number; company: string } | null;
};

export default async function ViewAs({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  // Comptes représentatifs : le plus actif de chaque rôle (le plus de commandes).
  const pickFor = (role: string, col: string) =>
    one(
      `SELECT u.id, u.company FROM users u WHERE u.role = $1 AND u.status = 'active'
       ORDER BY (SELECT COUNT(*) FROM orders o WHERE o.${col} = u.id) DESC, u.verified DESC, u.id LIMIT 1`,
      [role],
    );
  const [client, importer, admin] = await Promise.all([
    pickFor('client', 'client_id'),
    pickFor('importer', 'importer_id'),
    one(`SELECT id, company FROM users WHERE role IN ('admin','superadmin') AND id <> $1 ORDER BY id LIMIT 1`, [me.id]),
  ]);
  const counts = await qp(`SELECT role, COUNT(*)::int AS c FROM users WHERE status = 'active' GROUP BY role`);
  const count = (r: string) => counts.filter((c) => c.role === r || (r === 'admin' && c.role === 'superadmin')).reduce((a, c) => a + Number(c.c), 0);

  let found: Awaited<ReturnType<typeof qp>> = [];
  if (sp.q) {
    found = await qp(
      `SELECT id, company, role, phone, verified FROM users
       WHERE company ILIKE $1 OR phone ILIKE $1 OR email ILIKE $1 OR full_name ILIKE $1 OR ('CB-' || LPAD(id::text, 3, '0')) ILIKE $1
       ORDER BY role, company LIMIT 30`,
      ['%' + sp.q + '%'],
    );
  }

  const cards: RoleCard[] = [
    {
      key: 'visiteur',
      Icon: Globe,
      title: 'Visiteur non connecté',
      who: 'Toute personne qui arrive depuis Facebook, Google ou un lien partagé.',
      sees: ['Catalogue produits avec prix livrés en Algérie', 'Coin aéroport : voyages, kilos restants, prix au kg', 'Commande sans compte (suivi par lien)', 'Guide « Comment acheter »'],
      cannot: ['Les contacts des fournisseurs et importateurs', 'Les commandes des autres'],
      pages: [['/', 'Accueil'], ['/produits', 'Catalogue'], ['/voyages', 'Coin aéroport'], ['/services', 'Services']],
    },
    {
      key: 'client',
      Icon: Store,
      title: 'Client (acheteur B2B)',
      who: `Boutiques, revendeurs, entreprises. ${count('client')} comptes actifs.`,
      sees: ['Ses commandes : transport seul, achat CabaHub (70/30), achat par lui-même', 'Paiements à prouver, messagerie masquée', 'Kit d’achat fournisseur et demandes d’aide', 'Documents : bons de commande, mandats, factures'],
      cannot: ['Le numéro de l’importateur sans accord admin', 'Les commandes des autres clients'],
      pages: [['/client', 'Tableau de bord'], ['/client/commandes', 'Commandes'], ['/notifications', 'Notifications']],
      pick: client as RoleCard['pick'],
    },
    {
      key: 'importer',
      Icon: Plane,
      title: 'Micro-importateur (voyageur)',
      who: `Voyageurs vérifiés qui vendent leurs kilos et achètent sur place. ${count('importer')} comptes actifs.`,
      sees: ['Ses voyages et la capacité restante', 'Commandes reçues et commandes ouvertes du trajet', 'Tarif net au kilo et solde de ses gains', 'Proposer une nouvelle destination (prix validé par l’admin)'],
      cannot: ['Le numéro du client sans accord admin', 'Les commandes des autres importateurs'],
      pages: [['/importateur', 'Tableau de bord'], ['/importateur/voyages', 'Voyages'], ['/importateur/prix', 'Tarifs']],
      pick: importer as RoleCard['pick'],
    },
    {
      key: 'admin',
      Icon: ShieldCheck,
      title: 'Admin CabaHub',
      who: `Équipe CabaHub. ${count('admin')} compte(s). Le super admin gère aussi les admins.`,
      sees: ['Tout : commandes, utilisateurs, voyages, prix et marges', 'Validation des fournisseurs, routes, paiements', 'Partage des contacts, messages surveillés', 'Catalogue, import, suivi des prix, Meta'],
      cannot: [],
      pages: [['/admin', 'À traiter']],
      pick: admin as RoleCard['pick'],
    },
  ];

  return (
    <>
      <PageHeader
        title="Voir en tant que"
        subtitle="Parcourez CabaHub exactement comme chaque type de compte le voit. Lecture seule : aucune action n’est enregistrée, et le bandeau jaune permet de revenir à tout moment."
      />
      <Flash sp={sp} />
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => {
          const start = c.key === 'visiteur' ? '/voir-en-tant/commencer?u=visiteur' : c.pick ? `/voir-en-tant/commencer?u=${c.pick.id}` : null;
          return (
            <div key={c.key} className="card flex flex-col p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700" aria-hidden><c.Icon className="h-5 w-5" strokeWidth={1.85} /></span>
                <div>
                  <h2 className="font-display text-lg font-bold">{c.title}</h2>
                  <p className="muted text-sm">{c.who}</p>
                </div>
              </div>
              <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">Voit et fait</div>
                  <ul className="mt-1.5 space-y-1">{c.sees.map((x) => <li key={x}>✓ {x}</li>)}</ul>
                </div>
                {c.cannot.length > 0 && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-rose-700">Ne voit pas</div>
                    <ul className="mt-1.5 space-y-1 text-ink-soft">{c.cannot.map((x) => <li key={x}>✕ {x}</li>)}</ul>
                  </div>
                )}
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                {start ? (
                  <>
                    <a href={start} className="btn-primary btn-sm"><Eye className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Voir {c.key === 'visiteur' ? 'comme un visiteur' : `comme ${c.pick?.company}`}</a>
                    {c.pages.slice(1).map(([h, l]) => (
                      <a key={h} href={`${start}&vers=${encodeURIComponent(h)}`} className="btn-ghost btn-sm">{l}</a>
                    ))}
                  </>
                ) : (
                  <span className="muted text-sm">Aucun compte de ce type pour l’instant.</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6"><Section title="Choisir un compte précis">
        <form className="flex flex-wrap gap-2">
          <input name="q" defaultValue={sp.q ?? ''} placeholder="Société, téléphone, e-mail ou CB-012" className="input max-w-sm" />
          <button className="btn-secondary">Chercher</button>
        </form>
        {sp.q && (
          <ul className="mt-4 divide-y divide-slate-100">
            {found.length === 0 && <li className="py-3 muted">Aucun compte trouvé.</li>}
            {found.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <Link href={`/admin/utilisateurs/${u.id}`} className="font-semibold hover:underline">{u.company}</Link>{' '}
                  <span className="text-xs text-ink-soft">CB-{String(u.id).padStart(3, '0')} · {u.role}</span>
                </span>
                <a href={`/voir-en-tant/commencer?u=${u.id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Voir en tant que</a>
              </li>
            ))}
          </ul>
        )}
      </Section></div>
    </>
  );
}
