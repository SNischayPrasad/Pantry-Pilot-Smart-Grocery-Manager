/**
 * Pure suggestion logic — no database access, so it is unit-tested directly.
 *
 *  - lowstock : remaining stock (all lots, unit-converted) < item.minQty
 *  - usage    : inferred daily consumption predicts the item runs out within `runoutDays`
 *  - expiry   : a lot with stock left expires within `expiryDays` (or already has)
 */
import { UnitName, convertLoose, round } from '../common/units';

export interface LotLike { id: string; qty: number; consumedQty: number; unit: UnitName; expiryAt: Date | null; boughtAt?: Date }
export interface UsageLike { qty: number; at: Date }
export interface ItemLike {
  id: string; name: string; defaultUnit: UnitName; minQty: number;
  category?: string | null; preferredAisle?: string | null;
  inventory: LotLike[]; usage?: UsageLike[];
}

export type Reason = 'lowstock' | 'expiry' | 'usage';
export interface Suggestion {
  itemId: string; itemName: string; reason: Reason; qty?: number; unit?: UnitName;
  message: string; severity: 'high' | 'medium' | 'low'; lotId?: string; daysLeft?: number;
}

export interface EngineOptions { now?: Date; expiryDays?: number; runoutDays?: number; usageWindowDays?: number }

const DAY = 86_400_000;
const COUNTABLE: UnitName[] = ['PIECE', 'PACK'];
const LABEL: Record<UnitName, string> = { PIECE: 'pc', G: 'g', GRAM: 'g', KG: 'kg', ML: 'ml', L: 'L', TBSP: 'tbsp', TSP: 'tsp', PACK: 'pack' };
/** Whole numbers for countable units, one decimal otherwise. */
function buyQty(q: number, u: UnitName) { return COUNTABLE.includes(u) ? Math.ceil(q) : round(q, 1); }

export function remaining(lot: LotLike): number {
  return Math.max(0, lot.qty - lot.consumedQty);
}

/** Total stock of an item expressed in its default unit. */
export function stockOf(item: Pick<ItemLike, 'defaultUnit' | 'inventory'>): number {
  return round(item.inventory.reduce((a, l) => a + convertLoose(remaining(l), l.unit, item.defaultUnit), 0), 3);
}

/**
 * Average daily consumption over the window. The denominator is at least 7 days
 * so that a single burst of usage does not produce an absurd rate.
 */
export function usageRate(events: UsageLike[] = [], now = new Date(), windowDays = 30): number {
  const since = now.getTime() - windowDays * DAY;
  const recent = events.filter((e) => e.at.getTime() >= since);
  if (!recent.length) return 0;
  const first = Math.min(...recent.map((e) => e.at.getTime()));
  const spanDays = Math.max(7, (now.getTime() - first) / DAY);
  return recent.reduce((a, e) => a + e.qty, 0) / spanDays;
}

export function daysUntil(d: Date | null, now = new Date()): number | null {
  if (!d) return null;
  return Math.ceil((d.getTime() - now.getTime()) / DAY);
}

export function suggestFor(items: ItemLike[], opts: EngineOptions = {}): Suggestion[] {
  const now = opts.now ?? new Date();
  const expiryDays = opts.expiryDays ?? 3;
  const runoutDays = opts.runoutDays ?? 5;
  const out: Suggestion[] = [];

  for (const it of items) {
    const stock = stockOf(it);
    const rate = usageRate(it.usage, now, opts.usageWindowDays ?? 30);
    const low = stock < it.minQty;

    if (low) {
      const qty = Math.max(it.minQty, Math.ceil((it.minQty * 2 - stock) * 10) / 10);
      out.push({
        itemId: it.id, itemName: it.name, reason: 'lowstock', qty: buyQty(qty, it.defaultUnit), unit: it.defaultUnit,
        severity: stock <= 0 ? 'high' : 'medium',
        message: stock <= 0 ? 'Out of stock' : `Only ${round(stock, 1)} ${LABEL[it.defaultUnit]} left (min ${it.minQty})`,
      });
    } else if (rate > 0) {
      const days = stock / rate;
      if (days <= runoutDays) {
        // Buy roughly two weeks of consumption.
        const qty = Math.max(it.minQty, Math.ceil(rate * 14 * 10) / 10);
        out.push({
          itemId: it.id, itemName: it.name, reason: 'usage', qty: buyQty(qty, it.defaultUnit), unit: it.defaultUnit,
          severity: days <= 2 ? 'high' : 'low', daysLeft: Math.floor(days),
          message: `Using ~${round(rate, 1)} ${LABEL[it.defaultUnit]}/day — runs out in ~${Math.max(0, Math.floor(days))}d`,
        });
      }
    }

    for (const lot of it.inventory) {
      if (remaining(lot) <= 0) continue;
      const dl = daysUntil(lot.expiryAt, now);
      if (dl === null || dl > expiryDays) continue;
      out.push({
        itemId: it.id, itemName: it.name, reason: 'expiry', lotId: lot.id, daysLeft: dl,
        severity: dl < 0 ? 'high' : dl <= 1 ? 'high' : 'medium',
        message: dl < 0
          ? `Expired ${-dl}d ago — consider a smaller pack next time`
          : dl === 0 ? 'Expires today — use it up' : `Expires in ${dl}d — consume soon`,
      });
    }
  }

  const rank = { high: 0, medium: 1, low: 2 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || (a.daysLeft ?? 99) - (b.daysLeft ?? 99));
}

/**
 * Given recipe ingredients and current stock, work out what is missing.
 * Ingredients matched to a catalog item are compared against that item's stock.
 */
export function missingIngredients(
  ingredients: { itemId: string | null; name: string; qty: number; unit: UnitName }[],
  stockByItem: Map<string, { stock: number; unit: UnitName }>,
  servingsFactor = 1,
) {
  return ingredients.flatMap((ing) => {
    const need = ing.qty * servingsFactor;
    if (!ing.itemId) return [{ ...ing, qty: round(need, 2), have: 0 }];
    const s = stockByItem.get(ing.itemId);
    if (!s) return [{ ...ing, qty: round(need, 2), have: 0 }];
    const haveInIngUnit = convertLoose(s.stock, s.unit, ing.unit);
    const short = need - haveInIngUnit;
    return short > 1e-9 ? [{ ...ing, qty: round(short, 2), have: round(haveInIngUnit, 2) }] : [];
  });
}
