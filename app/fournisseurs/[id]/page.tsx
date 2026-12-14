import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { ProductCard } from '@/components/ProductCard';
import { getUser } from '@/lib/auth';
import { catalogCards, publicSupplierFacts, publicSuppliers, TRUST } from '@/lib/catalog';
import { d } from '@/lib/format';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  return { title: `Fournisseur F-${String(id).padStart(3, '0')} vérifié par CabaHub` };
}

export default async function SupplierStore({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0;
  const [user, rows] = await Promise.all([getUser(), publicSuppliers('s.id = $1', [id])]);
  const s = rows[0];
  if (!s) notFound();
  const products = await catalogCards('p.supplier_id = $1', [s.id], 60);
  const t = TRUST[s.trust_level];
  const code = `F-${String(s.id).padStart(3, '0')}`;
  const checks: [boolean, string][] = [
    [s.license_checked, 'Licence d’entreprise vérifiée'],
    [s.docs_proforma || s.docs_invoice, 'Factures et documents pour la douane'],
    [s.docs_lab, 'Analyses de laboratoire'],
    [s.custom_labels, 'Emballage et étiquetage personnalisés'],
    [s.hotel_delivery, 'Livraison directe à nos importateurs'],
  ];
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader loggedIn={!!user} />
      <section className="text-white" style={{ background: 'linear-gradient(135deg, #1463f3 0%, #0b3a9e 70%, #081f5c 100%)' }}>
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center">
          <div className="grid h-24 w-24 shrink-0 place-items-center rounded-3xl bg-white text-3xl font-extrabold text-brand-700 shadow-xl">{code.slice(2)}</div>
          <div className="flex-1">
            <div className="text-sm text-white/80">{[s.kind === 'usine' ? 'Usine / fabricant' : s.kind === 'negoce' ? 'Société de négoce' : 'Grossiste', s.city, s.country].filter(Boolean).join(' · ')}</div>
            <h1 className="text-3xl font-extrabold">Fournisseur {code}</h1>
            <span className="mt-2 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-brand-700">✓ {t.label}</span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[[s.products, 'produits'], [s.delivered, 'commandes livrées'], [s.rating ? `${s.rating}/5` : '-', 'note']].map(([v, l]) => (
              <div key={String(l)} className="rounded-2xl bg-white/10 px-4 py-3"><div className="text-2xl font-extrabold">{v}</div><div className="text-xs text-white/80">{l}</div></div>
            ))}
          </div>
        </div>
      </section>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div>
            <h2 className="h2">Produits disponibles</h2>
            {products.length === 0 ? (
              <div className="card mt-4 p-8 text-center muted">Pas de produit en ce moment. <Link href="/demander" className="link">Demandez-nous un produit</Link>.</div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">{products.map((c) => <ProductCard key={c.slug} p={c} />)}</div>
            )}
          </div>
          <aside className="space-y-4">
            <div className="card p-5">
              <h3 className="font-semibold">Ce que CabaHub a vérifié</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {checks.map(([ok, l]) => (
                  <li key={l} className={`flex gap-2 ${ok ? '' : 'text-ink-soft'}`}><span className={ok ? 'text-emerald-600' : 'text-slate-300'}>{ok ? '✓' : '–'}</span>{l}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink-soft">{t.desc}</p>
              <p className="mt-1 text-xs text-ink-soft">Avec CabaHub depuis le {d(s.created_at)}.</p>
            </div>
            {publicSupplierFacts(s.source_info).length > 0 && (
              <div className="card p-5">
                <h3 className="font-semibold">Profil de l’entreprise</h3>
                <dl className="mt-3 space-y-1.5 text-sm">
                  {publicSupplierFacts(s.source_info).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3"><dt className="text-ink-soft">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
                  ))}
                </dl>
              </div>
            )}
            {s.public_note && (
              <div className="card p-5">
                <h3 className="font-semibold">L’avis de CabaHub</h3>
                <p className="mt-2 text-sm italic">« {s.public_note} »</p>
              </div>
            )}
            <div className="card p-5 text-sm">
              <h3 className="font-semibold">Pourquoi passer par CabaHub ?</h3>
              <p className="muted mt-2">Vous payez en dinars, à un importateur vérifié, en 2 fois. Il achète, contrôle et vous livre en Algérie. Aucun risque de paiement à l’étranger.</p>
            </div>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
