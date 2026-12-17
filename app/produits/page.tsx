import Link from 'next/link';
import { Banknote, Factory, Handshake, Package, Search, Sparkles } from 'lucide-react';
import { TrackEvent } from '@/components/MetaPixel';
import { AutoSubmit } from '@/components/AutoSubmit';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { CategoryIcon } from '@/components/Icons';
import { ProductCard } from '@/components/ProductCard';
import { SupplierShowcaseCard } from '@/components/SupplierShowcaseCard';
import { getUser } from '@/lib/auth';
import { catalogCards, publicSuppliers } from '@/lib/catalog';
import { qp } from '@/lib/db';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const cat = (sp.categorie ?? '').trim().slice(0, 80);
  if (sp.q) return { title: `Recherche « ${sp.q.slice(0, 40)} »`, robots: { index: false, follow: true } };
  if (cat)
    return {
      title: `${cat} en gros : importé de Chine, livré en Algérie`,
      description: `${cat} chez des fournisseurs chinois vérifiés par CabaHub : prix en gros tout compris livré en Algérie, fiche technique, commande sans compte.`,
      alternates: { canonical: `/produits?categorie=${encodeURIComponent(cat)}` },
    };
  return {
    title: 'Catalogue B2B : produits et matières premières de Chine livrés en Algérie',
    description: 'Produits et matières premières sélectionnés chez des fournisseurs vérifiés (Alibaba, 1688, Made-in-China) : prix en gros tout compris livré en Algérie, paiement en 2 fois, commande sans compte.',
    alternates: { canonical: '/produits' },
  };
}

export default async function Catalog({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 80);
  const cat = sp.categorie ?? '';
  const sort = sp.tri ?? 'pertinence';
  const conds: string[] = [];
  const params: unknown[] = [];
  if (q) {
    params.push(`%${q}%`);
    conds.push(`(p.title ILIKE $${params.length} OR p.category ILIKE $${params.length} OR p.description ILIKE $${params.length} OR p.specs ILIKE $${params.length})`);
  }
  if (cat) {
    params.push(cat);
    conds.push(`p.category = $${params.length}`);
  }
  if (sp.partenaire) conds.push(`s.trust_level = 'partenaire'`);
  const [user, all, cats, sups, total] = await Promise.all([
    getUser(),
    catalogCards(conds.join(' AND ') || 'TRUE', params, 120),
    qp(`SELECT p.category, COUNT(*)::int AS c FROM products p JOIN suppliers s ON s.id = p.supplier_id
        WHERE p.status = 'published' AND s.validated AND s.trust_level <> 'bloque' AND p.category IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`),
    publicSuppliers(),
    qp(`SELECT COUNT(*)::int AS c FROM products p JOIN suppliers s ON s.id = p.supplier_id WHERE p.status = 'published' AND s.validated AND s.trust_level <> 'bloque'`),
  ]);
  let cards = all.filter((c) => (sp.date ? !!c.delivery : true));
  if (sort === 'prix') cards = [...cards].sort((a, b) => (a.perUnit || 1e12) - (b.perUnit || 1e12));
  if (sort === 'livraison') cards = [...cards].sort((a, b) => (a.delivery ? new Date(a.delivery).getTime() : 9e15) - (b.delivery ? new Date(b.delivery).getTime() : 9e15));
  if (sort === 'nouveautes') cards = [...cards].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const filtered = !!(q || cat || sp.partenaire || sp.date);

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader loggedIn={!!user} />
      {q && <TrackEvent name="Search" onceKey={`search-${q}`} params={{ search_string: q, content_category: 'produits' }} />}
      <section className="relative overflow-hidden text-white" style={{ background: 'linear-gradient(135deg, #1463f3 0%, #0b3a9e 70%, #081f5c 100%)' }}>
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Sélection CabaHub · fournisseurs vérifiés</span>
          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold leading-tight sm:text-5xl">Les produits de Chine, livrés chez vous en Algérie.</h1>
          <p className="mt-3 max-w-2xl text-white/85">Prix tout compris en dinars, paiement en 2 fois, commande sans compte. Nos importateurs achètent sur place et vous livrent.</p>
          <form action="/produits" className="mt-6 flex max-w-2xl overflow-hidden rounded-2xl bg-white p-1.5 shadow-xl">
            <input name="q" defaultValue={q} placeholder="Rechercher : magnésium, coques iPhone, sacs…" className="min-w-0 flex-1 px-4 text-ink outline-none" aria-label="Rechercher un produit" />
            <button className="btn-primary rounded-xl px-6">Rechercher</button>
          </form>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/90">
            <span className="inline-flex items-center gap-1.5"><Package className="h-4 w-4" strokeWidth={1.85} aria-hidden /> <b>{total[0]?.c ?? 0}</b> produits</span>
            <span className="inline-flex items-center gap-1.5"><Factory className="h-4 w-4" strokeWidth={1.85} aria-hidden /> <b>{sups.length}</b> fournisseurs vérifiés</span>
            <span className="inline-flex items-center gap-1.5"><Banknote className="h-4 w-4" strokeWidth={1.85} aria-hidden /> Prix tout compris en DA</span>
            <span className="inline-flex items-center gap-1.5"><Handshake className="h-4 w-4" strokeWidth={1.85} aria-hidden /> Paiement à l’importateur, jamais en ligne</span>
          </div>
        </div>
      </section>

      {cats.length > 0 && (
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl gap-3 overflow-x-auto px-4 py-4">
            <Link href="/produits" className={`flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 ring-1 ${!cat ? 'bg-brand-600 text-white ring-brand-600' : 'bg-slate-50 ring-slate-200 hover:ring-brand-300'}`}>
              <Sparkles className="h-4 w-4" strokeWidth={1.85} aria-hidden /><span className="text-sm font-semibold">Tout</span>
            </Link>
            {cats.map((c) => (
              <Link key={c.category} href={`/produits?categorie=${encodeURIComponent(c.category)}`} className={`flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 ring-1 ${cat === c.category ? 'bg-brand-600 text-white ring-brand-600' : 'bg-slate-50 ring-slate-200 hover:ring-brand-300'}`}>
                <CategoryIcon category={c.category} className="h-4 w-4 shrink-0" />
                <span className="text-sm font-semibold">{c.category}</span>
                <span className="text-xs opacity-70">{c.c}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <main className="mx-auto max-w-6xl px-4 py-8">
        <AutoSubmit action="/produits" className="mb-5 flex flex-wrap items-center justify-between gap-3">
          {q && <input type="hidden" name="q" value={q} />}
          {cat && <input type="hidden" name="categorie" value={cat} />}
          <div className="text-sm">
            <b>{cards.length}</b> produit(s){q && <> pour « {q} »</>}{cat && <> dans {cat}</>}
            {filtered && <Link href="/produits" className="link ml-3">Tout effacer</Link>}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1.5"><input type="checkbox" name="date" value="1" defaultChecked={!!sp.date} /> Date de livraison connue</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" name="partenaire" value="1" defaultChecked={!!sp.partenaire} /> Fournisseurs partenaires</label>
            <select name="tri" defaultValue={sort} className="input w-auto py-1.5 text-sm" aria-label="Trier">
              <option value="pertinence">Recommandés</option>
              <option value="prix">Prix le plus bas</option>
              <option value="livraison">Livraison la plus proche</option>
              <option value="nouveautes">Nouveautés</option>
            </select>
          </div>
        </AutoSubmit>

        {cards.length === 0 ? (
          <div className="card p-10 text-center">
            <div className="mx-auto flex justify-center text-ink-soft"><Search className="h-9 w-9" strokeWidth={1.75} aria-hidden /></div>
            <p className="mt-2 font-semibold">{filtered ? 'Aucun produit ne correspond.' : 'Les premiers produits arrivent bientôt.'}</p>
            <p className="muted mt-1">Envoyez-nous le lien ou la photo du produit : nous le trouvons pour vous.</p>
            <Link href="/demander" className="btn-primary mt-4">Envoyer un lien</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{cards.map((c) => <ProductCard key={c.slug} p={c} />)}</div>
        )}

        <section className="mt-12 grid gap-4 rounded-3xl bg-white p-6 ring-1 ring-slate-200 sm:grid-cols-3 sm:p-8">
          {[
            ['1', 'Vous choisissez', 'Un produit du catalogue, ou vous nous envoyez un lien. Le prix tout compris s’affiche tout de suite.'],
            ['2', 'Nous organisons', 'CabaHub confirme sur WhatsApp. Un importateur vérifié achète chez le fournisseur et contrôle la marchandise.'],
            ['3', 'Vous recevez', 'Livraison en Algérie à la date annoncée. Vous payez le transport à la remise, avec votre code.'],
          ].map(([n, a, b]) => (
            <div key={n} className="flex gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-600 font-bold text-white">{n}</span>
              <div><div className="font-semibold">{a}</div><div className="muted text-sm">{b}</div></div>
            </div>
          ))}
        </section>

        {sups.length > 0 && (
          <section className="mt-12">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Ils travaillent avec nous</span>
                <h2 className="mt-1 text-2xl font-extrabold">Nos fournisseurs vérifiés</h2>
                <p className="muted">Évalués par CabaHub : licence, qualité, délais et documents.</p>
              </div>
              <Link href="/fournisseurs" className="btn-secondary">Tous les fournisseurs</Link>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{sups.slice(0, 8).map((s) => <SupplierShowcaseCard key={s.id} s={s} />)}</div>
          </section>
        )}

        <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-3xl p-8 text-white sm:flex-row sm:items-center" style={{ background: 'linear-gradient(135deg, #0b3a9e, #1463f3)' }}>
          <div>
            <h2 className="text-2xl font-extrabold">Vous avez vu un produit ailleurs ?</h2>
            <p className="text-white/85">Made-in-China, Alibaba, 1688 ou une simple photo : nous vérifions le fournisseur et vous donnons le prix livré en Algérie.</p>
          </div>
          <Link href="/demander" className="shrink-0 rounded-xl bg-white px-6 py-3 font-semibold text-brand-700">Envoyer un lien</Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
