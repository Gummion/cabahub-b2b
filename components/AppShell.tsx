import Link from 'next/link';
import { logout } from '@/app/actions/auth';
import { alias, isAdmin } from '@/lib/auth';
import { Row, qp } from '@/lib/db';
import { unreadCount } from '@/lib/queries';
import { ensureExtraSchema } from '@/lib/schema';
import { Logo } from './brand';
import { MobileMenu, NavLink } from './NavLink';

type Item = { href: string; label: string; badge?: number };

async function adminBadges(): Promise<Record<string, number>> {
  await ensureExtraSchema();
  const [r, verif] = await Promise.all([
    qp(`SELECT
      (SELECT COUNT(*) FROM price_requests WHERE status = 'pending')::int AS prix,
      (SELECT COUNT(*) FROM routes WHERE approval = 'pending')::int AS destinations,
      (SELECT COUNT(*) FROM help_requests WHERE status = 'new')::int AS aide,
      (SELECT COUNT(*) FROM products WHERE status = 'published' AND source_url IS NOT NULL AND (price_checked_at IS NULL OR price_checked_at < now() - interval '14 days'))::int AS suiviprix,
      (SELECT COUNT(*) FROM contact_requests WHERE status = 'pending')::int AS contacts,
      (SELECT COUNT(*) FROM settlements WHERE status = 'submitted')::int AS soldes,
      (SELECT COUNT(*) FROM product_requests WHERE status = 'new')::int AS "demandesProduits",
      (SELECT COUNT(*) FROM suppliers WHERE NOT validated)::int AS "fournisseurs",
      (SELECT COUNT(*) FROM trips WHERE status = 'pending')::int AS voyages,
      (SELECT COUNT(*) FROM users WHERE role = 'importer' AND NOT verified AND status = 'active')::int AS users,
      (SELECT COUNT(*) FROM orders WHERE status IN ('disputed') OR (status = 'open' AND created_at < now() - interval '48 hours'))::int AS commandes,
      (SELECT COUNT(*) FROM messages WHERE masked AND created_at > now() - interval '7 days')::int AS messages`),
    qp(`SELECT COUNT(*)::int AS c FROM product_verifications WHERE status = 'new'`).catch(() => [{ c: 0 }]),
  ]);
  return { ...r[0], verifications: Number(verif[0]?.c ?? 0) };
}

export async function AppShell({ user, children }: { user: Row; children: React.ReactNode }) {
  const unread = await unreadCount(user.id);
  let items: Item[];
  if (isAdmin(user)) {
    const b = await adminBadges();
    items = [
      { href: '/admin', label: 'À traiter' },
      { href: '/admin/commandes', label: 'Commandes', badge: b.commandes },
      { href: '/admin/voyages', label: 'Voyages', badge: b.voyages },
      { href: '/admin/utilisateurs', label: 'Utilisateurs', badge: b.users },
      { href: '/admin/voir-en-tant', label: 'Voir en tant que' },
      { href: '/admin/statistiques', label: 'Statistiques' },
      { href: '/admin/prix', label: 'Grille de prix', badge: b.destinations },
      { href: '/admin/devises', label: 'Taux des devises' },
      { href: '/admin/demandes-prix', label: 'Changements de tarif', badge: b.prix },
      { href: '/admin/contacts', label: 'Partage de contacts', badge: b.contacts },
      { href: '/admin/messages', label: 'Messages surveillés', badge: b.messages },
      { href: '/admin/soldes', label: 'Soldes importateurs', badge: b.soldes },
      { href: '/admin/produits', label: 'Produits' },
      { href: '/admin/produits/suivi', label: 'Suivi des prix', badge: b.suiviprix },
      { href: '/admin/aide', label: 'Demandes d’aide', badge: b.aide },
      { href: '/admin/fournisseurs', label: 'Fournisseurs', badge: b.fournisseurs },
      { href: '/admin/demandes-produits', label: 'Demandes de devis', badge: b.demandesProduits },
      { href: '/admin/verifications', label: 'Vérifications produits', badge: b.verifications },
      { href: '/admin/documents', label: 'Documents' },
      { href: '/admin/parametres', label: 'Paramètres et champs' },
      { href: '/admin/journal', label: 'Journal' },
    ];
  } else if (user.role === 'importer') {
    items = [
      { href: '/importateur', label: 'Tableau de bord' },
      { href: '/importateur/voyages', label: 'Mes voyages' },
      { href: '/importateur/commandes', label: 'Mes commandes' },
      { href: '/importateur/commandes-ouvertes', label: 'Commandes ouvertes' },
      { href: '/importateur/prix', label: 'Mes tarifs' },
      { href: '/importateur/solde', label: 'Mon solde CabaHub' },
      { href: '/importateur/documents', label: 'Mes documents' },
    ];
  } else {
    items = [
      { href: '/client', label: 'Tableau de bord' },
      { href: '/client/commandes/nouvelle', label: 'Nouvelle commande' },
      { href: '/client/commandes', label: 'Mes commandes' },
      { href: '/voyages', label: 'Voyages à venir' },
    ];
  }
  items.push({ href: '/notifications', label: 'Notifications', badge: unread }, { href: '/profil', label: 'Mon profil' });

  const nav = (
    <nav className="space-y-1">
      {items.map((i) => (
        <NavLink key={i.href} href={i.href} badge={i.badge}>
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
  const who = (
    <div className="rounded-xl bg-slate-50 p-3 text-xs">
      <div className="font-semibold text-ink">{user.company}</div>
      <div className="text-ink-soft">
        {isAdmin(user) ? (user.role === 'superadmin' ? 'Super admin' : 'Admin') : alias(user)}
      </div>
      <form action={logout} className="mt-2">
        <button className="link text-xs">Se déconnecter</button>
      </form>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-6 border-r border-slate-200 bg-white p-4 lg:flex">
        <Link href="/" className="flex items-center gap-2 px-1">
          <Logo className="h-10" />
          <span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-bold text-white">B2B</span>
        </Link>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        {who}
      </aside>
      <header className="relative flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <Logo className="h-10" />
        </Link>
        <MobileMenu>
          {nav}
          <div className="mt-3">{who}</div>
        </MobileMenu>
      </header>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
