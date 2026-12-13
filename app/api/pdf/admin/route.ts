import { NextResponse } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, da, kg, n, ORDER_TYPES } from '@/lib/format';
import { PdfDoc, pdfResponse } from '@/lib/pdf';
import { period } from '@/lib/period';
import { getSettings, importerBalance } from '@/lib/pricing';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const doc = url.searchParams.get('doc') ?? 'rapport';
  const u = await getUser();
  if (!u || !isAdmin(u)) return new NextResponse('Non autorisé', { status: 403 });
  const { from, to, label } = period(url);

  if (doc === 'soldes') {
    const s = await getSettings();
    const imps = await qp(`SELECT id, company, full_name, phone FROM users WHERE role = 'importer' ORDER BY company`);
    const rows: string[][] = [];
    let tot = 0, late = 0;
    for (const i of imps) {
      const b = await importerBalance(i.id, s.settlement_days);
      if (!b.owed && !b.paid && !b.pending) continue;
      tot += b.balance;
      late += b.overdue;
      rows.push([`CB-${String(i.id).padStart(3, '0')}`, i.full_name || i.company, i.phone ?? '-', da(b.owed), da(b.paid), da(b.pending), da(b.balance), da(b.overdue)]);
    }
    const p = await PdfDoc.create('Etat des soldes importateurs', `au ${d(new Date())}`);
    await p.heading('Soldes');
    await p.table(['Ref.', 'Importateur', 'Telephone', 'Du', 'Regle', 'En attente', 'Reste', 'En retard'], [0.8, 2, 1.3, 1.1, 1.1, 1.1, 1.1, 1.1], rows.length ? rows : [['-', 'Aucun solde', '', '', '', '', '', '']]);
    await p.kv([['Total restant du', da(tot)], ['dont en retard', da(late)]], true);
    await p.para(`Delai de reglement : ${s.settlement_days} jours apres la remise.`);
    return pdfResponse(await p.bytes(), `etat-soldes-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  // Rapport d'activité de la période
  const k = await one(
    `SELECT COUNT(*)::int AS orders,
       COUNT(*) FILTER (WHERE status IN ('delivered','completed'))::int AS delivered,
       COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
       COUNT(*) FILTER (WHERE source = 'landing')::int AS landing,
       COALESCE(SUM(total_client_da) FILTER (WHERE status IN ('delivered','completed')),0) AS volume,
       COALESCE(SUM(cabahub_da) FILTER (WHERE status IN ('delivered','completed')),0) AS commissions,
       COALESCE(SUM(importer_earn_da) FILTER (WHERE status IN ('delivered','completed')),0) AS earn,
       COALESCE(SUM(COALESCE(final_weight_kg, est_weight_kg)) FILTER (WHERE status IN ('delivered','completed')),0) AS kg
     FROM orders WHERE created_at::date BETWEEN $1 AND $2`,
    [from, to],
  );
  const users = await one(
    `SELECT COUNT(*) FILTER (WHERE role = 'client')::int AS clients, COUNT(*) FILTER (WHERE role = 'importer')::int AS importers
     FROM users WHERE created_at::date BETWEEN $1 AND $2`,
    [from, to],
  );
  const trips = await one(`SELECT COUNT(*)::int AS c FROM trips WHERE created_at::date BETWEEN $1 AND $2`, [from, to]);
  const settled = await one(`SELECT COALESCE(SUM(amount_da),0) AS s FROM settlements WHERE status = 'validated' AND created_at::date BETWEEN $1 AND $2`, [from, to]);
  const byRoute = await qp(
    `SELECT r.origin_city, r.dest_city, COUNT(*)::int AS c, COALESCE(SUM(o.total_client_da),0) AS v, COALESCE(SUM(o.cabahub_da),0) AS m,
       COALESCE(SUM(COALESCE(o.final_weight_kg, o.est_weight_kg)),0) AS kg
     FROM orders o JOIN routes r ON r.id = o.route_id WHERE o.created_at::date BETWEEN $1 AND $2 AND o.status <> 'cancelled'
     GROUP BY 1,2 ORDER BY v DESC`,
    [from, to],
  );
  const byType = await qp(
    `SELECT type, COUNT(*)::int AS c, COALESCE(SUM(total_client_da),0) AS v FROM orders WHERE created_at::date BETWEEN $1 AND $2 AND status <> 'cancelled' GROUP BY 1`,
    [from, to],
  );
  const topImp = await qp(
    `SELECT us.id, COALESCE(us.full_name, us.company) AS name, COUNT(*)::int AS c, COALESCE(SUM(o.cabahub_da),0) AS m
     FROM orders o JOIN users us ON us.id = o.importer_id WHERE o.created_at::date BETWEEN $1 AND $2 AND o.status IN ('delivered','completed')
     GROUP BY 1,2 ORDER BY m DESC LIMIT 10`,
    [from, to],
  );
  const p = await PdfDoc.create('Rapport d\'activite', label);
  await p.heading('Chiffres cles');
  await p.kv([
    ['Commandes creees', `${k?.orders ?? 0} (dont ${k?.landing ?? 0} sans compte)`],
    ['Commandes remises / annulees', `${k?.delivered ?? 0} / ${k?.cancelled ?? 0}`],
    ['Poids remis', kg(k?.kg ?? 0)],
    ['Volume encaisse par les importateurs (remises)', da(k?.volume ?? 0)],
    ['Gains nets des importateurs', da(k?.earn ?? 0)],
    ['Reglements valides sur la periode', da(settled?.s ?? 0)],
    ['Nouveaux clients / importateurs', `${users?.clients ?? 0} / ${users?.importers ?? 0}`],
    ['Voyages publies', String(trips?.c ?? 0)],
    ['Commissions CabaHub (remises)', da(k?.commissions ?? 0)],
  ], true);
  await p.heading('Par trajet');
  await p.table(['Trajet', 'Commandes', 'Poids', 'Volume', 'Commissions'], [2.6, 1, 1, 1.4, 1.4], byRoute.map((r) => [`${r.origin_city} -> ${r.dest_city}`, n(r.c), kg(r.kg), da(r.v), da(r.m)]));
  await p.heading('Par type de commande');
  await p.table(['Type', 'Commandes', 'Volume'], [3, 1, 1.5], byType.map((r) => [ORDER_TYPES[r.type], n(r.c), da(r.v)]));
  await p.heading('Meilleurs importateurs (commissions)');
  await p.table(['Ref.', 'Importateur', 'Commandes remises', 'Commissions'], [0.8, 2.6, 1.3, 1.4], topImp.map((r) => [`CB-${String(r.id).padStart(3, '0')}`, r.name, n(r.c), da(r.m)]));
  return pdfResponse(await p.bytes(), `rapport-${from}-${to}.pdf`);
}
