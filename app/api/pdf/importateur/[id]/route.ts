import { NextResponse } from 'next/server';
import { alias, getUser, isAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, da, kg, ORDER_TYPES } from '@/lib/format';
import { PdfDoc, pdfResponse } from '@/lib/pdf';
import { period } from '@/lib/period';
import { getSettings, importerBalance } from '@/lib/pricing';

const TITLES: Record<string, string> = {
  registre: 'Registre des recettes',
  commission: 'Note de commission CabaHub',
  attestation: 'Attestation d\'activite',
  fiche: 'Fiche importateur',
};

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const doc = url.searchParams.get('doc') ?? 'registre';
  const u = await getUser();
  if (!u) return new NextResponse('Non autorisé', { status: 401 });
  const impId = Number(id) || 0;
  const admin = isAdmin(u);
  if (!(admin || u.id === impId)) return new NextResponse('Non autorisé', { status: 403 });
  if (!TITLES[doc] || (doc === 'fiche' && !admin)) return new NextResponse('Document inconnu', { status: 400 });
  const imp = await one(`SELECT * FROM users WHERE id = $1 AND role = 'importer'`, [impId]);
  if (!imp) return new NextResponse('Introuvable', { status: 404 });
  const ref = `CB-${String(imp.id).padStart(3, '0')}`;
  const { from, to, label } = period(url);
  const name = imp.full_name || imp.company;

  if (doc === 'registre' || doc === 'commission') {
    const orders = await qp(
      `SELECT o.*, r.origin_city, r.dest_city FROM orders o JOIN routes r ON r.id = o.route_id
       WHERE o.importer_id = $1 AND o.status IN ('delivered','completed') AND o.delivered_at::date BETWEEN $2 AND $3 ORDER BY o.delivered_at`,
      [impId, from, to],
    );
    const sum = (k: string) => orders.reduce((s, o) => s + Number(o[k] ?? 0), 0);
    const goods = (o: Record<string, unknown>) => Number(o.goods_actual_foreign ?? o.goods_est_foreign ?? 0) * Number(o.rate_da ?? 0);
    const no = doc === 'commission' ? `NC-${to.slice(0, 7).replace('-', '')}-${String(imp.id).padStart(3, '0')}` : `${ref} - ${label}`;
    const p = await PdfDoc.create(TITLES[doc], no);
    await p.heading(doc === 'commission' ? 'Emetteur et destinataire' : 'Micro-importateur');
    await p.kv(
      doc === 'commission'
        ? [
            ['Emetteur', 'CabaHub B2B - plateforme de mise en relation'],
            ['Destinataire', `${name} (${ref})`],
            ['Periode', label],
            ['Date', d(new Date())],
          ]
        : [
            ['Nom', name],
            ['N° carte auto-entrepreneur', imp.extra?.ae_card_number || '-'],
            ['Periode', label],
          ],
    );
    if (doc === 'registre') {
      await p.heading('Recettes encaissees (commandes remises)');
      await p.table(
        ['Date', 'Commande', 'Nature', 'Encaisse client', 'dont marchandise', 'Part CabaHub', 'Recette nette'],
        [1, 1.1, 1.6, 1.3, 1.3, 1.2, 1.2],
        orders.map((o) => [d(o.delivered_at), o.number, ORDER_TYPES[o.type], da(o.total_client_da), o.type === 'buy_advance' ? da(goods(o)) : '-', da(o.cabahub_da), da(o.importer_earn_da)]),
      );
      const totalGoods = orders.filter((o) => o.type === 'buy_advance').reduce((s, o) => s + goods(o), 0);
      await p.kv([
        ['Total encaisse aupres des clients', da(sum('total_client_da'))],
        ['dont remboursement de marchandises achetees', da(totalGoods)],
        ['Commissions reversees a CabaHub', da(sum('cabahub_da'))],
        ['Recettes nettes de la periode', da(sum('importer_earn_da'))],
      ], true);
      await p.para(
        'Extrait prepare a partir des remises validees sur CabaHub pour aider a tenir la comptabilite simplifiee de l\'auto-entrepreneur. ' +
          'A reporter sur le registre cote et paraphe ; il ne le remplace pas.',
      );
      return pdfResponse(await p.bytes(), `registre-${imp.id}-${from}-${to}.pdf`);
    }
    await p.heading('Detail des commissions');
    await p.table(
      ['Remise', 'Commande', 'Trajet', 'Poids', 'Total client', 'Commission'],
      [1, 1.1, 2, 0.8, 1.3, 1.2],
      orders.map((o) => [d(o.delivered_at), o.number, `${o.origin_city} -> ${o.dest_city}`, kg(o.final_weight_kg ?? o.est_weight_kg), da(o.total_client_da), da(o.cabahub_da)]),
    );
    const s = await getSettings();
    const bal = await importerBalance(impId, s.settlement_days);
    await p.kv([
      ['Nombre de commandes', String(orders.length)],
      ['Montant des commissions de la periode', da(sum('cabahub_da'))],
      ['Solde total restant du a ce jour (toutes periodes)', da(bal.balance)],
    ], true);
    await p.para(`A regler sous ${s.settlement_days} jours apres chaque remise, par virement ou CCP, avec la preuve deposee dans « Mon solde CabaHub ».`);
    return pdfResponse(await p.bytes(), `note-commission-${imp.id}-${to.slice(0, 7)}.pdf`);
  }

  const stats = await one(
    `SELECT (SELECT COUNT(*) FROM trips WHERE importer_id = $1 AND status IN ('published','full','in_transit','delivered'))::int AS trips,
       (SELECT COUNT(*) FROM orders WHERE importer_id = $1 AND status IN ('delivered','completed'))::int AS delivered,
       (SELECT COALESCE(SUM(COALESCE(final_weight_kg, est_weight_kg)),0) FROM orders WHERE importer_id = $1 AND status IN ('delivered','completed')) AS kg,
       (SELECT ROUND(AVG(rating)::numeric,1) FROM orders WHERE importer_id = $1 AND rating IS NOT NULL) AS rating,
       (SELECT MIN(created_at) FROM trips WHERE importer_id = $1) AS first_trip`,
    [impId],
  );

  if (doc === 'attestation') {
    const p = await PdfDoc.create(TITLES[doc], `${ref} - ${d(new Date())}`);
    await p.heading('Attestation');
    await p.para(
      `CabaHub B2B atteste que ${name}, inscrit sur la plateforme sous la reference ${ref} depuis le ${d(imp.created_at)}, ` +
        `exerce une activite de transport de marchandises et d'achat pour le compte de clients professionnels par l'intermediaire de CabaHub.`,
      10.5,
      undefined,
    );
    await p.kv([
      ['Identite verifiee par CabaHub', imp.verified ? 'oui' : 'non'],
      ['N° carte auto-entrepreneur declare', imp.extra?.ae_card_number || '-'],
      ['Voyages publies', String(stats?.trips ?? 0)],
      ['Commandes remises', String(stats?.delivered ?? 0)],
      ['Poids transporte et remis', kg(stats?.kg ?? 0)],
      ['Note moyenne des clients', stats?.rating ? `${stats.rating} / 5` : '-'],
    ]);
    await p.para('Attestation delivree a la demande de l\'interesse pour servir et valoir ce que de droit. CabaHub ne transporte ni ne vend de marchandises et ne percoit aucun paiement des clients.');
    await p.signatures('Fait le ' + d(new Date()), 'Pour CabaHub B2B');
    return pdfResponse(await p.bytes(), `attestation-${imp.id}.pdf`);
  }

  // Fiche importateur (admin)
  const p = await PdfDoc.create(TITLES.fiche, ref);
  await p.heading('Identite');
  await p.kv([
    ['Nom', name],
    ['Societe / nom commercial', imp.company],
    ['Telephone', imp.phone ?? '-'],
    ['E-mail', imp.email ?? '-'],
    ['Wilaya / adresse', [imp.wilaya, imp.address].filter(Boolean).join(' - ') || '-'],
    ['N° carte d\'identite', imp.id_card_number ?? '-'],
    ['N° carte auto-entrepreneur', imp.extra?.ae_card_number || '-'],
    ['N° autorisation micro-importation', imp.extra?.mi_authorization || '-'],
    ['Coordonnees de paiement', imp.payment_info ?? '-'],
    ['Statut', `${imp.status}${imp.verified ? ', verifie' : ', non verifie'}`],
    ['Inscrit le', d(imp.created_at)],
  ]);
  await p.heading('Documents deposes');
  await p.kv([
    ['Carte d\'identite recto / verso', `${imp.id_card_front ? 'oui' : 'non'} / ${imp.id_card_back ? 'oui' : 'non'}`],
    ['Passeport / selfie', `${imp.passport_file ? 'oui' : 'non'} / ${imp.selfie_file ? 'oui' : 'non'}`],
  ]);
  await p.heading('Activite');
  const s = await getSettings();
  const bal = await importerBalance(impId, s.settlement_days);
  await p.kv([
    ['Voyages', String(stats?.trips ?? 0)],
    ['Commandes remises', String(stats?.delivered ?? 0)],
    ['Note moyenne', stats?.rating ? `${stats.rating} / 5` : '-'],
    ['Tentatives de partage de coordonnees', String(imp.contact_violations ?? 0)],
    ['Solde CabaHub restant du', da(bal.balance)],
    ['dont en retard', da(bal.overdue)],
  ]);
  await p.para(`Document interne CabaHub - ${alias({ id: imp.id, role: 'importer' })}. Confidentiel.`, 8.5);
  return pdfResponse(await p.bytes(), `fiche-${imp.id}.pdf`);
}
