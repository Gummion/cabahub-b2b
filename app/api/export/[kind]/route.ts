import { NextResponse } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { period } from '@/lib/period';

const QUERIES: Record<string, { file: string; sql: string; dated: boolean }> = {
  commandes: {
    file: 'commandes',
    dated: true,
    sql: `SELECT o.number AS "Numéro", o.created_at::date AS "Créée le", o.status AS "Statut", o.type AS "Type", o.source AS "Origine",
      r.origin_city || ' -> ' || r.dest_city AS "Trajet", c.company AS "Client", c.phone AS "Tél. client", o.guest_wilaya AS "Wilaya",
      i.company AS "Importateur", COALESCE(o.final_weight_kg, o.est_weight_kg) AS "Poids kg",
      COALESCE(o.goods_actual_foreign, o.goods_est_foreign) AS "Marchandise devise", o.currency AS "Devise", o.rate_da AS "Taux",
      o.total_client_da AS "Total client DA", o.importer_earn_da AS "Gains importateur DA", o.cabahub_da AS "Commission CabaHub DA",
      o.delivered_at::date AS "Remise le"
      FROM orders o JOIN routes r ON r.id = o.route_id JOIN users c ON c.id = o.client_id LEFT JOIN users i ON i.id = o.importer_id
      WHERE o.created_at::date BETWEEN $1 AND $2 ORDER BY o.id`,
  },
  utilisateurs: {
    file: 'utilisateurs',
    dated: false,
    sql: `SELECT id AS "ID", role AS "Rôle", company AS "Société", full_name AS "Nom", phone AS "Téléphone", email AS "E-mail", wilaya AS "Wilaya",
      verified AS "Vérifié", status AS "Statut", created_at::date AS "Inscrit le", last_login::date AS "Dernière connexion"
      FROM users WHERE role IN ('client','importer') ORDER BY id`,
  },
  voyages: {
    file: 'voyages',
    dated: true,
    sql: `SELECT t.id AS "ID", r.origin_city || ' -> ' || r.dest_city AS "Trajet", us.company AS "Importateur", t.depart_date AS "Départ",
      t.arrive_date AS "Arrivée", t.capacity_kg AS "Capacité kg", t.status AS "Statut",
      (SELECT COUNT(*) FROM orders o WHERE o.trip_id = t.id AND o.status <> 'cancelled') AS "Commandes"
      FROM trips t JOIN routes r ON r.id = t.route_id JOIN users us ON us.id = t.importer_id
      WHERE t.created_at::date BETWEEN $1 AND $2 ORDER BY t.depart_date`,
  },
  reglements: {
    file: 'reglements',
    dated: true,
    sql: `SELECT s.created_at::date AS "Date", us.company AS "Importateur", s.amount_da AS "Montant DA", s.method AS "Moyen", s.status AS "Statut", s.note AS "Note"
      FROM settlements s JOIN users us ON us.id = s.importer_id WHERE s.created_at::date BETWEEN $1 AND $2 ORDER BY s.created_at`,
  },
};

const cell = (v: unknown) => {
  if (v == null) return '';
  const s = v instanceof Date ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}` : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const u = await getUser();
  if (!u || !isAdmin(u)) return new NextResponse('Non autorisé', { status: 403 });
  const q = QUERIES[kind];
  if (!q) return new NextResponse('Export inconnu', { status: 400 });
  const { from, to } = period(new URL(req.url));
  const rows = await qp(q.sql, q.dated ? [from, to] : []);
  const cols = rows[0] ? Object.keys(rows[0]) : ['Aucune donnée'];
  const csv = '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => cell(r[c])).join(';'))].join('\r\n');
  const name = `cabahub-${q.file}${q.dated ? `-${from}-${to}` : ''}.csv`;
  return new NextResponse(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` },
  });
}
