import { Row } from '@/lib/db';
import { n } from '@/lib/format';

export function TripForm({ action, routes, importers, formPath }: { action: (fd: FormData) => void; routes: Row[]; importers?: Row[]; formPath: string }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={action} className="card space-y-5 p-6">
      <input type="hidden" name="form_path" value={formPath} />
      {importers && (
        <label className="block">
          <span className="label">Importateur</span>
          <select name="importer_id" required className="input">
            <option value="">Choisir…</option>
            {importers.map((i) => <option key={i.id} value={i.id}>{i.company} (CB-{String(i.id).padStart(3, '0')})</option>)}
          </select>
        </label>
      )}
      <label className="block">
        <span className="label">Trajet</span>
        <select name="route_id" required className="input">
          {routes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.origin_city} → {r.dest_city} · tarif importateur {n(r.importer_rate_da)} DA/kg
            </option>
          ))}
        </select>
        <span className="hint block">Le tarif est fixé par CabaHub. Vous pouvez demander un changement justifié dans « Mes tarifs ».</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block"><span className="label">Date de départ</span><input type="date" name="depart_date" min={today} required className="input" /></label>
        <label className="block"><span className="label">Date d’arrivée</span><input type="date" name="arrive_date" min={today} required className="input" /></label>
        <label className="block"><span className="label">Date limite de commande</span><input type="date" name="order_deadline" min={today} required className="input" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">Capacité totale (kg)</span><input name="capacity_kg" inputMode="decimal" required className="input" placeholder="40" /></label>
        <label className="block"><span className="label">Budget d’achat avancé max (devise du trajet)</span><input name="buy_budget" inputMode="decimal" className="input" placeholder="1500" /><span className="hint block">Plafonné par CabaHub pour les nouveaux importateurs.</span></label>
      </div>
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="accepts_transport" defaultChecked /> Transport seul</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="accepts_buy" defaultChecked /> Achat + transport</label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">Catégories acceptées</span><input name="categories" className="input" placeholder="Vêtements, cosmétiques, pièces auto…" /></label>
        <label className="block"><span className="label">Point de remise</span><input name="handover_place" className="input" placeholder="Alger centre, ou livraison" /></label>
        <label className="block sm:col-span-2"><span className="label">Adresse de réception sur place (hôtel, entrepôt)</span><textarea name="china_address" rows={2} className="input" placeholder="Nom de l’hôtel ou de l’entrepôt, adresse complète, téléphone de réception" /><span className="hint">Donnée aux fournisseurs des clients qui achètent eux-mêmes, après confirmation par CabaHub.</span></label>
      </div>
      <button className="btn-primary">Publier le voyage</button>
    </form>
  );
}
