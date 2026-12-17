import { Eye } from 'lucide-react';
import { getViewAs } from '@/lib/auth';
import { ViewAsGuard } from './ViewAsGuard';

const ROLE: Record<string, string> = { client: 'client', importer: 'importateur', admin: 'admin', superadmin: 'super admin' };

/** Bandeau toujours visible pendant « Voir en tant que ». */
export async function ViewAsBanner() {
  const va = await getViewAs();
  if (!va) return null;
  const who = va.target
    ? `${ROLE[String(va.target.role)] ?? va.target.role} ${va.target.company ?? ''} (CB-${String(va.target.id).padStart(3, '0')})`
    : 'visiteur non connecté';
  return (
    <>
    <ViewAsGuard />
    <div className="relative z-50 bg-signal text-ink shadow">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden /> Vous voyez le site <b>en tant que {who}</b> · lecture seule, aucune action n’est enregistrée
        </span>
        <span className="flex gap-2">
          <a href="/voir-en-tant/quitter" className="rounded-lg bg-ink/10 px-3 py-1.5 font-semibold hover:bg-ink/20">Changer</a>
          <a href="/voir-en-tant/quitter?vers=utilisateurs" className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-white">Quitter</a>
        </span>
      </div>
    </div>
    </>
  );
}
