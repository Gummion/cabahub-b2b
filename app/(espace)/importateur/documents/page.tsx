import Link from 'next/link';
import { DocLauncher } from '@/components/DocLauncher';
import { PageHeader, Section } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d } from '@/lib/format';
import { tripDocs } from '@/lib/docs';

export const metadata = { title: 'Mes documents' };


export default async function ImporterDocuments() {
  const u = await requireUser(['importer']);
  const trips = await qp(
    `SELECT t.id, t.depart_date, r.origin_city, r.dest_city FROM trips t JOIN routes r ON r.id = t.route_id
     WHERE t.importer_id = $1 ORDER BY t.depart_date DESC LIMIT 50`,
    [u.id],
  );
  const opts = trips.map((t) => ({ value: String(t.id), label: `${t.origin_city} → ${t.dest_city} · départ ${d(t.depart_date)}` }));
  return (
    <>
      <PageHeader title="Mes documents" subtitle="Tous les documents dont vous avez besoin, générés à partir de vos voyages et commandes." />
      <div className="space-y-6">
        <Section title="Pour un voyage">
          <DocLauncher select={{ label: 'Voyage', options: opts }} docs={tripDocs} />
        </Section>
        <Section title="Comptabilité et solde">
          <DocLauncher
            period
            docs={[
              { label: 'Registre des recettes', href: `/api/pdf/importateur/${u.id}?doc=registre`, hint: 'Pour tenir la comptabilité simplifiée d’auto-entrepreneur' },
              { label: 'Note de commission CabaHub', href: `/api/pdf/importateur/${u.id}?doc=commission`, hint: 'Commissions à reverser sur la période' },
            ]}
          />
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <DocLauncher
              docs={[
                { label: 'Relevé du solde CabaHub', href: `/api/pdf/solde/${u.id}`, hint: 'Tout ce qui est dû, réglé et en attente' },
                { label: 'Attestation d’activité', href: `/api/pdf/importateur/${u.id}?doc=attestation`, hint: 'Voyages et commandes réalisés via CabaHub' },
              ]}
            />
          </div>
        </Section>
        <Section title="Pour une commande">
          <p className="muted">
            Devis, bon de commande, mandat d’achat à cacheter, déclaration de contenu, récapitulatif des paiements et bon de remise : ouvrez la commande
            dans <Link href="/importateur/commandes" className="link">Mes commandes</Link>, les boutons sont en haut de la page.
          </p>
        </Section>
      </div>
    </>
  );
}
