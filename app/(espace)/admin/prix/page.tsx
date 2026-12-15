import { addOverride, bulkAdjust, decideRoute, saveRoute, toggleOverride } from '@/app/actions/admin';
import { DecisionButton } from '@/components/DecisionButton';
import { Badge, Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp, Row } from '@/lib/db';
import { d, n, PRICE_FIELDS } from '@/lib/format';
import { getSettings } from '@/lib/pricing';

export const metadata = { title: 'Grille de prix' };

function RouteRow({ r, currencies }: { r?: Row; currencies: Row[] }) {
  return (
    <form action={saveRoute} className="grid items-end gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 md:grid-cols-[1.2fr_1fr_1fr_0.8fr_1fr_0.8fr_0.8fr_0.9fr_auto_auto]">
      <input type="hidden" name="id" value={r?.id ?? ''} />
      <label className="block"><span className="text-xs text-ink-soft">Ville de réception des colis (étranger)</span><input name="origin_city" defaultValue={r?.origin_city ?? ''} placeholder="Ville" className="input" /></label>
      <label className="block"><span className="text-xs text-ink-soft">Pays</span><input name="origin_country" defaultValue={r?.origin_country ?? ''} placeholder="Pays" className="input" /></label>
      <label className="block"><span className="text-xs text-ink-soft">Ville d’arrivée en Algérie</span><input name="dest_city" defaultValue={r?.dest_city ?? 'Alger'} className="input" /></label>
      <label className="block"><span className="text-xs text-ink-soft">Devise</span>
        <select name="currency" defaultValue={r?.currency ?? 'EUR'} className="input">{currencies.map((c) => <option key={c.code}>{c.code}</option>)}</select>
      </label>
      <label className="block"><span className="text-xs text-ink-soft">Importateur DA/kg</span><input name="importer_rate_da" defaultValue={r?.importer_rate_da ?? ''} className="input" /></label>
      <label className="block"><span className="text-xs text-ink-soft">Marge %</span><input name="margin_pct" defaultValue={r?.margin_pct ?? ''} placeholder="défaut" className="input" /></label>
      <label className="block"><span className="text-xs text-ink-soft">Achat %</span><input name="purchase_pct" defaultValue={r?.purchase_pct ?? ''} placeholder="défaut" className="input" /></label>
      <label className="block"><span className="text-xs text-ink-soft">Frais DA</span><input name="service_fee_da" defaultValue={r?.service_fee_da ?? ''} placeholder="défaut" className="input" /></label>
      <label className="flex items-center gap-1 pb-3 text-xs"><input type="checkbox" name="active" defaultChecked={r ? r.active : true} /> Ouvert</label>
      <button className="btn-primary btn-sm mb-1">{r ? 'Enregistrer' : 'Ajouter'}</button>
    </form>
  );
}

export default async function Prix({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const s = await getSettings();
  const [routes, currencies, overrides, importers, clients] = await Promise.all([
    qp(`SELECT * FROM routes WHERE approval = 'approved' ORDER BY active DESC, origin_city`),
    qp('SELECT * FROM currencies ORDER BY code'),
    qp(`SELECT po.*, r.origin_city, r.dest_city, i.company AS importer, c.company AS client FROM price_overrides po
        LEFT JOIN routes r ON r.id = po.route_id LEFT JOIN users i ON i.id = po.importer_id LEFT JOIN users c ON c.id = po.client_id
        ORDER BY po.active DESC, po.created_at DESC`),
    qp(`SELECT id, company FROM users WHERE role = 'importer' ORDER BY company`),
    qp(`SELECT id, company FROM users WHERE role = 'client' ORDER BY company`),
  ]);
  const countries = [...new Set(routes.map((r) => r.origin_country))];
  const proposals = await qp(
    `SELECT r.*, u.company, u.full_name, u.verified,
       (SELECT COUNT(*) FROM trips t WHERE t.importer_id = r.proposed_by AND t.status IN ('completed','published','full'))::int AS trips
     FROM routes r LEFT JOIN users u ON u.id = r.proposed_by WHERE r.approval = 'pending' ORDER BY r.created_at`,
  );
  return (
    <>
      <PageHeader
        title="Grille de prix"
        subtitle={<>Valeurs par défaut : marge {n(s.margin_pct)} %, commission d’achat {n(s.purchase_pct)} % (min {n(s.purchase_min_da)} DA), frais {n(s.service_fee_da)} DA. Modifiables dans <a className="link" href="/admin/parametres">Paramètres</a>. Les commandes déjà passées gardent leur prix.</>}
      />
      <Flash sp={sp} />
      <div className="space-y-6">
        {proposals.length > 0 && (
          <div id="propositions">
            <Section title={`Destinations proposées par les importateurs (${proposals.length})`}>
              <p className="muted mb-3">Elles restent fermées tant que vous ne les validez pas. Vous fixez le tarif : l’importateur ne fixe jamais le prix.</p>
              <div className="space-y-3">
                {proposals.map((r) => (
                  <form key={r.id} action={decideRoute} className="rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200">
                    <input type="hidden" name="id" value={r.id} />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div><b>{r.origin_city} ({r.origin_country}) → {r.dest_city}</b> · proposé par <a className="link" href={`/admin/utilisateurs/${r.proposed_by}`}>{r.company || r.full_name}</a>{r.verified ? ' (vérifié)' : ''} · {r.trips} voyage(s) · le {d(r.created_at)}</div>
                      <div>Tarif souhaité : <b>{n(r.proposed_rate_da)} DA/kg</b> · devise {r.currency}</div>
                    </div>
                    {r.proposal_note && <p className="mt-1 text-sm italic">« {r.proposal_note} »</p>}
                    <div className="mt-3 grid items-end gap-2 md:grid-cols-[1fr_1fr_1fr_0.8fr_1fr_0.8fr_0.8fr_0.9fr]">
                      <label className="block"><span className="text-xs text-ink-soft">Ville de réception des colis (étranger)</span><input name="origin_city" defaultValue={r.origin_city} className="input" /></label>
                      <label className="block"><span className="text-xs text-ink-soft">Pays</span><input name="origin_country" defaultValue={r.origin_country} className="input" /></label>
                      <label className="block"><span className="text-xs text-ink-soft">Ville d’arrivée en Algérie</span><input name="dest_city" defaultValue={r.dest_city} className="input" /></label>
                      <label className="block"><span className="text-xs text-ink-soft">Devise</span><select name="currency" defaultValue={r.currency} className="input">{currencies.map((c) => <option key={c.code}>{c.code}</option>)}</select></label>
                      <label className="block"><span className="text-xs text-ink-soft">Tarif importateur DA/kg</span><input name="importer_rate_da" defaultValue={r.proposed_rate_da ?? ''} className="input" /></label>
                      <label className="block"><span className="text-xs text-ink-soft">Marge %</span><input name="margin_pct" placeholder="défaut" className="input" /></label>
                      <label className="block"><span className="text-xs text-ink-soft">Achat %</span><input name="purchase_pct" placeholder="défaut" className="input" /></label>
                      <label className="block"><span className="text-xs text-ink-soft">Frais DA</span><input name="service_fee_da" placeholder="défaut" className="input" /></label>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input name="admin_note" className="input max-w-md" placeholder="Note pour l’importateur (facultatif)" />
                      <DecisionButton value="approve" className="btn-primary btn-sm">Valider avec ce prix</DecisionButton>
                      <DecisionButton value="refuse" className="btn-secondary btn-sm">Refuser</DecisionButton>
                    </div>
                  </form>
                ))}
              </div>
            </Section>
          </div>
        )}
        <Section title="Trajets">
          <div className="space-y-3">
            {routes.map((r) => (
              <div key={r.id}>
                <div className="mb-1 flex items-center gap-2 text-sm">
                  <b>{r.origin_city} → {r.dest_city}</b>
                  <span className="text-ink-soft">le client paie {n(Number(r.importer_rate_da) * (1 + Number(r.margin_pct ?? s.margin_pct) / 100))} DA/kg</span>
                  {!r.active && <Badge>Fermé</Badge>}
                </div>
                <RouteRow r={r} currencies={currencies} />
              </div>
            ))}
            <div className="pt-3 text-sm font-semibold">Nouveau trajet</div>
            <RouteRow currencies={currencies} />
          </div>
        </Section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="Changement groupé">
            <form action={bulkAdjust} className="space-y-3">
              <p className="muted">Applique un pourcentage au tarif importateur de plusieurs trajets d’un coup.</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="label">Variation (%)</span><input name="pct" placeholder="+5 ou -3" className="input" /></label>
                <label className="block"><span className="label">Trajets depuis</span>
                  <select name="country" className="input"><option value="">Tous les pays</option>{countries.map((c) => <option key={c}>{c}</option>)}</select>
                </label>
              </div>
              <button className="btn-secondary">Appliquer</button>
            </form>
          </Section>

          <Section title="Ajouter une règle de prix">
            <form action={addOverride} className="space-y-3">
              <p className="muted">Pour une période (Ramadan, été), un importateur ou un client. La règle la plus précise l’emporte.</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="label">Réglage</span>
                  <select name="field" className="input">{Object.entries(PRICE_FIELDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </label>
                <label className="block"><span className="label">Valeur</span><input name="value" required className="input" /></label>
                <label className="block"><span className="label">Trajet</span>
                  <select name="route_id" className="input"><option value="">Tous</option>{routes.map((r) => <option key={r.id} value={r.id}>{r.origin_city} → {r.dest_city}</option>)}</select>
                </label>
                <label className="block"><span className="label">Importateur</span>
                  <select name="importer_id" defaultValue={sp.importateur ?? ''} className="input"><option value="">Tous</option>{importers.map((i) => <option key={i.id} value={i.id}>{i.company}</option>)}</select>
                </label>
                <label className="block"><span className="label">Client</span>
                  <select name="client_id" defaultValue={sp.client ?? ''} className="input"><option value="">Tous</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}</select>
                </label>
                <label className="block"><span className="label">Motif</span><input name="reason" className="input" placeholder="Ramadan, client fidèle…" /></label>
                <label className="block"><span className="label">À partir du</span><input type="date" name="starts_on" className="input" /></label>
                <label className="block"><span className="label">Jusqu’au</span><input type="date" name="ends_on" className="input" /></label>
              </div>
              <button className="btn-primary">Ajouter la règle</button>
            </form>
          </Section>
        </div>

        <Section title="Règles de prix">
          {overrides.length === 0 ? <p className="muted">Aucune règle particulière.</p> : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Réglage</th><th>Valeur</th><th>Pour</th><th>Période</th><th>Motif</th><th></th></tr></thead>
                <tbody>
                  {overrides.map((o) => (
                    <tr key={o.id} className={o.active ? '' : 'opacity-50'}>
                      <td>{PRICE_FIELDS[o.field]}</td>
                      <td className="font-semibold">{n(o.value, 2)}</td>
                      <td className="text-xs">{o.origin_city ? `${o.origin_city} → ${o.dest_city}` : 'Tous trajets'}{o.importer && <div>Importateur : {o.importer}</div>}{o.client && <div>Client : {o.client}</div>}</td>
                      <td className="text-xs">{o.starts_on || o.ends_on ? `${d(o.starts_on)} → ${d(o.ends_on)}` : 'Permanente'}</td>
                      <td className="text-xs">{o.reason}</td>
                      <td>
                        <form action={toggleOverride}><input type="hidden" name="id" value={o.id} /><button className="btn-secondary btn-sm">{o.active ? 'Désactiver' : 'Réactiver'}</button></form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}
