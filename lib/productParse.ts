/** Import de fiches produit (Made-in-China, Alibaba, 1688, autres) : format commun, analyse de texte et données du bouton. */

export type Tier = { min: number; price: number };
export type Variant = { name: string; values: string[] };

export type ImportData = {
  url?: string;
  platform?: string;
  title?: string;
  description?: string;
  category?: string;
  images?: string[];
  video?: string;
  price?: number;
  priceMax?: number;
  currency?: string;
  tiers?: Tier[];
  moq?: number;
  unit?: string;
  unitWeightKg?: number;
  specs?: string[];
  variants?: Variant[];
  leadTime?: string;
  shipFrom?: string;
  pack?: string;
  certifications?: string;
  stats?: Record<string, string>;
  legacy?: boolean; // envoyé par l’ancien bouton (lecture approximative du texte)
  supplier?: {
    name?: string;
    store?: string;
    city?: string;
    address?: string;
    country?: string;
    kind?: string;
    badges?: string;
    info?: Record<string, string>;
  };
};

export const UNITS = ['kg', 'pièce', 'lot', 'carton', 'paire', 'tonne', 'mètre', 'litre', 'boîte', 'sac', 'bouteille'];

export function platformOf(url: string) {
  const h = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  })();
  return h.includes('1688') ? '1688' : h.includes('aliexpress') ? 'aliexpress' : h.includes('alibaba') ? 'alibaba' : h.includes('made-in-china') ? 'made-in-china' : 'autre';
}

/** Nombre écrit à l’anglaise (1,234.5) ou à la française (1 234,5 · 2,60). */
export const toNum = (s?: string | number | null) => {
  if (s == null || s === '') return undefined;
  if (typeof s === 'number') return Number.isFinite(s) && s > 0 ? s : undefined;
  let x = String(s).replace(/[\s  ]/g, '');
  x = /,\d{1,2}$/.test(x) ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, '');
  const v = parseFloat(x.replace(/[^\d.]/g, ''));
  return Number.isFinite(v) && v > 0 ? v : undefined;
};

export function normUnit(u?: string) {
  const x = (u ?? '').toLowerCase().trim();
  if (!x) return undefined;
  if (/^(kg|kgs|kilo|kilogram|kilogramme)|千克|公斤/.test(x)) return 'kg';
  if (/^(tonne|ton|mt\b|metric ton)|吨/.test(x)) return 'tonne';
  if (/^(pair|paire)|双|对/.test(x)) return 'paire';
  if (/^(set|lot|jeu|kit)|套|组/.test(x)) return 'lot';
  if (/^(carton|ctn)|箱/.test(x)) return 'carton';
  if (/^(m|meter|metre|mètre)s?$|^(meter|mètre)|米/.test(x)) return 'mètre';
  if (/^(l|litre|liter)s?$|升/.test(x)) return 'litre';
  if (/^(box|boîte|boite)|盒/.test(x)) return 'boîte';
  if (/^(bag|sac|sachet)|袋|包/.test(x)) return 'sac';
  if (/^(bottle|bouteille|flacon)|瓶/.test(x)) return 'bouteille';
  return 'pièce';
}

/** Prix, minimum, société, lieu et caractéristiques depuis le texte visible d’une page (texte collé ou secours). */
export function parseText(T: string): ImportData {
  const out: ImportData = {};
  const N = '([\\d][\\d\\s.,\\u00a0\\u202f]*)';
  let r: RegExpMatchArray | null;
  if ((r = T.match(new RegExp(`(?:US\\s?\\$|USD)\\s?${N}(?:\\s*[-~]\\s*(?:US\\s?\\$|USD)?\\s?${N})?`))))
    Object.assign(out, { currency: 'USD', price: toNum(r[1]), priceMax: toNum(r[2]) });
  else if ((r = T.match(new RegExp(`${N}(?:\\s*[-~]\\s*${N})?\\s*(?:\\$\\s?US|US\\s?\\$|USD)`))))
    Object.assign(out, { currency: 'USD', price: toNum(r[1]), priceMax: toNum(r[2]) });
  else if ((r = T.match(new RegExp(`[¥￥]\\s?${N}(?:\\s*[-~]\\s*[¥￥]?\\s?${N})?`))))
    Object.assign(out, { currency: 'CNY', price: toNum(r[1]), priceMax: toNum(r[2]) });
  else if ((r = T.match(new RegExp(`€\\s?${N}|${N}\\s?€`)))) Object.assign(out, { currency: 'EUR', price: toNum(r[1] ?? r[2]) });
  else if ((r = T.match(new RegExp(`\\$\\s?${N}(?:\\s*[-~]\\s*\\$?\\s?${N})?`)))) Object.assign(out, { currency: 'USD', price: toNum(r[1]), priceMax: toNum(r[2]) });
  if (out.priceMax && out.price && out.priceMax <= out.price) delete out.priceMax;
  const m =
    T.match(/([\d][\d\s.,]*)\s*([A-Za-zÀ-ÿ一-龥]+)\s*\(\s*(?:MOQ|Commande min|Min)/i) ??
    T.match(/(?:Min\.?\s*(?:order|commande)|Commande minimale|Quantité minimale|Minimum order)[^\d]{0,25}([\d.,]+)\s*([A-Za-zÀ-ÿ]+)/i) ??
    T.match(/([\d.,]+)\s*(件|个|千克|公斤|kg|套|箱|双|部|台|只)?\s*起批/);
  if (m) {
    out.moq = toNum(m[1]);
    out.unit = normUnit(m[2]);
  }
  const c =
    T.match(/[A-Z][A-Za-z0-9 .,'&()\-]{2,80}?(?:Co\.,?\s*Ltd\.?|Co\.?,?\s*Limited|Limited|Corporation|Inc\.)/) ?? T.match(/[一-龥（）()]{2,30}有限公司/);
  const loc = T.match(/(?:Localisation|Adresse|Address|所在地)\s*[:：]\s*([^\n]{3,80})/i) ?? T.match(/\b([A-Z][a-z]+,\s*[A-Z][a-z]+),\s*(?:China|Chine)\b/);
  const badges = ['Audited Supplier', 'Diamond Member', 'Gold Member', 'Verified', 'Fournisseur audité', 'Membre Diamant', "Membre d'Or", 'Trade Assurance', '实力商家', '诚信通'].filter((b) => T.includes(b));
  const y = T.match(/(\d{1,2})\s*(?:YRS|yrs|years|ans)\b/);
  if (y) badges.push(`${y[1]} ans`);
  if (c || loc || badges.length) out.supplier = { name: c?.[0]?.trim(), city: loc?.[1]?.trim(), badges: badges.join(', ') || undefined };
  const specs = T.split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[^:：]{2,35}[:：]\s*\S.{0,90}$/.test(l) && !/https?:/.test(l))
    .slice(0, 20)
    .map((l) => l.replace('：', ':').replace(/\s*:\s*/, ' : '));
  if (specs.length) out.specs = specs;
  return out;
}

/** Fusionne et nettoie ce que renvoient le bouton, le lien ou le texte collé. */
export function cleanImport(d: ImportData): ImportData {
  const title = (d.title ?? '').replace(/^\s*(\[[^\]]{1,30}\]|【[^】]{1,30}】)\s*/g, '').replace(/\s*[-|]\s*(Made-in-China\.com|Made-in-china\.com|Alibaba\.com|1688\.com|1688|AliExpress|阿里巴巴).*$/i, '').trim();
  const tiers = (d.tiers ?? []).filter((t) => toNum(t.min) && toNum(t.price)).map((t) => ({ min: toNum(t.min)!, price: toNum(t.price)! })).sort((a, b) => a.min - b.min);
  return {
    ...d,
    title: title.slice(0, 200) || undefined,
    platform: d.platform ?? (d.url ? platformOf(d.url) : undefined),
    price: toNum(d.price),
    priceMax: toNum(d.priceMax),
    moq: toNum(d.moq),
    unit: normUnit(d.unit) ?? d.unit,
    tiers: tiers.length > 1 ? tiers : [],
    images: Array.from(new Set((d.images ?? []).filter((u) => /^https?:\/\//.test(u)))).slice(0, 8),
  };
}

/** Code du bouton « Importer dans CabaHub » : il ouvre l’onglet CabaHub (au clic, pour éviter le blocage) et charge le module d’import hébergé. */
export function bookmarkletHref(origin: string) {
  const src = `(function(){window.__cabahubWin=window.open('${origin}/admin/produits/import-en-cours','cabahub_import');var s=document.createElement('script');s.src='${origin}/import.js?t='+Date.now();s.onerror=function(){alert('CabaHub : le module d\\'import n\\'a pas pu se charger sur cette page.')};document.body.appendChild(s)})();`;
  return 'javascript:' + encodeURIComponent(src);
}

const SUP_LABELS: Record<string, string> = {
  businessType: 'Type d’entreprise',
  years: 'Ancienneté sur la plateforme',
  rating: 'Note',
  reviews: 'Nombre d’avis',
  goodRate: 'Avis positifs',
  responseTime: 'Temps de réponse',
  onTimeRate: 'Livraison dans les délais',
  repeatRate: 'Acheteurs qui reviennent',
  fulfilRate: 'Taux d’exécution des commandes',
  orders6m: 'Commandes sur 6 mois',
  revenue6m: 'Ventes sur 6 mois',
  transactions: 'Transactions',
  audit: 'Audit indépendant',
  payment: 'Conditions de paiement',
  incoterms: 'Incoterms',
  leadTime: 'Délai moyen',
  port: 'Port le plus proche',
  mainProducts: 'Produits principaux',
  markets: 'Principaux marchés',
  founded: 'Création',
  exportYear: 'Exportation',
  employees: 'Employés',
  area: 'Surface de l’usine',
  capital: 'Capital social',
  oem: 'OEM',
  qc: 'Contrôle qualité',
};
const STAT_LABELS: Record<string, string> = { sold: 'Ventes', rating: 'Note du produit', reviews: 'Avis', goodRate: 'Avis positifs' };

type Raw = Record<string, any>;

/** « Délai de Livraison en Pleine Saison: Dans les 15 Jours Ouvrables, … » → « Préparé sous 15 jours ouvrables ». */
function shortLead(t: string) {
  if (!t) return undefined;
  const m = t.match(/(\d+)\s*(?:-\s*\d+\s*)?(jours?|days?)\s*(ouvrables|ouvrés|working|business)?/i);
  if (m) return `Préparé sous ${m[1]} jours${m[3] ? ' ouvrables' : ''}`;
  return t.slice(0, 120);
}
const s = (v: unknown) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());

/** Données reçues du bouton (version 3 : données structurées par site ; versions précédentes : texte analysé ici). */
export function fromBookmarklet(raw: string): ImportData | null {
  try {
    const json = decodeURIComponent(escape(atob(decodeURIComponent(raw))));
    const d = JSON.parse(json) as Raw;
    const t = parseText(d.text ?? '');
    if (!(d.v >= 3)) {
      return cleanImport({
        ...t,
        legacy: true,
        url: d.url,
        platform: d.platform,
        title: d.title,
        images: d.images,
        specs: d.specs?.length ? d.specs : t.specs,
        supplier: { ...t.supplier, ...Object.fromEntries(Object.entries(d.supplier ?? {}).filter(([, v]) => v)) },
      });
    }
    const sp = (d.supplier ?? {}) as Raw;
    const info: Record<string, string> = {};
    for (const [k, label] of Object.entries(SUP_LABELS)) {
      let v = sp[k];
      if (v == null || v === '') continue;
      if (k === 'years') v = `${v} an${Number(v) > 1 ? 's' : ''}`;
      if (k === 'rating') v = `${String(v).replace('.', ',')} / 5`;
      info[label] = s(v);
    }
    const stats: Record<string, string> = {};
    for (const [k, label] of Object.entries(STAT_LABELS)) {
      const v = d.stats?.[k];
      if (v == null || v === '') continue;
      stats[label] = k === 'rating' ? `${String(v).replace('.', ',')} / 5` : s(v);
    }
    if (d.stock) stats['Stock annoncé'] = `${d.stock}`;
    const days = toNum(d.leadTimeDays);
    const unit = normUnit(d.unitRaw ?? d.unit) ?? t.unit;
    return cleanImport({
      url: d.url,
      platform: d.platform,
      title: s(d.title) || undefined,
      description: s(d.description).length ? String(d.description).trim().slice(0, 8000) : undefined,
      category: s(d.category) || undefined,
      images: d.images,
      video: /^https?:\/\//.test(d.video ?? '') ? d.video : undefined,
      price: toNum(d.price) ?? t.price,
      priceMax: toNum(d.priceMax) ?? t.priceMax,
      currency: d.currency ?? t.currency,
      tiers: d.tiers,
      moq: toNum(d.moq) ?? t.moq,
      unit,
      unitWeightKg: unit === 'kg' ? 1 : unit === 'tonne' ? 1000 : toNum(d.unitWeightKg),
      specs: ((d.specs ?? []) as [string, string][]).map(([k, v]) => `${s(k).replace(/:$/, '')} : ${s(v)}`).slice(0, 40),
      variants: ((d.variants ?? []) as Variant[]).filter((v) => v?.values?.length).map((v) => ({ name: s(v.name) || 'Option', values: v.values.map(s).filter(Boolean).slice(0, 30) })),
      leadTime: days ? `Expédié par le fournisseur sous ${days} jour${days > 1 ? 's' : ''}` : shortLead(s(d.leadTimeText)),
      shipFrom: s(d.shipFrom) || undefined,
      pack: s(d.pack) || undefined,
      certifications: Array.isArray(d.certifications) ? d.certifications.map(s).join('\n') : undefined,
      stats,
      supplier: {
        name: s(sp.name) || t.supplier?.name,
        store: s(sp.store) || undefined,
        city: s(sp.city) || t.supplier?.city,
        address: s(sp.address) || undefined,
        country: s(sp.country) || undefined,
        kind: ['usine', 'negoce', 'grossiste'].includes(sp.kind) ? sp.kind : undefined,
        badges: s(sp.badges) || t.supplier?.badges,
        info,
      },
    });
  } catch {
    return null;
  }
}
