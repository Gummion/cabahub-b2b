import { DecisionButton } from '@/components/DecisionButton';
import { answerCounter, createPriceRequest, proposeRoute } from '@/app/actions/importer';
import { Flash, PageHeader, Section, StatusBadge } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { qp } from '@/lib/db';
import { d, n, PRICE_FIELDS, REASONS, REQ_STATUS } from '@/lib/format';
import { getSettings, resolvePricing } from '@/lib/pricing';
import { activeRoutes } from '@/lib/queries';

export const metadata = { title: 'Mes tarifs' };

export default async function MyPrices({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser(['importer']);
  const s = await getSettings();
  const routes = await activeRoutes();
  const eff = [];
  for (const r of routes) eff.push({ r, p: await resolvePricing({ routeId: r.id, importerId: u.id, settings: s }) });
  const [myRoutes, currencies] = await Promise.all([
    qp(`SELECT * FROM routes WHERE proposed_by = $1 ORDER BY created_at DESC`, [u.id]),
    qp('SELECT code, name FROM currencies ORDER BY code'),
  ]);
  const reqs = await qp(
    `SELECT pr.*, r.origin_city, r.dest_city FROM price_requests pr JOIN routes r ON r.id = pr.route_id WHERE importer_id = $1 ORDER BY created_at DESC`,
    [u.id],
  );
  return (
    <>
      <PageHeader title="Mes tarifs" subtitle="Les tarifs sont fixés par CabaHub pour que tous les clients paient le même prix. Vous pouvez demander un changement justifié." />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Section title="Vos tarifs actuels">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Trajet</th><th>Vous touchez</th><th>Commission d’achat</th><th>Le client paie</th></tr></thead>
                <tbody>
                  {eff.map(({ r, p }) => p && (
                    <tr key={r.id}>
                      <td className="font-medium">{r.origin_city} → {r.dest_city}</td>
                      <td className="font-semibold text-emerald-700">{n(p.importerRateDa)} DA/kg</td>
                      <td>{n(p.purchasePct, 1)} % (min {n(p.purchaseMinDa)} DA)</td>
                      <td>{n(p.importerRateDa * (1 + p.marginPct / 100))} DA/kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          <Section title="Mes demandes">
            {reqs.length === 0 ? <p className="muted">Aucune demande.</p> : (
              <div className="space-y-3">
                {reqs.map((r) => (
                  <div key={r.id} className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                    <div className="flex items-center justify-between">
                      <div className="font-medium">{r.origin_city} → {r.dest_city} · {PRICE_FIELDS[r.field]}</div>
                      <StatusBadge map={REQ_STATUS} value={r.status} />
                    </div>
                    <div className="mt-1 text-sm">{n(r.current_value)} → <b>{n(r.requested_value)}</b> · {r.reason_category} · {d(r.created_at)}</div>
                    {r.admin_note && <div className="mt-1 text-sm text-ink-soft">Réponse CabaHub : {r.admin_note}</div>}
                    {r.status === 'countered' && (
                      <form action={answerCounter} className="mt-3 flex flex-wrap items-center gap-2">
                        <input type="hidden" name="request_id" value={r.id} />
                        <span className="text-sm">CabaHub propose <b>{n(r.counter_value)}</b></span>
                        <DecisionButton value="accept" className="btn-primary btn-sm">J’accepte</DecisionButton>
                        <DecisionButton value="refuse" className="btn-secondary btn-sm">Je refuse</DecisionButton>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
        <Section title="Proposer une nouvelle destination">
          <form action={proposeRoute} className="space-y-3">
            <p className="muted">Vous voyagez vers une ville qui n’est pas dans la liste ? Proposez-la. CabaHub vérifie, fixe le prix pour tous les clients, puis l’ouvre à vos voyages.</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="label">Ville de réception des colis (à l’étranger)</span><input name="origin_city" required className="input" placeholder="Guangzhou" /></label>
              <label className="block"><span className="label">Pays</span><input name="origin_country" required className="input" placeholder="Chine" /></label>
              <label className="block"><span className="label">Arrivée</span><input name="dest_city" defaultValue="Alger" className="input" /></label>
              <label className="block"><span className="label">Devise sur place</span>
                <select name="currency" className="input">{currencies.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select>
              </label>
              <label className="col-span-2 block"><span className="label">Tarif que vous souhaitez (DA/kg)</span><input name="proposed_rate_da" required inputMode="decimal" className="input" placeholder="1800" /><span className="hint">Indicatif : le prix final est fixé et validé par CabaHub.</span></label>
              <label className="col-span-2 block"><span className="label">Précisions (fréquence, poids possible, marchés visités)</span><textarea name="note" rows={2} className="input" /></label>
            </div>
            <button className="btn-primary w-full">Proposer la destination</button>
          </form>
          {myRoutes.length > 0 && (
            <ul className="mt-4 space-y-2 text-sm">
              {myRoutes.map((r) => (
                <li key={r.id} className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <b>{r.origin_city} → {r.dest_city}</b>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.approval === 'approved' ? 'bg-emerald-100 text-emerald-800' : r.approval === 'refused' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                      {r.approval === 'approved' ? 'Validée' : r.approval === 'refused' ? 'Refusée' : 'En attente de CabaHub'}
                    </span>
                  </div>
                  <div className="text-ink-soft">Souhaité : {n(r.proposed_rate_da)} DA/kg{r.approval === 'approved' ? ` · fixé par CabaHub : ${n(r.importer_rate_da)} DA/kg` : ''} · {d(r.created_at)}</div>
                  {r.admin_note && <div className="text-ink-soft">CabaHub : {r.admin_note}</div>}
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Demander un changement">
          <form action={createPriceRequest} className="space-y-3">
            <label className="block"><span className="label">Trajet</span>
              <select name="route_id" className="input">{routes.map((r) => <option key={r.id} value={r.id}>{r.origin_city} → {r.dest_city}</option>)}</select>
            </label>
            <label className="block"><span className="label">Élément</span>
              <select name="field" className="input">
                <option value="importer_rate_da">Mon tarif au kg (DA)</option>
                <option value="purchase_pct">Commission d’achat (%)</option>
              </select>
            </label>
            <label className="block"><span className="label">Nouvelle valeur demandée</span><input name="requested_value" inputMode="decimal" required className="input" /></label>
            <label className="block"><span className="label">Motif</span>
              <select name="reason_category" className="input">{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
            </label>
            <label className="block"><span className="label">Justificatif</span><input type="file" name="proof" accept="image/*,application/pdf" className="input" /><span className="hint block">Facture d’excédent, billet… Obligatoire sauf motif « Autre ».</span></label>
            <label className="block"><span className="label">Explication</span><textarea name="justification" rows={3} className="input" /></label>
            <label className="block"><span className="label">Portée</span>
              <select name="scope" className="input"><option value="importer">Pour moi seulement</option><option value="route">Révision de la grille du trajet</option></select>
            </label>
            <button className="btn-primary w-full">Envoyer la demande</button>
            <p className="hint">Une seule demande en cours par trajet. Le taux des devises n’est pas négociable.</p>
          </form>
        </Section>
      </div>
    </>
  );
}
