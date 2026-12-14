import { SupplierForm } from '@/components/SupplierForm';
import { Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Nouveau fournisseur' };

export default async function NewSupplier({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Nouveau fournisseur" subtitle="Ce que vous avez appris en discutant avec lui : paiement, livraison à l’hôtel, documents." />
      <Flash sp={sp} />
      <Section title="Fiche fournisseur"><SupplierForm s={null} /></Section>
    </>
  );
}
