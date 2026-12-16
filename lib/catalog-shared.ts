import { computeTotals, PriceInput } from './calc';

export const TRUST: Record<string, { label: string; short: string; tone: string; desc: string }> = {
  partenaire: {
    label: 'Partenaire de confiance CabaHub',
    short: 'Partenaire CabaHub',
    tone: 'green',
    desc: 'Nous avons déjà travaillé avec ce fournisseur : commandes livrées, qualité et délais vérifiés.',
  },
  verifie: {
    label: 'Fournisseur vérifié par CabaHub',
    short: 'Vérifié CabaHub',
    tone: 'blue',
    desc: 'Licence et conditions vérifiées par notre équipe avant de le proposer.',
  },
  nouveau: {
    label: 'Nouveau fournisseur',
    short: 'Nouveau',
    tone: 'amber',
    desc: 'Fournisseur en cours d’évaluation : première commande suivie de près par CabaHub.',
  },
  bloque: { label: 'Bloqué', short: 'Bloqué', tone: 'red', desc: 'Non proposé aux clients.' },
};

export const PAY_METHODS: Record<string, string> = {
  alipay: 'Alipay (carte Visa liée)',
  visa: 'Carte Visa / Mastercard',
  plateforme: 'Paiement sécurisé de la plateforme',
  virement: 'Virement bancaire (T/T)',
  wechat: 'WeChat Pay',
  western: 'Western Union',
  especes: 'Espèces sur place',
};

export const PLATFORMS: Record<string, string> = {
  'made-in-china': 'Made-in-China',
  alibaba: 'Alibaba',
  '1688': '1688',
  aliexpress: 'AliExpress',
  autre: 'Autre',
};

export function slugify(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .replace(/^(.{0,60})(-|$).*$/, '$1')
      .slice(0, 60) || 'produit'
  );
}

export function parseSpecs(s: string | null | undefined): [string, string][] {
  return (s ?? '')
    .split('\n')
    .map((l) => l.split(/:(.+)/).map((x) => x?.trim()))
    .filter((x) => x[0] && x[1])
    .map((x) => [x[0], x[1]] as [string, string]);
}

/** Tout ce qu’il faut au client pour calculer le prix d’un produit (sérialisable). */
export type ProductCalc = {
  pricing: PriceInput;
  routeCurrency: string;
  priceCurrency: string;
  unitPrice: number; // prix fournisseur dans sa devise
  unitPriceRoute: number; // converti dans la devise du trajet
  priceRateDa: number; // 1 unité de devise fournisseur en DA (taux CabaHub)
  feePct: number;
  unitWeight: number;
  unitLabel: string;
  moq: number;
  step: number;
  maxUnits: number;
  tiers?: { min: number; price: number }[]; // prix dégressifs dans la devise du fournisseur
};

/** Prix fournisseur par unité pour une quantité (prix dégressifs s’il y en a). */
export function unitPriceFor(c: ProductCalc, qty: number) {
  const tiers = (c.tiers ?? []).filter((t) => t.min > 0 && t.price > 0).sort((a, b) => a.min - b.min);
  if (!tiers.length) return { unitPrice: c.unitPrice, unitPriceRoute: c.unitPriceRoute };
  let price = tiers[0].price;
  for (const t of tiers) if (qty >= t.min) price = t.price;
  const ratio = c.unitPrice ? c.unitPriceRoute / c.unitPrice : 0;
  return { unitPrice: price, unitPriceRoute: price * ratio };
}

/** « 100 : 4,50 » par ligne → paliers triés. */
export function parseTiers(s: string | null | undefined) {
  const num = (x: string) => Number(x.replace(/\s/g, '').replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, ''));
  return (s ?? '')
    .split('\n')
    .map((l) => l.match(/^\s*([\d\s.,]+)\+?\s*[:=]\s*([\d\s.,]+)/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ min: num(m[1]), price: num(m[2]) }))
    .filter((t) => t.min > 0 && t.price > 0)
    .sort((a, b) => a.min - b.min)
    .filter((t, i, a) => i === 0 || t.min !== a[i - 1].min);
}

/** « Couleur : Noir | Blanc » par ligne → variantes. */
export function parseVariants(s: string | null | undefined) {
  return (s ?? '')
    .split('\n')
    .map((l) => l.split(/:(.+)/))
    .filter((x) => x[0]?.trim() && x[1]?.trim())
    .map((x) => ({ name: x[0].trim().slice(0, 60), values: x[1].split('|').map((v) => v.trim().slice(0, 120)).filter(Boolean).slice(0, 40) }))
    .filter((v) => v.values.length > 0)
    .slice(0, 6);
}

/** Prix livré pour une quantité. type « buy_paid » : le client paie lui-même le fournisseur, CabaHub facture transport + service. */
export function quote(c: ProductCalc, qty: number, type: 'buy_advance' | 'buy_paid' = 'buy_advance') {
  const q = Math.max(0, qty);
  const up = unitPriceFor(c, q);
  const goods = q * up.unitPriceRoute;
  const fee = (goods * c.feePct) / 100;
  const t = computeTotals(c.pricing, { type, weightKg: q * c.unitWeight, goodsForeign: goods + fee });
  const supplierDa = Math.round(goods * c.pricing.rateDa);
  const feeDa = type === 'buy_paid' ? 0 : t.goodsDa - supplierDa;
  return { qty: q, ...up, goods, fee, supplierDa, feeDa, t, perUnit: q ? Math.round(t.total / q) : 0, perUnitNoService: q ? Math.round((t.total - t.serviceFee) / q) : 0 };
}


/** Infos du profil fournisseur qu’on peut montrer au client sans révéler son identité. */
const PUBLIC_FACTS = [
  'Type d’entreprise',
  'Ancienneté sur la plateforme',
  'Création',
  'Employés',
  'Surface de l’usine',
  'Audit indépendant',
  'Note',
  'Nombre d’avis',
  'Avis positifs',
  'Temps de réponse',
  'Livraison dans les délais',
  'Acheteurs qui reviennent',
  'Délai moyen',
  'Principaux marchés',
  'Contrôle qualité',
  'OEM',
];
export function publicSupplierFacts(info: Record<string, string> | null | undefined): [string, string][] {
  const tr: Record<string, string> = { 'Trading Company': 'Société de négoce', Manufacturer: 'Fabricant', 'Manufacturer, Trading Company': 'Fabricant et négoce' };
  return PUBLIC_FACTS.filter((k) => info?.[k]).map((k) => {
    let v = String(info![k]);
    if (k === 'Audit indépendant') v = v.split('·')[0].trim() || 'Oui'; // jamais le numéro de rapport (il identifie la société)
    if (k === 'Type d’entreprise') v = tr[v] ?? v;
    if (k === 'Délai moyen') v = v.replace(/Délai de Livraison en Pleine Saison:\s*/i, '').replace(/,\s*Délai de Livraison hors Saison.*$/i, '');
    return [k === 'Note' ? 'Note des acheteurs' : k, v] as [string, string];
  });
}

export function platformOfUrl(url: string | null | undefined) {
  const h = (() => { try { return new URL(String(url)).hostname; } catch { return ''; } })();
  return h.includes('1688') ? '1688' : h.includes('aliexpress') ? 'aliexpress' : h.includes('alibaba') ? 'alibaba' : h.includes('made-in-china') ? 'made-in-china' : 'autre';
}
