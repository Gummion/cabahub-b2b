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
};

export function quote(c: ProductCalc, qty: number) {
  const q = Math.max(0, qty);
  const goods = q * c.unitPriceRoute;
  const fee = (goods * c.feePct) / 100;
  const t = computeTotals(c.pricing, { type: 'buy_advance', weightKg: q * c.unitWeight, goodsForeign: goods + fee });
  const supplierDa = Math.round(goods * c.pricing.rateDa);
  const feeDa = t.goodsDa - supplierDa;
  return { qty: q, goods, fee, supplierDa, feeDa, t, perUnit: q ? Math.round(t.total / q) : 0, perUnitNoService: q ? Math.round((t.total - t.serviceFee) / q) : 0 };
}

