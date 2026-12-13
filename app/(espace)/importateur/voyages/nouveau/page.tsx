import { redirect } from 'next/navigation';
import { createTrip } from '@/app/actions/importer';
import { TripForm } from '@/components/TripForm';
import { Flash, PageHeader } from '@/components/ui';
import { isAdmin, requireUser } from '@/lib/auth';
import { activeRoutes } from '@/lib/queries';

export const metadata = { title: 'Publier un voyage' };

export default async function NewTrip({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser(['importer']);
  if (isAdmin(u)) redirect('/admin/voyages/nouveau');
  const routes = await activeRoutes();
  return (
    <>
      <PageHeader title="Publier un voyage" subtitle="Vos dates, vos kilos et ce que vous acceptez. Les prix viennent de la grille CabaHub." />
      <Flash sp={sp} />
      <TripForm action={createTrip} routes={routes} formPath="/importateur/voyages/nouveau" />
    </>
  );
}
