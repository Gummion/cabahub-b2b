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
  const TITLES: Record<string, string> = {
    liste: 'Liste de courses du voyage',
    gains: 'Releve de gains du voyage',
    manifeste: 'Manifeste du voyage',
    declaration: 'Recapitulatif des marchandises a declarer',
    etiquettes: 'Etiquettes des colis',
    remises: 'Planning et feuille de remise',
  };
  const title = TITLES[doc] ?? TITLES.manifeste;
  const origin = new URL(req.url).origin;
  const p = await PdfDoc.create(title, `Voyage V-${String(t.id).padStart(4, '0')} - ${t.origin_city} -> ${t.dest_city}`);
  if (doc === 'etiquettes') {
    if (!orders.length) await p.para('Aucune commande acceptee sur ce voyage.');
    for (const o of orders) {
      const n_items = await one('SELECT COUNT(*)::int AS c FROM order_items WHERE order_id = $1', [o.id]);
      await p.bigLabel(
        [o.number, `${t.origin_city} -> ${t.dest_city}`, `Poids : ${kg(o.final_weight_kg ?? o.est_weight_kg)}`, `Client : ${alias({ id: o.client_id, role: 'client' })}`, `Lignes : ${n_items?.c ?? 0}`],
        `${origin}/suivi/${o.public_token}`,
      );
    }
    return pdfResponse(await p.bytes(), `voyage-${t.id}-etiquettes.pdf`);
  }
  await p.heading('Voyage');
  await p.kv([
    ['Importateur', isAdmin(u) ? t.company : alias({ id: t.importer_id, role: 'importer' })],
    ['Depart / arrivee', `${d(t.depart_date)} / ${d(t.arrive_date)}`],
    ['Vol', t.flight_number ?? '-'],
    ['Capacite', kg(t.capacity_kg)],
    ['Commandes', String(orders.length)],
  ]);
  if (doc === 'declaration') {
    const all = await qp(
      `SELECT i.*, o.number, o.type, o.currency, o.rate_da, o.local_fees_foreign FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.trip_id = $1 AND o.status NOT IN ('cancelled','open') ORDER BY o.id, i.id`,
      [t.id],
    );
    const imp = await one('SELECT full_name, company, id_card_number, extra FROM users WHERE id = $1', [t.importer_id]);
    await p.kv([
      ['Micro-importateur', imp?.full_name || imp?.company || '-'],
      ['N° carte auto-entrepreneur', imp?.extra?.ae_card_number || '................................'],
      ['N° autorisation de micro-importation', imp?.extra?.mi_authorization || '................................'],
    ]);
    await p.heading('Marchandises');
    let totalDa = 0;
    const rows = all.map((i) => {
      const val = i.type === 'buy_advance' ? Number(i.qty) * Number(i.unit_price) : 0;
      const valDa = val * Number(i.rate_da);
      totalDa += valDa;
      return [i.number, i.label, n(i.qty), val ? `${n(val, 2)} ${i.currency}` : 'a completer', val ? da(valDa) : '-'];
    });
    const fees = orders.reduce((s, o) => s + Number(o.local_fees_foreign ?? 0) * Number(o.rate_da), 0);
    totalDa += fees;
    await p.table(['Commande', 'Designation', 'Qte', 'Valeur', 'Contre-valeur'], [1.1, 3.4, 0.7, 1.5, 1.5], rows);
    await p.kv([
      ['Frais sur place (livraison, transport local)', da(fees)],
      ['Valeur totale connue (articles + frais sur place)', da(totalDa)],
      ['Plafond reglementaire par voyage', '1 800 000 DA'],
      ['Marge restante', da(1800000 - totalDa)],
    ], true);
    await p.para(
      'Recapitulatif prepare par CabaHub pour aider le micro-importateur a remplir la declaration prealable des marchandises sur la plateforme numerique officielle ' +
        '(decret executif n° 25-170 du 28 juin 2025). Pour les colis transportes (marchandise deja achetee par le client), la valeur est a completer a partir des factures du client. ' +
        'Ce document ne remplace pas la declaration officielle.',
    );
    if (totalDa > 1800000) await p.para('ATTENTION : la valeur depasse le plafond de 1 800 000 DA par voyage.', 11);
    return pdfResponse(await p.bytes(), `voyage-${t.id}-declaration.pdf`);
  }
  if (doc === 'remises') {
    const rows = [];
    for (const o of orders) {
      const pay = await one(`SELECT status FROM payments WHERE order_id = $1 AND kind = 'final'`, [o.id]);
      const goodsPaid = await one(`SELECT COALESCE(SUM(amount_da),0) AS s FROM payments WHERE order_id = $1 AND kind = 'goods' AND status = 'confirmed'`, [o.id]);
      const toCollect = Number(o.total_client_da) - Number(goodsPaid?.s ?? 0);
      rows.push([o.number, alias({ id: o.client_id, role: 'client' }), o.guest_wilaya ?? '-', kg(o.final_weight_kg ?? o.est_weight_kg), da(toCollect), pay?.status === 'confirmed' ? 'paye' : 'a encaisser', '']);
    }
    await p.heading('Remises');
    await p.table(['Commande', 'Client', 'Wilaya', 'Poids', 'A encaisser', 'Paiement', 'Code / signature'], [1.1, 1.2, 1.2, 0.8, 1.3, 1, 1.6], rows);
    await p.para('A la remise, demandez au client son code a 4 chiffres et saisissez-le dans l\'application. Remise : ' + (t.handover_place ?? 'lieu a convenir') + '.');
    return pdfResponse(await p.bytes(), `voyage-${t.id}-remises.pdf`);
  }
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
