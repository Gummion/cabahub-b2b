import { describe, expect, it } from 'vitest';
import { computeTotals } from '@/lib/calc';
import { buildPricing } from '@/lib/pricing';
import { tripState } from '@/lib/tripStatus';
import { maskContacts } from '@/lib/util';

describe('computeTotals', () => {
  const base = {
    rateDa: 260,
    importerRateDa: 1200,
    marginPct: 20,
    purchasePct: 5,
    purchaseMinDa: 1500,
    serviceFeeDa: 1000,
    minKg: 2,
    advancePct: 70,
  };

  it('enforces minKg floor on transport orders and balances total split', () => {
    const t = computeTotals(base, { type: 'transport', weightKg: 1, goodsForeign: 0 });
    expect(t.billableKg).toBe(2);
    expect(t.transportImporter).toBe(2400);
    expect(t.transportClient).toBe(2880);
    expect(t.goodsDa).toBe(0);
    expect(t.goodsPayment).toBe(0);
    expect(t.total).toBe(3880);
    expect(t.importerEarn + t.cabahub + t.goodsDa).toBe(t.total);
  });

  it('calculates buy_advance with purchase percentage and advancePct deposit', () => {
    const t = computeTotals(base, { type: 'buy_advance', weightKg: 5, goodsForeign: 1000 });
    expect(t.goodsDa).toBe(260000);
    expect(t.purchaseImporter).toBe(13000);
    expect(t.purchaseClient).toBe(15600);
    expect(t.total).toBe(t.transportClient + t.goodsDa + t.purchaseClient + t.serviceFee);
    expect(t.importerEarn + t.cabahub + t.goodsDa).toBe(t.total);
    expect(t.goodsPayment).toBe(Math.round((t.total * 70) / 100));
  });

  it('applies purchaseMinDa when goods purchase commission is below floor', () => {
    const t = computeTotals(base, { type: 'buy_advance', weightKg: 3, goodsForeign: 10 });
    expect(t.purchaseImporter).toBe(1500);
  });
});

describe('buildPricing', () => {
  it('prefers the most specific override (global < route < dated < importer < client)', () => {
    const p = buildPricing(
      { id: 1, currency: 'EUR', rate_da: 250, importer_rate_da: 1000, margin_pct: null, purchase_pct: null, service_fee_da: null },
      { margin_pct: 15, purchase_pct: 4, purchase_min_da: 1000, service_fee_da: 500, min_kg: 1, advance_pct: 70 },
      [
        { id: 1, route_id: null, importer_id: null, client_id: null, starts_on: null, ends_on: null, field: 'margin_pct', value: 18 },
        { id: 2, route_id: 1, importer_id: null, client_id: null, starts_on: null, ends_on: null, field: 'margin_pct', value: 20 },
        { id: 3, route_id: 1, importer_id: 9, client_id: null, starts_on: null, ends_on: null, field: 'margin_pct', value: 12 },
        { id: 4, route_id: 1, importer_id: 9, client_id: 42, starts_on: null, ends_on: null, field: 'margin_pct', value: 9 },
      ],
      { importerId: 9, clientId: 42 },
    );
    expect(p.marginPct).toBe(9);
  });
});

describe('tripState', () => {
  const future = '2099-12-31';
  const past = '2020-01-01';

  it('marks published trip with capacity and future deadline as reservable', () => {
    const st = tripState({ status: 'published', capacity_kg: 20, reserved_kg: 5, order_deadline: future });
    expect(st.bookable).toBe(true);
    expect(st.key).toBe('reservable');
    expect(st.kgLeft).toBe(15);
  });

  it('marks trip closed when order_deadline is in the past', () => {
    const st = tripState({ status: 'published', capacity_kg: 20, reserved_kg: 0, order_deadline: past });
    expect(st.bookable).toBe(false);
    expect(st.key).toBe('cloture');
  });

  it('marks trip full when less than 1 kg remains', () => {
    const st = tripState({ status: 'published', capacity_kg: 10, reserved_kg: 9.5, order_deadline: future });
    expect(st.bookable).toBe(false);
    expect(st.key).toBe('complet');
  });
});

describe('maskContacts', () => {
  it('masks emails, phone numbers, obfuscated digits, and social handles', () => {
    expect(maskContacts('Contactez-moi sur test@example.com SVP').masked).toBe(true);
    expect(maskContacts('Mon num 0555 12 34 56 merci').masked).toBe(true);
    expect(maskContacts('Appelle O555-12-34-56').masked).toBe(true);
    expect(maskContacts('Ajoute @mon_compte_dz').masked).toBe(true);
    expect(maskContacts('Merci pour le devis, colis 5 kg pret').masked).toBe(false);
  });
});
