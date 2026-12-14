import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { Empty, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt } from '@/lib/format';

export const metadata = { title: 'Notifications' };

async function markAll() {
  'use server';
  const u = await requireUser();
  if (!u.__viewAs) await qp('UPDATE notifications SET read = true WHERE user_id = $1', [u.id]);
  revalidatePath('/notifications');
}

export default async function Notifications() {
  const u = await requireUser();
  const rows = await qp('SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [u.id]);
  return (
    <>
      <PageHeader
        title="Notifications"
        action={<form action={markAll}><button className="btn-secondary btn-sm">Tout marquer comme lu</button></form>}
      />
      {rows.length === 0 ? (
        <Empty title="Aucune notification" />
      ) : (
        <div className="card divide-y divide-slate-100">
          {rows.map((r) => (
            <div key={r.id} className={`flex items-start justify-between gap-4 p-4 ${r.read ? '' : 'bg-brand-50/50'}`}>
              <div>
                <div className={r.read ? '' : 'font-semibold'}>{r.text}</div>
                <div className="text-xs text-ink-soft">{dt(r.created_at)}</div>
              </div>
              {r.link && <Link href={r.link} className="btn-secondary btn-sm">Ouvrir</Link>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
