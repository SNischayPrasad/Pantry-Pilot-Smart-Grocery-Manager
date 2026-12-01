import { z } from 'zod';
import { UNITS } from './units';

export const unit = z.enum(UNITS as [string, ...string[]]);

export const registerSchema = z.object({
  email: z.string().email().transform((s) => s.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1).max(80).optional(),
});
export const loginSchema = z.object({
  email: z.string().email().transform((s) => s.toLowerCase()),
  password: z.string().min(1),
});

export const householdSchema = z.object({ name: z.string().min(1).max(80) });
export const inviteSchema = z.object({ email: z.string().email().transform((s) => s.toLowerCase()) });

export const itemSchema = z.object({
  householdId: z.string().min(1),
  name: z.string().min(1).max(120),
  defaultUnit: unit,
  barcode: z.string().max(32).optional().nullable(),
  category: z.string().max(60).optional().nullable(),
  preferredAisle: z.string().max(60).optional().nullable(),
  preferredStore: z.string().max(80).optional().nullable(),
  minQty: z.number().min(0).optional(),
});
export const itemPatchSchema = itemSchema.omit({ householdId: true }).partial();

export const lotSchema = z.object({
  itemId: z.string().min(1),
  qty: z.number().positive(),
  unit: unit,
  expiryAt: z.string().datetime({ offset: true }).or(z.string().date()).optional().nullable(),
  notes: z.string().max(200).optional().nullable(),
  price: z.number().min(0).optional(),
  store: z.string().max(80).optional(),
});
export const consumeSchema = z.object({ lotId: z.string().min(1), qty: z.number().positive() });
export const consumeItemSchema = z.object({ itemId: z.string().min(1), qty: z.number().positive() });

export const entrySchema = z.object({
  itemId: z.string().optional().nullable(),
  customText: z.string().max(120).optional().nullable(),
  qty: z.number().positive().optional().nullable(),
  unit: unit.optional().nullable(),
  neededBy: z.string().optional().nullable(),
  source: z.enum(['suggestion', 'recipe', 'manual', 'lowstock', 'expiry', 'usage']).optional(),
}).refine((v) => v.itemId || v.customText, { message: 'itemId or customText required' });
export const checkSchema = z.object({ checked: z.boolean() });

export const recipeSchema = z.object({
  householdId: z.string().min(1),
  title: z.string().min(1).max(120),
  stepsMd: z.string().max(10000).default(''),
  servings: z.number().int().positive().max(100).optional(),
  ingredients: z.array(z.object({
    itemId: z.string().optional().nullable(),
    name: z.string().min(1).max(120),
    qty: z.number().positive(),
    unit: unit,
  })).max(60),
});

export const priceSchema = z.object({
  itemId: z.string().min(1),
  price: z.number().min(0),
  store: z.string().max(80).optional(),
  currency: z.string().length(3).optional(),
});

export const importItemsSchema = z.object({
  householdId: z.string().min(1),
  store: z.string().max(80).optional(),
  items: z.array(z.object({
    name: z.string().min(1).max(120),
    qty: z.number().positive(),
    unit: z.string(),
    price: z.number().min(0).optional(),
    category: z.string().optional(),
    expiryDays: z.number().int().min(0).max(3650).optional(),
  })).min(1).max(200),
});
