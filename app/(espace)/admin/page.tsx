import Link from 'next/link';
import { updateRates } from '@/app/actions/admin';
import { Alert, Flash, PageHeader, Section, Stat } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d, da, dt, n } from '@/lib/format';
import { getSettings } from '@/lib/pricing';
import { ensureExtraSchema } from '@/lib/schema';
import { SITE_URL, waLink } from '@/lib/site';

export const metadata = { title: 'À traiter' };

export default async function AdminHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireAdmin();
  await ensureExtraSchema();
  const s = await getSettings();
  const [[c], verifRows] = await Promise.all([
    qp(`SELECT
      (SELECT COUNT(*) FROM price_requests WHERE status = 'pending')::int AS prix,
      (SELECT COUNT(*) FROM contact_requests WHERE status = 'pending')::int AS contacts,
      (SELECT COUNT(*) FROM settlements WHERE status = 'submitted')::int AS reglements,
      (SELECT COUNT(*) FROM trips WHERE status = 'pending')::int AS voyages,
      (SELECT COUNT(*) FROM users WHERE role = 'importer' AND NOT verified AND status = 'active')::int AS importateurs,
      (SELECT COUNT(*) FROM orders WHERE status = 'disputed')::int AS litiges,
      (SELECT COUNT(*) FROM orders WHERE status = 'open' AND importer_id IS NULL AND created_at < now() - interval '48 hours')::int AS sans_importateur,
      (SELECT COUNT(*) FROM payments WHERE status = 'disputed')::int AS paiements_contestes,
      (SELECT COUNT(*) FROM orders WHERE created_at::date = CURRENT_DATE)::int AS cmd_jour,
      (SELECT COUNT(*) FROM orders WHERE status NOT IN ('completed','cancelled'))::int AS cmd_cours,
      (SELECT COALESCE(SUM(cabahub_da),0) FROM orders WHERE status IN ('delivered','completed')) AS commissions,
      (SELECT COALESCE(SUM(amount_da),0) FROM settlements WHERE status = 'validated') AS encaisse,
      (SELECT COUNT(*) FROM trips WHERE status IN ('published','full') AND depart_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7)::int AS departs,
      (SELECT COUNT(*) FROM users WHERE role IN ('client','importer'))::int AS users`),
    qp(`SELECT COUNT(*)::int AS c FROM product_verifications WHERE status = 'new'`).catch(() => [{ c: 0 }]),
  ]);
  const verificationsCount = Number(verifRows[0]?.c ?? 0);
  const rates = await qp('SELECT * FROM currencies ORDER BY code');
  const guests = await qp(
    `SELECT o.id, o.number, o.guest_name, o.guest_wilaya, o.public_token, o.total_client_da, o.est_weight_kg, o.created_at, c.phone,
       r.origin_city, r.dest_city
     FROM orders o JOIN users c ON c.id = o.client_id JOIN routes r ON r.id = o.route_id
     WHERE o.source = 'landing' AND o.guest_confirmed_at IS NULL AND o.status = 'open' ORDER BY o.created_at`,
  );
  const stale = rates.filter((r) => Date.now() - new Date(r.updated_at).getTime() > s.rate_alert_hours * 3600 * 1000);
  const log = await qp(`SELECT a.*, us.company FROM audit_log a LEFT JOIN users us ON us.id = a.actor_id ORDER BY a.created_at DESC LIMIT 12`);
  const todo: [string, number, string][] = [
    ['Commandes sans compte à confirmer (WhatsApp)', guests.length, '/admin#a-confirmer'],
    ['Litiges à trancher', c.litiges, '/admin/commandes?statut=disputed'],
    ['Paiements contestés', c.paiements_contestes, '/admin/commandes?statut=disputed'],
    ['Commandes sans importateur depuis 48 h', c.sans_importateur, '/admin/commandes?statut=open'],
    ['Changements de tarif', c.prix, '/admin/demandes-prix'],
    ['Demandes de partage de coordonnées', c.contacts, '/admin/contacts'],
    ['Règlements importateurs à valider', c.reglements, '/admin/soldes'],
    ['Voyages à valider', c.voyages, '/admin/voyages'],
    ['Importateurs à vérifier', c.importateurs, '/admin/utilisateurs?filtre=a_verifier'],
    ['Produits à vérifier (autorisation)', verificationsCount, '/admin/verifications'],
  ];
  return (
    <>
      <PageHeader title="À traiter" subtitle={`Bonjour ${u.full_name ?? ''}. Voici ce qui attend une décision.`} action={<Link href="/admin/commandes/nouvelle" className="btn-primary">Commande assistée</Link>} />
      <Flash sp={sp} />
      {stale.length > 0 && (
        <div className="mb-6"><Alert tone="amber">Taux à mettre à jour : {stale.map((r) => r.code).join(', ')} (pas modifié depuis plus de {s.rate_alert_hours} h).</Alert></div>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Commandes du jour" value={c.cmd_jour} href="/admin/commandes" />
        <Stat label="Commandes en cours" value={c.cmd_cours} href="/admin/commandes" />
        <Stat label="Commissions CabaHub (remises)" value={da(c.commissions)} hint={`${da(c.encaisse)} déjà réglés`} href="/admin/soldes" />
        <Stat label="Départs dans 7 jours" value={c.departs} hint={`${c.users} utilisateurs`} href="/admin/voyages" />
      </div>
      {guests.length > 0 && (
        <div id="a-confirmer" className="mb-6 scroll-mt-20">
          <Section title={`Commandes sans compte à confirmer (${guests.length})`}>
            <ul className="divide-y divide-slate-100">
              {guests.map((g) => {
                const wa = waLink(
                  g.phone,
                  `Bonjour ${g.guest_name ?? ''}, ici l’équipe CabaHub. Nous avons bien reçu votre commande ${g.number} (${g.origin_city} → ${g.dest_city}, ${n(g.est_weight_kg)} kg, total estimé ${n(g.total_client_da)} DA). Pouvez-vous nous la confirmer ? Suivi : ${SITE_URL}/suivi/${g.public_token} (ou sur ${SITE_URL}/suivi avec le code ${g.number} et votre téléphone)`,
                );
                return (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <Link href={`/commandes/${g.id}`} className="font-semibold hover:text-brand-600">{g.number}</Link>{' '}
                      <span className="muted">· {g.guest_name} · {g.guest_wilaya} · {g.phone} · {g.origin_city} → {g.dest_city} · {dt(g.created_at)}</span>
                    </div>
                    <div className="flex gap-2">
                      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-whatsapp">WhatsApp</a>}
                      <Link href={`/commandes/${g.id}`} className="btn-secondary btn-sm">Ouvrir</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Section title="File d’attente">
          <ul className="divide-y divide-slate-100">
            {todo.map(([label, count, href]) => (
              <li key={label}>
                <Link href={href} className="flex items-center justify-between py-3 hover:text-brand-600">
                  <span>{label}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${count ? 'bg-red-500 text-white' : 'bg-slate-100 text-ink-soft'}`}>{count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        <div className="space-y-6">
          <Section title="Taux du jour">
            <form action={updateRates} className="space-y-2">
              <input type="hidden" name="back" value="/admin" />
              {rates.map((r) => (
                <label key={r.code} className="flex items-center gap-3">
                  <span className="w-28 text-sm">1 {r.code} =</span>
                  <input name={`rate_${r.code}`} defaultValue={n(r.rate_da, 2).replace(/\s/g, '')} className="input" inputMode="decimal" />
                  <span className="text-sm">DA</span>
                </label>
              ))}
              <button className="btn-primary btn-sm w-full">Enregistrer les taux</button>
              <p className="hint">Dernière mise à jour : {d(rates.map((r) => r.updated_at).sort().at(-1))}</p>
            </form>
          </Section>
          <Section title="Dernières actions" action={<Link href="/admin/journal" className="link text-sm">Journal</Link>}>
            <ul className="space-y-2 text-xs">
              {log.map((l) => <li key={l.id}><span className="text-ink-soft">{dt(l.created_at)}</span> · {l.company ?? 'Système'} · {l.action.replace(/_/g, ' ')}</li>)}
            </ul>
          </Section>
        </div>
      </div>
    </>
  );
}
