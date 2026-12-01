import { daysUntil, missingIngredients, stockOf, suggestFor, usageRate } from './engine';
import { buildDigest } from '../jobs/digest';

const now = new Date('2026-12-01T09:00:00Z');
const d = (n: number) => new Date(now.getTime() + n * 86_400_000);

describe('stockOf', () => {
  it('sums remaining qty across lots and converts units', () => {
    expect(stockOf({ defaultUnit: 'KG', inventory: [
      { id: 'a', qty: 1, consumedQty: 0.25, unit: 'KG', expiryAt: null },
      { id: 'b', qty: 500, consumedQty: 0, unit: 'G', expiryAt: null },
    ] })).toBe(1.25);
  });
  it('never counts over-consumed lots as negative', () => {
    expect(stockOf({ defaultUnit: 'PIECE', inventory: [{ id: 'a', qty: 2, consumedQty: 5, unit: 'PIECE', expiryAt: null }] })).toBe(0);
  });
});

describe('usageRate', () => {
  it('uses at least a 7-day denominator', () => {
    expect(usageRate([{ qty: 7, at: d(-1) }], now)).toBeCloseTo(1);
  });
  it('ignores events outside the window', () => {
    expect(usageRate([{ qty: 100, at: d(-60) }], now)).toBe(0);
  });
});

describe('suggestFor', () => {
  const base = { id: 'milk', name: 'Milk', defaultUnit: 'L' as const, minQty: 2 };

  it('flags low stock with a restock qty', () => {
    const [s] = suggestFor([{ ...base, inventory: [{ id: 'l', qty: 1, consumedQty: 0.5, unit: 'L', expiryAt: null }] }], { now });
    expect(s).toMatchObject({ reason: 'lowstock', itemId: 'milk', unit: 'L' });
    expect(s.qty).toBeGreaterThanOrEqual(2);
  });

  it('flags out of stock as high severity', () => {
    const [s] = suggestFor([{ ...base, inventory: [] }], { now });
    expect(s.severity).toBe('high');
    expect(s.message).toBe('Out of stock');
  });

  it('predicts run-out from usage when stock is above min', () => {
    const usage = Array.from({ length: 14 }, (_, i) => ({ qty: 1, at: d(-i) }));
    const out = suggestFor([{ ...base, inventory: [{ id: 'l', qty: 3, consumedQty: 0, unit: 'L', expiryAt: null }], usage }], { now });
    expect(out.find((x) => x.reason === 'usage')).toMatchObject({ daysLeft: 2 });
  });

  it('flags lots expiring within N days and expired lots', () => {
    const out = suggestFor([{ ...base, minQty: 0, inventory: [
      { id: 'soon', qty: 1, consumedQty: 0, unit: 'L', expiryAt: d(2) },
      { id: 'gone', qty: 1, consumedQty: 0, unit: 'L', expiryAt: d(-2) },
      { id: 'later', qty: 1, consumedQty: 0, unit: 'L', expiryAt: d(20) },
      { id: 'empty', qty: 1, consumedQty: 1, unit: 'L', expiryAt: d(1) },
    ] }], { now });
    expect(out.map((x) => x.lotId).sort()).toEqual(['gone', 'soon']);
    expect(out[0].lotId).toBe('gone'); // most urgent first
  });
});

describe('missingIngredients', () => {
  const stock = new Map([['paneer', { stock: 150, unit: 'G' as const }], ['tomato', { stock: 1, unit: 'KG' as const }]]);
  it('returns only the shortfall, in the ingredient unit', () => {
    const m = missingIngredients([
      { itemId: 'paneer', name: 'Paneer', qty: 250, unit: 'G' },
      { itemId: 'tomato', name: 'Tomato', qty: 400, unit: 'G' },
      { itemId: null, name: 'Cream', qty: 100, unit: 'ML' },
    ], stock);
    expect(m).toEqual([
      { itemId: 'paneer', name: 'Paneer', qty: 100, unit: 'G', have: 150 },
      { itemId: null, name: 'Cream', qty: 100, unit: 'ML', have: 0 },
    ]);
  });
  it('scales by servings', () => {
    const m = missingIngredients([{ itemId: 'tomato', name: 'Tomato', qty: 0.4, unit: 'KG' }], stock, 3);
    expect(m[0].qty).toBeCloseTo(0.2);
  });
});

describe('daysUntil / buildDigest', () => {
  it('handles null', () => expect(daysUntil(null, now)).toBeNull());
  it('builds a digest summary', () => {
    const dg = buildDigest(suggestFor([{ id: 'm', name: 'Milk', defaultUnit: 'L', minQty: 2, inventory: [{ id: 'l', qty: 1, consumedQty: 0, unit: 'L', expiryAt: d(1) }] }], { now }));
    expect(dg?.counts).toEqual({ expiring: 1, low: 1, runout: 0 });
    expect(dg?.body).toContain('Milk');
  });
  it('returns null when nothing to report', () => expect(buildDigest([])).toBeNull());
});
