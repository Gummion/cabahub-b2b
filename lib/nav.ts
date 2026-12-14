import { cache } from 'react';
import { qp } from '@/lib/db';

/** Données de navigation publique (catégories du catalogue, pays de départ), une fois par requête. */
export const publicNav = cache(async () => {
  try {
    const [cats, origins] = await Promise.all([
      qp(`SELECT p.category, COUNT(*)::int AS c FROM products p JOIN suppliers s ON s.id = p.supplier_id
          WHERE p.status = 'published' AND s.validated AND s.trust_level <> 'bloque' AND p.category IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 12`),
      qp(`SELECT DISTINCT origin_country FROM routes WHERE active ORDER BY 1`),
    ]);
    return { categories: cats.map((c) => ({ name: String(c.category), count: Number(c.c) })), origins: origins.map((o) => String(o.origin_country)) };
  } catch {
    return { categories: [] as { name: string; count: number }[], origins: [] as string[] };
  }
});
