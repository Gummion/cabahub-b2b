import Link from 'next/link';
import { redirect } from 'next/navigation';
import { missingFields } from '@/app/actions/auth';
import { AppShell } from '@/components/AppShell';
import { Alert } from '@/components/ui';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const metadata = { robots: { index: false, follow: false } };

export default async function EspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.must_change_password && !user.__viewAs) redirect('/premiere-connexion');
  const missing = await missingFields(user as never);
  return (
    <AppShell user={user}>
      {missing.length > 0 && (
        <div className="mb-6">
          <Alert tone="amber">
            Pour faire vérifier votre compte par CabaHub, complétez votre profil : {missing.join(', ')}.{' '}
            <Link href="/profil" className="font-semibold underline">Compléter</Link>
          </Alert>
        </div>
      )}
      {children}
    </AppShell>
  );
}
