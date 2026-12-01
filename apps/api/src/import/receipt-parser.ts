/**
 * Local receipt-line parser. Used when the FastAPI ingest service is unavailable,
 * and for plain-text receipts. Mirrors apps/ingest/parser.py.
 *
 *   "Amul Milk 1L 64.00"         → { name: "Amul Milk", qty: 1, unit: "L",  price: 64 }
 *   "Tomato 1 kg Rs 32"          → { name: "Tomato",    qty: 1, unit: "KG", price: 32 }
 *   "Parle-G x2 20.00"           → { name: "Parle-G",   qty: 2, unit: "PIECE", price: 20 }
 */
import { UnitName, parseUnit } from '../common/units';

export interface ParsedLine { name: string; qty: number; unit: UnitName; price: number; category?: string }

const SKIP = /^(total|sub ?total|grand total|tax|gst|cgst|sgst|cash|change|card|upi|thank|invoice|bill|date|time|qty|item)/i;
const LINE = /^(?<name>.+?)\s+(?:x\s*)?(?<qty>\d+(?:\.\d+)?)\s*(?<unit>kgs?|kilo|gms?|g|grams?|ltrs?|litres?|liters?|l|mls?|pcs?|pieces?|nos|packs?|pkts?|pkg)?\s+(?:rs\.?|inr|₹)?\s*(?<price>\d+(?:[.,]\d{1,2})?)\s*$/i;

export function parseReceiptText(text: string): ParsedLine[] {
  const out: ParsedLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line || SKIP.test(line)) continue;
    const m = LINE.exec(line);
    if (!m?.groups) continue;
    const name = m.groups.name.replace(/[-–:]+$/, '').trim();
    if (!/[a-z]/i.test(name)) continue;
    out.push({
      name,
      qty: Number(m.groups.qty),
      unit: parseUnit(m.groups.unit, 'PIECE'),
      price: Number(m.groups.price.replace(',', '.')),
      category: guessCategory(name),
    });
  }
  return out;
}

const CATS: [RegExp, string][] = [
  [/milk|curd|dahi|paneer|cheese|butter|ghee|yogurt|cream/i, 'Dairy'],
  [/tomato|onion|potato|spinach|palak|carrot|capsicum|cucumber|coriander|ginger|garlic|chilli|veg/i, 'Vegetables'],
  [/apple|banana|mango|orange|grape|papaya|lemon|fruit/i, 'Fruits'],
  [/bread|bun|pav|cake|rusk/i, 'Bakery'],
  [/rice|atta|flour|maida|sooji|rava|poha|oats|sugar|salt/i, 'Staples'],
  [/dal|toor|moong|chana|rajma|urad|masoor|lentil/i, 'Pulses'],
  [/turmeric|haldi|masala|jeera|cumin|pepper|chilli powder|garam/i, 'Spices'],
  [/oil|sunflower|mustard/i, 'Oils'],
  [/biscuit|parle|chips|namkeen|maggi|noodle|chocolate|cookie/i, 'Snacks'],
  [/tea|coffee|juice|cola|water/i, 'Beverages'],
  [/egg/i, 'Dairy'],
  [/soap|detergent|surf|vim|shampoo|toothpaste/i, 'Household'],
];

export function guessCategory(name: string): string {
  return CATS.find(([re]) => re.test(name))?.[1] ?? 'Other';
}
