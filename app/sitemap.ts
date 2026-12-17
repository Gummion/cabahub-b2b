import type { MetadataRoute } from 'next';
import { qp } from '@/lib/db';
import { slugify } from '@/lib/catalog-shared';
import { SITE } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const fixed: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE}/produits`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE}/voyages`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE}/services`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE}/importer-de-chine-en-algerie`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE}/comment-acheter`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/marchandises-autorisees`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/demander`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/fournisseurs`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE}/suivi`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/inscription`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/confidentialite`, lastModified: now, changeFrequency: 'yearly', priority: 0.1 },
  ];
  try {
    const [products, trips, suppliers, routes, cats] = await Promise.all([
      qp(`SELECT p.slug, COALESCE(p.updated_at, p.created_at) AS m FROM products p JOIN suppliers s ON s.id = p.supplier_id
          WHERE p.status = 'published' AND s.validated AND s.trust_level <> 'bloque'`),
      qp(`SELECT id, created_at AS m FROM trips WHERE status = 'published' AND order_deadline >= (now() AT TIME ZONE 'Africa/Algiers')::date`),
      qp(`SELECT id FROM suppliers WHERE validated AND trust_level <> 'bloque'`),
      qp(`SELECT id, origin_city, dest_city FROM routes WHERE active`),
      qp(`SELECT DISTINCT p.category FROM products p JOIN suppliers s ON s.id = p.supplier_id WHERE p.status = 'published' AND s.validated AND p.category IS NOT NULL`),
    ]);
    return [
      ...fixed,
      ...routes.map((r) => ({ url: `${SITE}/transport/${slugify(`${r.origin_city}-${r.dest_city}`)}-${r.id}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.8 })),
      ...products.map((p) => ({ url: `${SITE}/produits/${p.slug}`, lastModified: new Date(String(p.m)), changeFrequency: 'weekly' as const, priority: 0.8 })),
      ...cats.map((c) => ({ url: `${SITE}/produits?categorie=${encodeURIComponent(String(c.category))}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.6 })),
      ...trips.map((t) => ({ url: `${SITE}/voyages/${t.id}`, lastModified: new Date(String(t.m)), changeFrequency: 'daily' as const, priority: 0.6 })),
      ...suppliers.map((s) => ({ url: `${SITE}/fournisseurs/${s.id}`, lastModified: now, changeFrequency: 'monthly' as const, priority: 0.4 })),
    ];
  } catch {
    return fixed;
  }
}
