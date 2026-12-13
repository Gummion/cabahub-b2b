import { submitSettlement } from '@/app/actions/importer';
import { Alert, Flash, PageHeader, Section, Stat, StatusBadge } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d, da, REQ_STATUS } from '@/lib/format';
import { getSettings, importerBalance } from '@/lib/pricing';

export const metadata = { title: 'Mon solde CabaHub' };

export default async function Solde({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser(['importer']);
  const s = await getSettings();
  const bal = await importerBalance(u.id, s.settlement_days);
  const [orders, sets] = await Promise.all([
    qp(`SELECT id, number, delivered_at, total_client_da, cabahub_da FROM orders WHERE importer_id = $1 AND status IN ('delivered','completed') ORDER BY delivered_at DESC`, [u.id]),
    qp(`SELECT * FROM settlements WHERE importer_id = $1 ORDER BY created_at DESC`, [u.id]),
  ]);
  return (
    <>
      <PageHeader
        title="Mon solde CabaHub"
        subtitle={`Vous encaissez le total auprès du client, puis vous reversez la part CabaHub sous ${s.settlement_days} jours après la remise.`}
        action={<a href={`/api/pdf/solde/${u.id}`} target="_blank" className="btn-secondary btn-sm">Relevé PDF</a>}
      />
      <Flash sp={sp} />
      {bal.overdue > 0 && <div className="mb-4"><Alert tone="red">{da(bal.overdue)} en retard : vous ne pouvez plus publier de voyage ni accepter de commande.</Alert></div>}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Solde dû" value={da(bal.balance)} />
        <Stat label="Dont en retard" value={da(bal.overdue)} />
        <Stat label="Règlements en validation" value={da(bal.pending)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Section title="Commandes remises">
            <table className="table">
              <thead><tr><th>Commande</th><th>Remise</th><th>Encaissé</th><th>Part CabaHub</th></tr></thead>
              <tbody>{orders.map((o) => <tr key={o.id}><td><a className="link" href={`/commandes/${o.id}`}>{o.number}</a></td><td>{d(o.delivered_at)}</td><td>{da(o.total_client_da)}</td><td className="font-medium">{da(o.cabahub_da)}</td></tr>)}</tbody>
            </table>
          </Section>
          <Section title="Mes règlements">
            <table className="table">
              <thead><tr><th>Date</th><th>Montant</th><th>Moyen</th><th>Statut</th></tr></thead>
              <tbody>{sets.map((x) => <tr key={x.id}><td>{d(x.created_at)}</td><td>{da(x.amount_da)}</td><td>{x.method ?? '—'}</td><td><StatusBadge map={REQ_STATUS} value={x.status} /></td></tr>)}</tbody>
            </table>
          </Section>
        </div>
        <Section title="Déclarer un règlement">
          <form action={submitSettlement} className="space-y-3">
            <label className="block"><span className="label">Montant (DA)</span><input name="amount" inputMode="decimal" required defaultValue={bal.balance > 0 ? bal.balance - bal.pending : ''} className="input" /></label>
            <label className="block"><span className="label">Moyen</span><select name="method" className="input"><option>Virement bancaire</option><option>CCP</option><option>BaridiMob</option><option>Dépôt en espèces</option></select></label>
            <label className="block"><span className="label">Preuve</span><input type="file" name="proof" required accept="image/*,application/pdf" className="input" /></label>
            <label className="block"><span className="label">Note</span><input name="note" className="input" /></label>
            <button className="btn-primary w-full">Envoyer</button>
          </form>
        </Section>
      </div>
    </>
  );
}
