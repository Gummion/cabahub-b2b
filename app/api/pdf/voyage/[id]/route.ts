import { NextResponse } from 'next/server';
import { alias, getUser, isAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, da, kg, n, ORDER_STATUS, ORDER_TYPES } from '@/lib/format';
import { PdfDoc, pdfResponse } from '@/lib/pdf';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = new URL(req.url).searchParams.get('doc') ?? 'manifeste';
  const u = await getUser();
  if (!u) return new NextResponse('Non autorisé', { status: 401 });
  const t = await one(
    `SELECT t.*, r.origin_city, r.dest_city, us.company FROM trips t JOIN routes r ON r.id = t.route_id JOIN users us ON us.id = t.importer_id WHERE t.id = $1`,
    [(Number(id) || 0)],
  );
  if (!t || !(isAdmin(u) || t.importer_id === u.id)) return new NextResponse('Non autorisé', { status: 403 });
  const orders = await qp(`SELECT * FROM orders WHERE trip_id = $1 AND status NOT IN ('cancelled','open') ORDER BY id`, [t.id]);
  const items = await qp(
    `SELECT i.*, o.number FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.trip_id = $1 AND o.status NOT IN ('cancelled','open') AND o.type <> 'transport' ORDER BY o.id, i.id`,
    [t.id],
  );
  const title = doc === 'liste' ? 'Liste de courses du voyage' : doc === 'gains' ? 'Releve de gains du voyage' : 'Manifeste du voyage';
  const p = await PdfDoc.create(title, `Voyage V-${String(t.id).padStart(4, '0')} - ${t.origin_city} -> ${t.dest_city}`);
  await p.heading('Voyage');
  await p.kv([
    ['Importateur', isAdmin(u) ? t.company : alias({ id: t.importer_id, role: 'importer' })],
    ['Depart / arrivee', `${d(t.depart_date)} / ${d(t.arrive_date)}`],
    ['Vol', t.flight_number ?? '-'],
    ['Capacite', kg(t.capacity_kg)],
    ['Commandes', String(orders.length)],
  ]);
  if (doc === 'liste') {
    await p.heading('Articles a acheter ou recuperer');
    await p.table(
      ['Fait', 'Commande', 'Article', 'Qte', 'Prix max', 'Details'],
      [0.6, 1.2, 3.2, 0.7, 1.2, 2.6],
      items.map((i) => [i.purchased ? 'X' : '[ ]', i.number, i.label + (i.url ? ' (lien dans l\'app)' : ''), n(i.qty), Number(i.unit_price) ? n(i.unit_price, 2) : '-', `${i.details ?? ''}${i.replacement_ok ? ' / remplacement OK' : ''}`]),
    );
  } else if (doc === 'gains') {
    await p.heading('Gains par commande');
    await p.table(
      ['Commande', 'Statut', 'Poids', 'Total client', 'Vos gains', 'Part CabaHub'],
      [1.3, 1.8, 0.9, 1.4, 1.3, 1.3],
      orders.map((o) => [o.number, ORDER_STATUS[o.status]?.label ?? o.status, kg(o.final_weight_kg ?? o.est_weight_kg), da(o.total_client_da), da(o.importer_earn_da), da(o.cabahub_da)]),
    );
    const sum = (k: string) => orders.reduce((s, o) => s + Number(o[k]), 0);
    await p.kv([
      ['Total encaisse aupres des clients', da(sum('total_client_da'))],
      ['Part CabaHub a reverser', da(sum('cabahub_da'))],
      ['Vos gains nets', da(sum('importer_earn_da'))],
    ], true);
  } else {
    await p.heading('Colis');
    await p.table(
      ['Commande', 'Type', 'Client', 'Poids', 'Statut'],
      [1.2, 2, 1.4, 0.9, 1.8],
      orders.map((o) => [o.number, ORDER_TYPES[o.type], alias({ id: o.client_id, role: 'client' }), kg(o.final_weight_kg ?? o.est_weight_kg), ORDER_STATUS[o.status]?.label ?? o.status]),
    );
    await p.kv([['Poids total', kg(orders.reduce((s, o) => s + Number(o.final_weight_kg ?? o.est_weight_kg), 0))]], true);
  }
  return pdfResponse(await p.bytes(), `voyage-${t.id}-${doc}.pdf`);
}
