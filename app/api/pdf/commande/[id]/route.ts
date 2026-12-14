import { NextResponse } from 'next/server';
import { alias, getUser, isAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, da, dt, kg, n, ORDER_STATUS, ORDER_TYPES, PAY_STATUS } from '@/lib/format';
import { canView, loadOrder } from '@/lib/orders';
import { PdfDoc, pdfResponse } from '@/lib/pdf';
import { orderTotals } from '@/lib/pricing';

const TITLES: Record<string, string> = {
  devis: 'Devis detaille',
  bon: 'Bon de commande',
  paiements: 'Recapitulatif des paiements',
  declaration: 'Declaration de contenu',
  remise: 'Bon de remise',
  mandat: 'Bon de commande et mandat d\'achat',
};

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = new URL(req.url).searchParams.get('doc') ?? 'devis';
  const u = await getUser();
  if (!u) return new NextResponse('Non autorisé', { status: 401 });
  const o = await loadOrder((Number(id) || 0));
  if (!o || !(await canView(u, o))) return new NextResponse('Non autorisé', { status: 403 });
  if (!TITLES[doc]) return new NextResponse('Document inconnu', { status: 400 });
  const admin = isAdmin(u);
  const isImporter = o.importer_id === u.id;
  const origin = new URL(req.url).origin;
  const t = orderTotals(o);
  const items = await qp('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [o.id]);
  const p = await PdfDoc.create(TITLES[doc], `${o.number} - ${ORDER_TYPES[o.type]}`, `${origin}/suivi/${o.public_token}`);
  const clientName = admin || o.contact_shared || u.id === o.client_id ? o.client_company : alias({ id: o.client_id, role: 'client' });
  const impName = o.importer_id ? (admin || o.contact_shared || isImporter ? o.importer_company : alias({ id: o.importer_id, role: 'importer' })) : 'A attribuer';

  if (doc === 'mandat') {
    if (o.type === 'transport' || !o.importer_id) return new NextResponse('Document disponible pour les achats acceptés', { status: 400 });
    const imp = await one('SELECT full_name, company, id_card_number, wilaya, extra FROM users WHERE id = $1', [o.importer_id]);
    const cli = await one('SELECT full_name, company, wilaya, rc, nif FROM users WHERE id = $1', [o.client_id]);
    const used = o.trip_id
      ? await one(
          `SELECT COALESCE(SUM((COALESCE(goods_actual_foreign, goods_est_foreign)) * rate_da),0) AS s FROM orders
           WHERE trip_id = $1 AND type IN ('buy_advance','buy_paid') AND status <> 'cancelled'`,
          [o.trip_id],
        )
      : null;
    const goodsF = Number(o.goods_actual_foreign ?? o.goods_est_foreign ?? 0);
    const fees = Number(o.local_fees_foreign ?? 0);
    await p.heading('Parties');
    await p.kv([
      ['Donneur d\'ordre (client)', `${cli?.company ?? ''}${cli?.full_name && cli.full_name !== cli.company ? ' - ' + cli.full_name : ''}`],
      ['Wilaya du client', cli?.wilaya ?? o.guest_wilaya ?? '-'],
      ['RC / NIF du client', [cli?.rc, cli?.nif].filter(Boolean).join(' / ') || '-'],
      ['Micro-importateur', imp?.full_name || imp?.company || '-'],
      ['N° carte d\'identite', imp?.id_card_number ?? '................................'],
      ['N° carte auto-entrepreneur (code 080101)', imp?.extra?.ae_card_number || '................................'],
      ['N° autorisation generale de micro-importation', imp?.extra?.mi_authorization || '................................'],
    ]);
    await p.heading('Fournisseur');
    await p.kv([
      ['Fournisseur / n° de commande', o.supplier_info ?? '-'],
      ['Adresse', o.supplier_address ?? '-'],
      ['Pays / ville d\'achat', `${o.origin_city}${o.origin_country ? ', ' + o.origin_country : ''}`],
    ]);
    await p.heading('Marchandises a acheter et a importer');
    await p.table(
      ['Designation', 'Qte', 'Prix unit.', 'Montant', 'Details'],
      [3.4, 0.7, 1.2, 1.3, 2.4],
      items.map((i) => [
        i.label,
        n(i.qty),
        o.type === 'buy_advance' ? `${n(i.unit_price, 2)} ${o.currency}` : '-',
        o.type === 'buy_advance' ? `${n(Number(i.qty) * Number(i.unit_price), 2)} ${o.currency}` : '-',
        i.details ?? '',
      ]),
    );
    const rows: [string, string][] = [];
    if (o.type === 'buy_advance') {
      if (fees > 0) rows.push(['Frais sur place (livraison, transport local)', `${n(fees, 2)} ${o.currency}`]);
      rows.push([`Valeur totale (1 ${o.currency} = ${n(o.rate_da, 2)} DA)`, `${n(goodsF, 2)} ${o.currency} = ${da(t.goodsDa)}`]);
    } else rows.push(['Marchandise deja payee par le client', 'a recuperer chez le fournisseur']);
    if (used) rows.push(['Valeur cumulee des achats sur ce voyage', `${da(Number(used.s))} / plafond 1 800 000 DA`]);
    await p.kv(rows, o.type === 'buy_advance' && !used);
    await p.heading('Mandat');
    await p.para(
      'Le donneur d\'ordre mandate le micro-importateur pour acheter, ou recuperer, les marchandises ci-dessus aupres du fournisseur et les importer en Algerie ' +
        'dans le cadre du decret executif n° 25-170 du 28 juin 2025 fixant les conditions et modalites d\'exercice de l\'activite de micro-importation. ' +
        (o.type === 'buy_advance'
          ? 'Le donneur d\'ordre verse au micro-importateur, avant l\'achat, la totalite de la valeur des marchandises et des frais sur place, plus la commission d\'achat. '
          : '') +
        'Le micro-importateur declare les marchandises sur la plateforme numerique prevue a cet effet avant l\'operation, regle les achats au moyen de sa carte de paiement ' +
        'internationale adossee a son compte devises ouvert a la Banque exterieure d\'Algerie, et respecte le plafond de 1 800 000 DA par voyage. ' +
        'Les deux parties certifient que les marchandises ne figurent pas parmi les produits interdits ou soumis a autorisation particuliere.',
    );
    await p.para('Document genere par CabaHub. A imprimer, signer et revetir du cachet du micro-importateur, puis a deposer sur la plateforme.', 8.5);
    await p.signatures('Le donneur d\'ordre', 'Le micro-importateur (signature et cachet)');
    return pdfResponse(await p.bytes(), `${o.number}-mandat-achat.pdf`);
  }

  await p.heading('Commande');
  await p.kv([
    ['Trajet', `${o.origin_city} -> ${o.dest_city}`],
    ['Voyage', o.depart_date ? `depart ${d(o.depart_date)}, arrivee ${d(o.arrive_date)}` : 'commande ouverte'],
    ['Client', clientName],
    ['Importateur', impName],
    ['Statut', ORDER_STATUS[o.status]?.label ?? o.status],
    ['Date', d(o.created_at)],
  ]);

  if (doc === 'declaration') {
    await p.heading('Contenu du colis');
    await p.table(
      ['Article', 'Quantite', 'Valeur unitaire', 'Remarques'],
      [4, 1, 1.5, 3],
      items.map((i) => [i.label, n(i.qty), o.type === 'buy_advance' ? `${n(i.unit_price, 2)} ${o.currency}` : '-', i.details ?? '']),
    );
    await p.kv([
      ['Poids pese', kg(o.final_weight_kg ?? o.est_weight_kg)],
      ['Valeur declaree des achats', o.type === 'buy_advance' ? `${n(o.goods_actual_foreign ?? o.goods_est_foreign, 2)} ${o.currency}` : 'marchandise du client'],
    ]);
    await p.para('Le client declare que le colis ne contient aucun produit interdit. Document a presenter sur demande.');
    await p.heading('Etiquette a coller sur le colis');
    await p.bigLabel(
      [o.number, `${o.origin_city} -> ${o.dest_city}`, `Poids : ${kg(o.final_weight_kg ?? o.est_weight_kg)}`, `Client : ${alias({ id: o.client_id, role: 'client' })}`, `Lignes : ${items.length}`],
      `${origin}/suivi/${o.public_token}`,
    );
    return pdfResponse(await p.bytes(), `${o.number}-declaration.pdf`);
  }

  if (items.length) {
    await p.heading(o.type === 'transport' ? 'Contenu' : 'Articles');
    await p.table(
      ['Article', 'Qte', o.type === 'buy_advance' ? 'Prix unit.' : 'Lien', 'Details'],
      [4, 0.8, 1.6, 3],
      items.map((i) => [i.label, n(i.qty), o.type === 'buy_advance' ? `${n(i.unit_price, 2)} ${o.currency}` : i.url ? 'oui' : '-', `${i.details ?? ''}${i.replacement_ok ? ' (remplacement accepte)' : ''}`]),
    );
  }

  if (doc === 'devis' || doc === 'bon') {
    await p.heading('Prix');
    const rows: [string, string][] = [[`Transport (${kg(t.billableKg)})`, da(t.transportClient)]];
    if (o.type === 'buy_advance') {
      rows.push([`Achats (${n(o.goods_actual_foreign ?? o.goods_est_foreign, 2)} ${o.currency} x ${n(o.rate_da, 2)} DA)`, da(t.goodsDa)]);
      rows.push(['Commission d\'achat', da(t.purchaseClient)]);
    }
    rows.push(['Frais de service', da(t.serviceFee)]);
    if (t.adjustment) rows.push([`Ajustement (${o.adjustment_reason ?? ''})`, da(t.adjustment)]);
    rows.push(['Total a payer a l\'importateur', da(t.total)]);
    await p.kv(rows, true);
    if (admin || isImporter) {
      await p.kv([
        ['Gains nets de l\'importateur', da(t.importerEarn)],
        ['Part CabaHub a reverser par l\'importateur', da(t.cabahub)],
      ]);
    }
    await p.para(
      `Prix fige le ${d(o.created_at)} : tarif ${n(o.importer_rate_da)} DA/kg, marge CabaHub ${n(o.margin_pct, 1)} %, 1 ${o.currency} = ${n(o.rate_da, 2)} DA. ` +
        'Aucun argent ne transite par CabaHub : le client paie l\'importateur, chaque paiement est prouve et confirme sur la plateforme.',
    );
    if (doc === 'bon') await p.signatures('Le client', 'L\'importateur');
  }

  if (doc === 'paiements') {
    const pays = await qp('SELECT * FROM payments WHERE order_id = $1 ORDER BY kind DESC', [o.id]);
    await p.heading('Paiements');
    await p.table(
      ['Paiement', 'Montant', 'Moyen', 'Statut', 'Mis a jour'],
      [2, 1.4, 1.4, 1.4, 1.6],
      pays.map((x) => [x.kind === 'goods' ? (o.advance_pct != null ? `Acompte ${Number(o.advance_pct)} % (avant achat)` : 'Marchandise (avant achat)') : 'Solde a la remise', da(x.amount_da), x.method ?? '-', PAY_STATUS[x.status]?.label ?? x.status, dt(x.updated_at)]),
    );
    await p.kv([['Total de la commande', da(t.total)]], true);
  }

  if (doc === 'remise') {
    await p.heading('Remise');
    await p.kv([
      ['Date de remise', dt(o.delivered_at)],
      ['Poids remis', kg(o.final_weight_kg ?? o.est_weight_kg)],
      ['Code de remise', 'valide sur la plateforme'],
      ['Lieu', o.handover_info ?? '-'],
    ]);
    await p.para('Le client a remis son code a l\'importateur, ce qui confirme la reception de la marchandise. Toute reclamation est possible pendant 48 h apres la remise.');
    await p.signatures('Le client', 'L\'importateur');
  }

  return pdfResponse(await p.bytes(), `${o.number}-${doc}.pdf`);
}
