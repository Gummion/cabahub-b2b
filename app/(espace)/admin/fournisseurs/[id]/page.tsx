import Link from 'next/link';
import { notFound } from 'next/navigation';
import { rateSupplier } from '@/app/actions/catalog';
import { SupplierForm } from '@/components/SupplierForm';
import { Badge, Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { supplierStats, TRUST } from '@/lib/catalog';
import { one, qp } from '@/lib/db';
import { d, dt } from '@/lib/format';

export const metadata = { title: 'Fournisseur' };

export default async function SupplierPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await one('SELECT * FROM suppliers WHERE id = $1', [Number(id) || 0]);
  if (!s) notFound();
  const [stats, ratings, products, orders] = await Promise.all([
    supplierStats(s.id),
    qp(`SELECT r.*, u.company, u.role FROM supplier_ratings r JOIN users u ON u.id = r.user_id WHERE r.supplier_id = $1 ORDER BY r.created_at DESC`, [s.id]),
    qp(`SELECT id, title, status, slug FROM products WHERE supplier_id = $1 ORDER BY created_at DESC`, [s.id]),
    qp(`SELECT id, number, status, created_at FROM orders WHERE supplier_id = $1 ORDER BY created_at DESC LIMIT 30`, [s.id]),
  ]);
  const t = TRUST[s.trust_level];
  return (
    <>
      <PageHeader
        title={`F-${String(s.id).padStart(3, '0')} · ${s.name}`}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={t.tone}>{t.label}</Badge> {s.city ?? ''} {s.country}</span>}
        action={<Link href={`/admin/produits/nouveau?fournisseur=${s.id}`} className="btn-primary">Ajouter un produit</Link>}
      />
      <Flash sp={sp} />
      {!s.validated && (
        <div className="mb-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          <b>Fiche créée automatiquement à l’import d’un produit.</b> Vérifiez le nom, complétez le paiement, la livraison et les documents,
          choisissez le niveau de confiance, puis cliquez sur « Enregistrer » : la fiche sera validée et vous pourrez publier ses produits.
          {s.source_badges && <div className="mt-1">Badges vus sur la plateforme : {s.source_badges}</div>}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Section title="Fiche"><SupplierForm s={s} /></Section>
        <div className="space-y-6">
          {Object.keys(s.source_info ?? {}).length > 0 && (
            <Section title="Profil relevé sur la plateforme">
              <dl className="space-y-1.5 text-sm">
                {Object.entries(s.source_info as Record<string, string>).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[45%_1fr] gap-2"><dt className="text-ink-soft">{k}</dt><dd className="font-medium">{v}</dd></div>
                ))}
              </dl>
              {s.source_badges && <p className="mt-2 text-xs text-ink-soft">Badges : {s.source_badges}</p>}
              <p className="hint mt-2">Relevé automatiquement à l’import. Les clients ne voient jamais le nom, l’adresse ni le numéro d’audit.</p>
            </Section>
          )}
          <Section title="Bilan CabaHub">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-ink-soft">Commandes</dt><dd className="text-xl font-bold">{stats.orders}</dd></div>
              <div><dt className="text-ink-soft">Livrées</dt><dd className="text-xl font-bold">{stats.delivered}</dd></div>
              <div><dt className="text-ink-soft">Note moyenne</dt><dd className="text-xl font-bold">{stats.rating ? `${stats.rating} / 5` : '-'}</dd></div>
              <div><dt className="text-ink-soft">Évaluations</dt><dd className="text-xl font-bold">{stats.ratings}</dd></div>
            </dl>
            <p className="hint mt-3">Conseil : passez en « Partenaire » après 3 commandes livrées avec une note d’au moins 4,5.</p>
          </Section>
          <Section title="Évaluer">
            <form action={rateSupplier} className="space-y-3">
              <input type="hidden" name="supplier_id" value={s.id} />
              {[['quality', 'Qualité des produits'], ['reliability', 'Fiabilité (délais, quantités)'], ['communication', 'Communication']].map(([k, l]) => (
                <label key={k} className="flex items-center justify-between gap-3 text-sm">{l}
                  <select name={k} className="input w-24" defaultValue="5">{[5, 4, 3, 2, 1].map((x) => <option key={x}>{x}</option>)}</select>
                </label>
              ))}
              <textarea name="comment" rows={2} className="input" placeholder="Commentaire (interne)" />
              <button className="btn-secondary w-full">Enregistrer l’évaluation</button>
            </form>
            <ul className="mt-4 space-y-2 text-sm">
              {ratings.map((r) => (
                <li key={r.id} className="rounded-lg bg-slate-50 p-2">
                  <b>{((r.quality + r.reliability + r.communication) / 3).toFixed(1)} / 5</b> · {r.role === 'importer' ? 'Importateur' : 'CabaHub'} {r.company} · {dt(r.created_at)}
                  {r.comment && <div className="text-ink-soft">{r.comment}</div>}
                </li>
              ))}
            </ul>
          </Section>
          <Section title={`Produits (${products.length})`}>
            <ul className="space-y-1 text-sm">{products.map((p) => <li key={p.id}><Link href={`/admin/produits/${p.id}`} className="link">{p.title}</Link> <span className="text-ink-soft">· {p.status}</span></li>)}</ul>
          </Section>
          <Section title="Dernières commandes">
            <ul className="space-y-1 text-sm">{orders.map((o) => <li key={o.id}><Link href={`/commandes/${o.id}`} className="link">{o.number}</Link> <span className="text-ink-soft">· {o.status} · {d(o.created_at)}</span></li>)}</ul>
          </Section>
        </div>
      </div>
    </>
  );
}
