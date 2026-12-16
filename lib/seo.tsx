/** Référencement : adresse du site, nettoyage des titres et données structurées (schema.org). */
export const SITE = 'https://www.cabahub2b.com';

/** Retire les préfixes marketing des places de marché ([Hot Item], 【…】, « Hot Sale »…) d’un titre. */
export function cleanTitle(t: string) {
  return String(t ?? '')
    .replace(/^\s*(\[[^\]]{1,30}\]|【[^】]{1,30}】)\s*/g, '')
    .replace(/^\s*(hot (item|sale)|new arrival|best seller)\s*[:\-–]?\s*/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Coupe proprement un texte pour une balise title ou description. */
export function clip(s: string, max: number) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 15)).replace(/[,;:\-–·]+$/, '') + '…';
}

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export const ORG = {
  '@type': 'Organization',
  '@id': `${SITE}/#organisation`,
  name: 'CabaHub B2B',
  alternateName: ['CabaHub', 'Cabas Hub'],
  url: SITE,
  logo: `${SITE}/logo.svg`,
  areaServed: { '@type': 'Country', name: 'Algérie' },
  description:
    'Marketplace B2B algérienne : achat de produits en Chine, Turquie et Dubaï et transport au kilo par des micro-importateurs vérifiés, livrés en Algérie à prix fixe.',
};

export function faqLd(items: [string, string][]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
}

export function breadcrumbLd(items: [string, string][]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })),
  };
}
