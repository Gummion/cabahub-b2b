import { addCurrency, updateRates } from '@/app/actions/admin';
import { Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt, n } from '@/lib/format';

export const metadata = { title: 'Taux des devises' };

export default async function Devises({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const [rates, hist] = await Promise.all([
    qp('SELECT * FROM currencies ORDER BY code'),
    qp(`SELECT h.*, u.company FROM rate_history h LEFT JOIN users u ON u.id = h.by_user ORDER BY h.created_at DESC LIMIT 50`),
  ]);
  return (
    <>
      <PageHeader title="Taux des devises" subtitle="Le taux CabaHub est fixé par l’admin seul. Il est figé dans chaque commande au moment où elle est passée." />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Taux actuels">
          <form action={updateRates} className="space-y-3">
            {rates.map((r) => (
              <label key={r.code} className="flex items-center gap-3">
                <span className="w-32 text-sm">1 {r.code} ({r.name})</span>
                <input name={`rate_${r.code}`} defaultValue={String(Number(r.rate_da))} className="input" inputMode="decimal" />
                <span className="w-40 text-xs text-ink-soft">DA · {dt(r.updated_at)}</span>
              </label>
            ))}
            <button className="btn-primary">Enregistrer</button>
          </form>
          <form action={addCurrency} className="mt-6 grid grid-cols-[80px_1fr_100px_auto] gap-2">
            <input name="code" placeholder="GBP" className="input" />
            <input name="name" placeholder="Livre sterling" className="input" />
            <input name="rate" placeholder="Taux" className="input" />
            <button className="btn-secondary">Ajouter</button>
          </form>
        </Section>
        <Section title="Historique">
          <table className="table">
            <thead><tr><th>Date</th><th>Devise</th><th>Taux</th><th>Par</th></tr></thead>
            <tbody>{hist.map((h) => <tr key={h.id}><td>{dt(h.created_at)}</td><td>{h.code}</td><td>{n(h.rate_da, 2)} DA</td><td>{h.company ?? 'Initial'}</td></tr>)}</tbody>
          </table>
        </Section>
      </div>
    </>
  );
}
