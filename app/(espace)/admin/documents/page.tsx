import Link from 'next/link';
import { tripDocs } from '@/lib/docs';
import { DocLauncher } from '@/components/DocLauncher';
import { PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d } from '@/lib/format';

export const metadata = { title: 'Documents' };

export default async function AdminDocuments() {
  await requireAdmin();
  const [imps, trips] = await Promise.all([
    qp(`SELECT id, company, full_name FROM users WHERE role = 'importer' ORDER BY company`),
    qp(
      `SELECT t.id, t.depart_date, r.origin_city, r.dest_city, us.company FROM trips t JOIN routes r ON r.id = t.route_id
       JOIN users us ON us.id = t.importer_id ORDER BY t.depart_date DESC LIMIT 200`,
    ),
  ]);
  const impOpts = imps.map((i) => ({ value: String(i.id), label: `CB-${String(i.id).padStart(3, '0')} · ${i.full_name || i.company}` }));
  const tripOpts = trips.map((t) => ({ value: String(t.id), label: `V-${String(t.id).padStart(4, '0')} · ${t.origin_city} → ${t.dest_city} · ${d(t.depart_date)} · ${t.company}` }));
  return (
    <>
      <PageHeader title="Documents" subtitle="Générez les rapports, relevés et documents de chaque importateur ou voyage." />
      <div className="space-y-6">
        <Section title="Pilotage de CabaHub">
          <DocLauncher
            period
            docs={[
              { label: 'Rapport d’activité', href: '/api/pdf/admin?doc=rapport', hint: 'Chiffres clés, trajets, types, meilleurs importateurs' },
              { label: 'Export des commandes', href: '/api/export/commandes', hint: 'Toutes les commandes de la période', csv: true },
              { label: 'Export des voyages', href: '/api/export/voyages', hint: 'Voyages créés sur la période', csv: true },
              { label: 'Export des règlements', href: '/api/export/reglements', hint: 'Paiements des importateurs à CabaHub', csv: true },
            ]}
          />
          <div className="mt-2">
            <DocLauncher
              docs={[
                { label: 'État des soldes importateurs', href: '/api/pdf/admin?doc=soldes', hint: 'Dû, réglé, en attente, en retard, à ce jour' },
                { label: 'Export des utilisateurs', href: '/api/export/utilisateurs', hint: 'Clients et importateurs', csv: true },
              ]}
            />
          </div>
        </Section>
        <Section title="Pour un importateur">
          <DocLauncher
            select={{ label: 'Importateur', options: impOpts }}
            period
            docs={[
              { label: 'Note de commission CabaHub', href: '/api/pdf/importateur/{id}?doc=commission', hint: 'À envoyer à l’importateur pour la période' },
              { label: 'Registre des recettes', href: '/api/pdf/importateur/{id}?doc=registre', hint: 'Ses recettes encaissées sur la période' },
              { label: 'Fiche importateur', href: '/api/pdf/importateur/{id}?doc=fiche', hint: 'Identité, documents, activité, solde (interne)' },
              { label: 'Attestation d’activité', href: '/api/pdf/importateur/{id}?doc=attestation', hint: 'À remettre à l’importateur' },
              { label: 'Relevé du solde', href: '/api/pdf/solde/{id}', hint: 'Toutes périodes' },
            ]}
          />
        </Section>
        <Section title="Pour un voyage">
          <DocLauncher select={{ label: 'Voyage', options: tripOpts }} docs={tripDocs} />
        </Section>
        <Section title="Pour une commande">
          <p className="muted">
            Devis, bon de commande, mandat d’achat, paiements, déclaration de contenu et bon de remise : ouvrez la commande depuis{' '}
            <Link href="/admin/commandes" className="link">Commandes</Link>.
          </p>
        </Section>
      </div>
    </>
  );
}
