/**
 * Unit handling. Every unit maps to a dimension and a factor relative to the
 * dimension's base unit (grams, millilitres, pieces). G and GRAM are aliases.
 */
export type UnitName = 'PIECE' | 'G' | 'GRAM' | 'KG' | 'ML' | 'L' | 'TBSP' | 'TSP' | 'PACK';
export const UNITS: UnitName[] = ['PIECE', 'G', 'GRAM', 'KG', 'ML', 'L', 'TBSP', 'TSP', 'PACK'];

type Dim = 'mass' | 'volume' | 'count' | 'pack';
const TABLE: Record<UnitName, { dim: Dim; factor: number }> = {
  G: { dim: 'mass', factor: 1 },
  GRAM: { dim: 'mass', factor: 1 },
  KG: { dim: 'mass', factor: 1000 },
  ML: { dim: 'volume', factor: 1 },
  L: { dim: 'volume', factor: 1000 },
  TBSP: { dim: 'volume', factor: 15 },
  TSP: { dim: 'volume', factor: 5 },
  PIECE: { dim: 'count', factor: 1 },
  PACK: { dim: 'pack', factor: 1 },
};

export function isUnit(u: unknown): u is UnitName {
  return typeof u === 'string' && (UNITS as string[]).includes(u);
}

/** Normalise loose user/OCR input ("kg", "litre", "pcs", "gm") to a Unit. */
export function parseUnit(raw: string | null | undefined, fallback: UnitName = 'PIECE'): UnitName {
  if (!raw) return fallback;
  const s = raw.trim().toUpperCase().replace(/\.$/, '');
  if (isUnit(s)) return s;
  const map: Record<string, UnitName> = {
    GM: 'G', GMS: 'G', GRAMS: 'G', KGS: 'KG', KILO: 'KG', LTR: 'L', LITRE: 'L', LITER: 'L', LITRES: 'L',
    MLS: 'ML', PC: 'PIECE', PCS: 'PIECE', PIECES: 'PIECE', NOS: 'PIECE', EA: 'PIECE', PKT: 'PACK',
    PACKS: 'PACK', PKG: 'PACK', TABLESPOON: 'TBSP', TEASPOON: 'TSP',
  };
  return map[s] ?? fallback;
}

export function compatible(a: UnitName, b: UnitName): boolean {
  return TABLE[a].dim === TABLE[b].dim;
}

/** Convert qty from one unit to another. Returns null if dimensions differ. */
export function convert(qty: number, from: UnitName, to: UnitName): number | null {
  if (from === to) return qty;
  if (!compatible(from, to)) return null;
  return (qty * TABLE[from].factor) / TABLE[to].factor;
}

/** Convert, falling back to the raw qty if units are incompatible (best effort). */
export function convertLoose(qty: number, from: UnitName, to: UnitName): number {
  return convert(qty, from, to) ?? qty;
}

export function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
