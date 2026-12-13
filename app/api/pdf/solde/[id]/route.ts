import { NextResponse } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, da, REQ_STATUS } from '@/lib/format';
import { PdfDoc, pdfResponse } from '@/lib/pdf';
import { getSettings, importerBalance } from '@/lib/pricing';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await getUser();
  if (!u) return new NextResponse('Non autorisé', { status: 401 });
  const importerId = (Number(id) || 0);
  if (!(isAdmin(u) || u.id === importerId)) return new NextResponse('Non autorisé', { status: 403 });
  const imp = await one(`SELECT * FROM users WHERE id = $1 AND role = 'importer'`, [importerId]);
  if (!imp) return new NextResponse('Introuvable', { status: 404 });
  const s = await getSettings();
  const bal = await importerBalance(importerId, s.settlement_days);
  const orders = await qp(`SELECT number, delivered_at, cabahub_da FROM orders WHERE importer_id = $1 AND status IN ('delivered','completed') ORDER BY delivered_at`, [importerId]);
  const sets = await qp(`SELECT * FROM settlements WHERE importer_id = $1 ORDER BY created_at`, [importerId]);
  const p = await PdfDoc.create('Releve du solde CabaHub', `${imp.company} - CB-${String(imp.id).padStart(3, '0')}`);
  await p.heading('Situation');
  await p.kv([
    ['Commissions CabaHub dues (commandes remises)', da(bal.owed)],
    ['Reglements valides', da(bal.paid)],
    ['Reglements en attente de validation', da(bal.pending)],
    ['Solde restant du', da(bal.balance)],
  ], true);
  await p.para(`Le solde de chaque voyage est a regler sous ${s.settlement_days} jours apres la remise, par virement ou CCP, avec preuve envoyee sur la plateforme.`);
  await p.heading('Commandes remises');
  await p.table(['Commande', 'Remise le', 'Part CabaHub'], [1.5, 1.5, 1.5], orders.map((o) => [o.number, d(o.delivered_at), da(o.cabahub_da)]));
  await p.heading('Reglements');
  await p.table(['Date', 'Montant', 'Moyen', 'Statut'], [1.5, 1.5, 1.5, 1.5], sets.map((x) => [d(x.created_at), da(x.amount_da), x.method ?? '-', REQ_STATUS[x.status]?.label ?? x.status]));
  return pdfResponse(await p.bytes(), `solde-${imp.id}.pdf`);
}
