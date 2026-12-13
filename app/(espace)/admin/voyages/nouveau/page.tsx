import { createTrip } from '@/app/actions/importer';
import { TripForm } from '@/components/TripForm';
import { Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { activeRoutes } from '@/lib/queries';

export const metadata = { title: 'Créer un voyage' };

export default async function AdminNewTrip({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const [routes, importers] = await Promise.all([
    activeRoutes(),
    qp(`SELECT id, company FROM users WHERE role = 'importer' AND status = 'active' ORDER BY company`),
  ]);
  return (
    <>
      <PageHeader title="Créer un voyage pour un importateur" subtitle="Le voyage est publié directement et l’importateur est prévenu." />
      <Flash sp={sp} />
      <TripForm action={createTrip} routes={routes} importers={importers} formPath="/admin/voyages/nouveau" />
    </>
  );
}
