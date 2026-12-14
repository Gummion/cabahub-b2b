export type PriceInput = {
  rateDa: number;
  importerRateDa: number;
  marginPct: number;
  purchasePct: number;
  purchaseMinDa: number;
  serviceFeeDa: number;
  minKg: number;
  advancePct?: number | null; // acompte avant achat en % du total (null : marchandise + commission, ancien mode)
};

export type Totals = {
  billableKg: number;
  transportImporter: number;
  transportClient: number;
  goodsDa: number;
  purchaseImporter: number;
  purchaseClient: number;
  serviceFee: number;
  adjustment: number;
  total: number;
  importerEarn: number;
  cabahub: number;
  goodsPayment: number;
};

export function computeTotals(
  p: PriceInput,
  o: { type: string; weightKg: number; goodsForeign: number; adjustmentDa?: number },
): Totals {
  const r = Math.round;
  const m = 1 + p.marginPct / 100;
  const billableKg = Math.max(Number(o.weightKg) || 0, p.minKg);
  const transportImporter = r(billableKg * p.importerRateDa);
  const transportClient = r(transportImporter * m);
  const advance = o.type === 'buy_advance';
  const goodsDa = advance ? r((Number(o.goodsForeign) || 0) * p.rateDa) : 0;
  const purchaseImporter = advance ? r(Math.max((goodsDa * p.purchasePct) / 100, p.purchaseMinDa)) : 0;
  const purchaseClient = r(purchaseImporter * m);
  const serviceFee = r(p.serviceFeeDa);
  const adjustment = r(o.adjustmentDa ?? 0);
  const total = transportClient + goodsDa + purchaseClient + serviceFee + adjustment;
  const importerEarn = transportImporter + purchaseImporter;
  const cabahub = total - goodsDa - importerEarn;
  return {
    billableKg,
    transportImporter,
    transportClient,
    goodsDa,
    purchaseImporter,
    purchaseClient,
    serviceFee,
    adjustment,
    total,
    importerEarn,
    cabahub,
    goodsPayment: !advance ? 0 : p.advancePct != null && p.advancePct > 0 ? r((total * Math.min(100, p.advancePct)) / 100) : goodsDa + purchaseClient,
  };
}

