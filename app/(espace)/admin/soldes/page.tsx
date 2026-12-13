import { DecisionButton } from '@/components/DecisionButton';
import Link from 'next/link';
import { decideSettlement, recordSettlement } from '@/app/actions/admin';
import { Flash, PageHeader, Section, StatusBadge } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d, da, REQ_STATUS } from '@/lib/format';
import { getSettings, importerBalance } from '@/lib/pricing';

export const metadata = { title: 'Soldes importateurs' };

export default async function Soldes({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const s = await getSettings();
  const importers = await qp(`SELECT id, company FROM users WHERE role = 'importer' ORDER BY company`);
  const rows: (Awaited<ReturnType<typeof importerBalance>> & { id: number; company: string })[] = [];
  for (const i of importers) rows.push({ id: i.id, company: i.company, ...(await importerBalance(i.id, s.settlement_days)) });
  const pending = await qp(`SELECT st.*, u.company FROM settlements st JOIN users u ON u.id = st.importer_id ORDER BY CASE WHEN st.status = 'submitted' THEN 0 ELSE 1 END, st.created_at DESC LIMIT 100`);
  const total = rows.reduce((a, r) => a + r.balance, 0);
  return (
    <>
      <PageHeader title="Soldes importateurs" subtitle={`Chaque importateur encaisse le client puis reverse la part CabaHub sous ${s.settlement_days} jours. Total restant dû : ${da(total)}.`} />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Section title="Règlements">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Importateur</th><th>Date</th><th>Montant</th><th>Moyen</th><th>Preuve</th><th>Statut</th></tr></thead>
                <tbody>
                  {pending.map((x) => (
                    <tr key={x.id}>
                      <td>{x.company}</td><td>{d(x.created_at)}</td><td className="font-medium">{da(x.amount_da)}</td><td>{x.method ?? '—'}</td>
                      <td>{x.proof_file ? <a href={`/api/files/${x.proof_file}`} target="_blank" className="link">voir</a> : '—'}</td>
                      <td>
                        {x.status === 'submitted' ? (
                          <form action={decideSettlement} className="flex gap-1">
                            <input type="hidden" name="id" value={x.id} />
                            <DecisionButton value="validate" className="btn-primary btn-sm">Valider</DecisionButton>
                            <DecisionButton value="reject" className="btn-secondary btn-sm">Refuser</DecisionButton>
                          </form>
                        ) : <StatusBadge map={REQ_STATUS} value={x.status} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          <Section title="Par importateur">
            <table className="table">
              <thead><tr><th>Importateur</th><th>Dû</th><th>Réglé</th><th>Reste</th><th>En retard</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="link" href={`/admin/utilisateurs/${r.id}`}>{r.company}</Link></td>
                    <td>{da(r.owed)}</td><td>{da(r.paid)}</td><td className="font-medium">{da(r.balance)}</td>
                    <td className={r.overdue ? 'font-semibold text-red-700' : ''}>{da(r.overdue)}</td>
                    <td><a href={`/api/pdf/solde/${r.id}`} target="_blank" className="btn-secondary btn-sm">PDF</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
        <Section title="Enregistrer un règlement reçu">
          <form action={recordSettlement} className="space-y-3">
            <select name="importer_id" required className="input"><option value="">Importateur…</option>{importers.map((i) => <option key={i.id} value={i.id}>{i.company}</option>)}</select>
            <input name="amount" placeholder="Montant (DA)" required className="input" />
            <select name="method" className="input"><option>Espèces</option><option>Virement bancaire</option><option>CCP</option><option>BaridiMob</option></select>
            <input name="note" placeholder="Note" className="input" />
            <button className="btn-primary w-full">Enregistrer</button>
          </form>
        </Section>
      </div>
    </>
  );
}
