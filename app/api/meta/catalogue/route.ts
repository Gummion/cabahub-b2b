import { catalogCards } from '@/lib/catalog';
import { qp } from '@/lib/db';
import { csvFormulaSafe } from '@/lib/security';

export const dynamic = 'force-dynamic';

const SITE = 'https://www.cabahub2b.com';

/** CSV : guillemets doublés, protection contre les formules, pas de retour à la ligne dans un champ. */
const cell = (v: unknown) => {
  const flat = String(v ?? '').replace(/\r?\n+/g, ' ').trim();
  return `"${csvFormulaSafe(flat).replace(/"/g, '""')}"`;
};

/**
 * Flux du catalogue Meta (publicités catalogue Advantage+) : un produit par ligne, identifiant « P-<id> » identique
 * à celui des événements du pixel, prix livré en Algérie en DZD pour la quantité de référence.
 * À déclarer dans Meta Commerce Manager › Catalogue › Sources de données › Flux programmé (toutes les heures).
 */
export async function GET() {
  const cards = await catalogCards('TRUE', [], 500);
  const ids = cards.map((c) => Number(String(c.slug).split('-').pop())).filter(Boolean);
  const extra = ids.length ? await qp('SELECT id, description, specs FROM products WHERE id = ANY($1::int[])', [ids]) : [];
  const desc = new Map(extra.map((r) => [Number(r.id), String(r.description || r.specs || '')]));
  const head = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand', 'product_type', 'custom_label_0', 'custom_label_1'];
  const lines = [head.join(',')];
  for (const c of cards) {
    if (!c.image || !c.perUnit) continue;
    const id = Number(String(c.slug).split('-').pop());
    const d = desc.get(id) ?? '';
    const delivery = c.delivery ? `Livré en Algérie ${c.withTrip ? 'le ' + c.delivery : 'par le prochain départ'}.` : 'Livré en Algérie.';
    const text = `${delivery} Prix tout compris par ${c.unit}, dès ${c.minQty} ${c.unit}. Fournisseur vérifié par CabaHub. ${d}`.slice(0, 4900);
    lines.push(
      [
        `P-${id}`,
        c.title.slice(0, 150),
        text,
        c.open ? 'in stock' : 'out of stock',
        'new',
        `${Math.round(c.perUnit)} DZD`,
        `${SITE}/produits/${c.slug}`,
        `${SITE}/api/img/${c.image}`,
        'CabaHub',
        c.category ?? 'Divers',
        c.withTrip ? 'date_connue' : 'prochain_depart',
        c.trust ?? '',
      ]
        .map(cell)
        .join(','),
    );
  }
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'public, max-age=900' },
  });
}
