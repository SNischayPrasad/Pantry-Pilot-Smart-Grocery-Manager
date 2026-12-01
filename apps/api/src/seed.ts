/**
 * Demo seed: the "Sharma Family" household with three members, ~25 items,
 * lots with realistic expiries, 30 days of usage, 6 months of prices,
 * five recipes and a partly-filled grocery list.
 *
 * Demo logins (all password `demo1234`):
 *   priya@demo.pantrypilot.app (owner) · arjun@demo.pantrypilot.app · meera@demo.pantrypilot.app
 */
import { PrismaClient, Unit } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { runDigest } from './jobs/digest';

const prisma = new PrismaClient();
const DAY = 86_400_000;
const days = (n: number) => new Date(Date.now() + n * DAY);
// Deterministic pseudo-random so screenshots are reproducible.
let s = 42; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);

type Seed = { name: string; unit: Unit; cat: string; aisle?: string; min: number; barcode?: string; store?: string;
  lots: { qty: number; unit?: Unit; exp: number | null; bought: number; used?: number }[]; price: number; usePerDay?: number };

const ITEMS: Seed[] = [
  { name: 'Amul Taaza Milk', unit: 'L', cat: 'Dairy', min: 2, barcode: '8901262010015', store: 'BigBasket', price: 56, usePerDay: 0.9, lots: [{ qty: 2, exp: 1, bought: -2, used: 1.2 }, { qty: 1, exp: 4, bought: 0 }] },
  { name: 'Paneer', unit: 'G', cat: 'Dairy', min: 200, store: 'DMart', price: 95, usePerDay: 25, lots: [{ qty: 400, exp: 2, bought: -3, used: 150 }] },
  { name: 'Curd', unit: 'G', cat: 'Dairy', min: 400, store: 'BigBasket', price: 48, usePerDay: 120, lots: [{ qty: 400, exp: 0, bought: -4, used: 250 }] },
  { name: 'Eggs', unit: 'PIECE', cat: 'Dairy', min: 6, store: 'DMart', price: 84, usePerDay: 1.6, lots: [{ qty: 12, exp: 9, bought: -2, used: 4 }] },
  { name: 'Butter', unit: 'G', cat: 'Dairy', min: 100, store: 'DMart', price: 58, usePerDay: 8, lots: [{ qty: 500, exp: 40, bought: -10, used: 180 }] },
  { name: 'Tomato', unit: 'KG', cat: 'Vegetables', min: 0.5, store: 'Local Mandi', price: 32, usePerDay: 0.12, lots: [{ qty: 1, exp: 3, bought: -3, used: 0.4 }] },
  { name: 'Onion', unit: 'KG', cat: 'Vegetables', min: 1, store: 'Local Mandi', price: 38, usePerDay: 0.15, lots: [{ qty: 2, exp: 18, bought: -6, used: 1.3 }] },
  { name: 'Potato', unit: 'KG', cat: 'Vegetables', min: 1, store: 'Local Mandi', price: 28, usePerDay: 0.1, lots: [{ qty: 2, exp: 20, bought: -5, used: 0.6 }] },
  { name: 'Spinach', unit: 'G', cat: 'Vegetables', min: 250, store: 'Local Mandi', price: 30, lots: [{ qty: 250, exp: -1, bought: -5 }] },
  { name: 'Coriander', unit: 'G', cat: 'Vegetables', min: 50, store: 'Local Mandi', price: 10, lots: [{ qty: 100, exp: 2, bought: -2, used: 30 }] },
  { name: 'Green Chilli', unit: 'G', cat: 'Vegetables', min: 50, store: 'Local Mandi', price: 8, lots: [{ qty: 100, exp: 6, bought: -2, used: 20 }] },
  { name: 'Banana', unit: 'PIECE', cat: 'Fruits', min: 4, store: 'Local Mandi', price: 60, usePerDay: 1.5, lots: [{ qty: 12, exp: 2, bought: -3, used: 8 }] },
  { name: 'Apple', unit: 'PIECE', cat: 'Fruits', min: 3, store: 'BigBasket', price: 180, lots: [{ qty: 6, exp: 12, bought: -2, used: 1 }] },
  { name: 'Brown Bread', unit: 'PACK', cat: 'Bakery', min: 1, store: 'BigBasket', price: 50, usePerDay: 0.25, lots: [{ qty: 1, exp: 1, bought: -3, used: 0.6 }] },
  { name: 'Basmati Rice', unit: 'KG', cat: 'Staples', min: 2, store: 'DMart', price: 145, usePerDay: 0.2, lots: [{ qty: 5, exp: 240, bought: -20, used: 3.6 }] },
  { name: 'Aashirvaad Atta', unit: 'KG', cat: 'Staples', min: 2, barcode: '8901725181109', store: 'DMart', price: 290, usePerDay: 0.3, lots: [{ qty: 5, exp: 75, bought: -12, used: 3.8 }] },
  { name: 'Poha', unit: 'G', cat: 'Staples', min: 250, store: 'DMart', price: 42, lots: [{ qty: 500, exp: 120, bought: -15, used: 150 }] },
  { name: 'Sugar', unit: 'KG', cat: 'Staples', min: 0.5, store: 'DMart', price: 46, usePerDay: 0.03, lots: [{ qty: 1, exp: 365, bought: -25, used: 0.4 }] },
  { name: 'Tata Salt', unit: 'KG', cat: 'Staples', min: 0.5, barcode: '8906002090017', store: 'DMart', price: 28, lots: [{ qty: 1, exp: null, bought: -30, used: 0.3 }] },
  { name: 'Toor Dal', unit: 'KG', cat: 'Pulses', min: 1, store: 'DMart', price: 165, usePerDay: 0.08, lots: [{ qty: 1, exp: 200, bought: -14, used: 0.85 }] },
  { name: 'Turmeric', unit: 'G', cat: 'Spices', min: 50, store: 'DMart', price: 35, lots: [{ qty: 100, exp: 300, bought: -40, used: 30 }] },
  { name: 'Garam Masala', unit: 'G', cat: 'Spices', min: 30, store: 'DMart', price: 72, lots: [{ qty: 100, exp: 210, bought: -40, used: 55 }] },
  { name: 'Sunflower Oil', unit: 'L', cat: 'Oils', min: 1, store: 'DMart', price: 155, usePerDay: 0.05, lots: [{ qty: 1, exp: 180, bought: -18, used: 0.75 }] },
  { name: 'Parle-G', unit: 'PACK', cat: 'Snacks', min: 2, barcode: '8901063010017', store: 'Kirana', price: 10, lots: [{ qty: 4, exp: 60, bought: -8, used: 3 }] },
  { name: 'Maggi Noodles', unit: 'PACK', cat: 'Snacks', min: 2, barcode: '8901058851298', store: 'Kirana', price: 14, lots: [{ qty: 6, exp: 150, bought: -9, used: 2 }] },
  { name: 'Tea Leaves', unit: 'G', cat: 'Beverages', min: 100, store: 'DMart', price: 140, usePerDay: 9, lots: [{ qty: 250, exp: 200, bought: -20, used: 190 }] },
  { name: 'Dishwash Liquid', unit: 'ML', cat: 'Household', min: 200, store: 'DMart', price: 99, lots: [{ qty: 500, exp: null, bought: -25, used: 120 }] },
];

const RECIPES = [
  { title: 'Paneer Butter Masala', servings: 4, steps: '1. Sauté onion, tomato, ginger-garlic in butter.\n2. Blend to a smooth gravy.\n3. Add garam masala, cream and paneer cubes.\n4. Simmer 5 min, finish with kasuri methi.',
    ing: [['Paneer', 250, 'G'], ['Tomato', 0.4, 'KG'], ['Onion', 0.2, 'KG'], ['Butter', 40, 'G'], ['Garam Masala', 10, 'G'], ['Fresh Cream', 100, 'ML']] },
  { title: 'Kanda Poha', servings: 2, steps: '1. Rinse poha and drain.\n2. Temper mustard seeds, curry leaves, green chilli.\n3. Add onion, turmeric, salt; then poha.\n4. Garnish with coriander and lemon.',
    ing: [['Poha', 200, 'G'], ['Onion', 0.1, 'KG'], ['Green Chilli', 10, 'G'], ['Turmeric', 3, 'G'], ['Coriander', 15, 'G'], ['Lemon', 1, 'PIECE']] },
  { title: 'Dal Tadka', servings: 4, steps: '1. Pressure-cook toor dal with turmeric.\n2. Tadka: ghee, jeera, garlic, chilli, tomato.\n3. Pour over dal and simmer.',
    ing: [['Toor Dal', 0.25, 'KG'], ['Tomato', 0.15, 'KG'], ['Onion', 0.1, 'KG'], ['Turmeric', 3, 'G'], ['Ghee', 30, 'G']] },
  { title: 'Masala Chai', servings: 2, steps: '1. Boil water with ginger and cardamom.\n2. Add tea leaves, then milk and sugar.\n3. Simmer and strain.',
    ing: [['Tea Leaves', 10, 'G'], ['Amul Taaza Milk', 0.3, 'L'], ['Sugar', 0.02, 'KG'], ['Ginger', 10, 'G']] },
  { title: 'Palak Paneer', servings: 3, steps: '1. Blanch and purée spinach.\n2. Sauté onion, tomato, spices.\n3. Add purée and paneer; simmer.',
    ing: [['Spinach', 500, 'G'], ['Paneer', 200, 'G'], ['Onion', 0.1, 'KG'], ['Tomato', 0.1, 'KG'], ['Garam Masala', 5, 'G']] },
];

async function main() {
  console.log('Resetting demo data…');
  await prisma.user.deleteMany({ where: { email: { endsWith: '@demo.pantrypilot.app' } } });
  await prisma.household.deleteMany({ where: { name: 'Sharma Family' } });

  const password = await bcrypt.hash('demo1234', 10);
  const [priya, arjun, meera] = await Promise.all([
    prisma.user.create({ data: { email: 'priya@demo.pantrypilot.app', name: 'Priya', password } }),
    prisma.user.create({ data: { email: 'arjun@demo.pantrypilot.app', name: 'Arjun', password } }),
    prisma.user.create({ data: { email: 'meera@demo.pantrypilot.app', name: 'Meera', password } }),
  ]);
  const hh = await prisma.household.create({
    data: {
      name: 'Sharma Family',
      members: { create: [{ userId: priya.id, role: 'OWNER' }, { userId: arjun.id }, { userId: meera.id }] },
      lists: { create: { title: 'Main List' } },
    },
    include: { lists: true },
  });

  const ids = new Map<string, string>();
  for (const it of ITEMS) {
    const item = await prisma.item.create({
      data: { householdId: hh.id, name: it.name, defaultUnit: it.unit, category: it.cat, preferredAisle: it.aisle ?? it.cat, minQty: it.min, barcode: it.barcode, preferredStore: it.store },
    });
    ids.set(it.name, item.id);
    for (const l of it.lots) {
      await prisma.inventoryLot.create({
        data: { itemId: item.id, qty: l.qty, unit: l.unit ?? it.unit, consumedQty: l.used ?? 0, boughtAt: days(l.bought), expiryAt: l.exp === null ? null : days(l.exp), notes: it.store },
      });
    }
    // 30 days of usage events so the restock predictor has a rate.
    if (it.usePerDay) {
      const ev = [];
      for (let d = 29; d >= 0; d--) if (rnd() < 0.8) ev.push({ itemId: item.id, qty: +(it.usePerDay * (0.6 + rnd() * 0.8) / 0.8).toFixed(3), at: days(-d) });
      await prisma.usageEvent.createMany({ data: ev });
    }
    // ~6 months of prices with mild inflation + noise, across 1–2 stores.
    const stores = [it.store ?? 'DMart', it.store === 'DMart' ? 'BigBasket' : 'DMart'];
    const ph = [];
    for (let m = 5; m >= 0; m--) {
      const n = 1 + Math.floor(rnd() * 2);
      for (let k = 0; k < n; k++) {
        const drift = 1 + (5 - m) * 0.012 + (rnd() - 0.5) * 0.08;
        ph.push({ itemId: item.id, price: Math.round(it.price * drift), store: stores[Math.floor(rnd() * 2)], recordedAt: new Date(Date.now() - (m * 30 + Math.floor(rnd() * 25) + 1) * DAY) });
      }
    }
    await prisma.priceHistory.createMany({ data: ph });
  }

  for (const r of RECIPES) {
    await prisma.recipe.create({
      data: {
        householdId: hh.id, title: r.title, stepsMd: r.steps, servings: r.servings,
        ingredients: { create: r.ing.map(([name, qty, unit]) => ({ name: name as string, qty: qty as number, unit: unit as Unit, itemId: ids.get(name as string) ?? null })) },
      },
    });
  }

  const list = hh.lists[0];
  const entries: { item?: string; text?: string; qty?: number; unit?: Unit; source: string; by: string; checked?: boolean }[] = [
    { item: 'Curd', qty: 400, unit: 'G', source: 'lowstock', by: 'Priya' },
    { item: 'Spinach', qty: 500, unit: 'G', source: 'recipe', by: 'Priya' },
    { item: 'Brown Bread', qty: 1, unit: 'PACK', source: 'usage', by: 'Arjun' },
    { item: 'Banana', qty: 6, unit: 'PIECE', source: 'manual', by: 'Meera', checked: true },
    { text: 'Fresh Cream', qty: 200, unit: 'ML', source: 'recipe', by: 'Priya' },
    { text: 'Lemon', qty: 4, unit: 'PIECE', source: 'manual', by: 'Meera' },
    { item: 'Tea Leaves', qty: 250, unit: 'G', source: 'usage', by: 'Arjun' },
    { item: 'Dishwash Liquid', qty: 500, unit: 'ML', source: 'manual', by: 'Priya', checked: true },
  ];
  for (const e of entries) {
    await prisma.groceryEntry.create({
      data: { listId: list.id, itemId: e.item ? ids.get(e.item) : null, customText: e.text ?? null, qty: e.qty, unit: e.unit, source: e.source, addedBy: e.by, checked: e.checked ?? false },
    });
  }

  await runDigest(prisma, hh.id);
  console.log(`Seeded household "${hh.name}" with ${ITEMS.length} items, ${RECIPES.length} recipes, ${entries.length} list entries.`);
  console.log('Login: priya@demo.pantrypilot.app / demo1234');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
