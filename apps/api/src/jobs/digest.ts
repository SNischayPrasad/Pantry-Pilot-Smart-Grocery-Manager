import { PrismaClient } from '@prisma/client';
import { UnitName } from '../common/units';
import { Suggestion, suggestFor } from '../suggest/engine';

/** Turns suggestions into a human digest. Pure — unit tested. */
export function buildDigest(s: Suggestion[]) {
  const expiring = s.filter((x) => x.reason === 'expiry');
  const low = s.filter((x) => x.reason === 'lowstock');
  const runout = s.filter((x) => x.reason === 'usage');
  if (!s.length) return null;
  const parts: string[] = [];
  if (expiring.length) parts.push(`Use soon: ${expiring.slice(0, 4).map((x) => `${x.itemName} (${x.daysLeft! < 0 ? 'expired' : `${x.daysLeft}d`})`).join(', ')}`);
  if (low.length) parts.push(`Low stock: ${low.slice(0, 4).map((x) => x.itemName).join(', ')}`);
  if (runout.length) parts.push(`Running out: ${runout.slice(0, 4).map((x) => `${x.itemName} ~${x.daysLeft}d`).join(', ')}`);
  return {
    title: `Daily digest · ${expiring.length} expiring, ${low.length + runout.length} to restock`,
    body: parts.join('\n'),
    counts: { expiring: expiring.length, low: low.length, runout: runout.length },
  };
}

/** Computes and stores today's digest for one household. Shared by BullMQ worker and fallback scheduler. */
export async function runDigest(prisma: PrismaClient, householdId: string) {
  const items = await prisma.item.findMany({
    where: { householdId },
    include: { inventory: true, usage: { where: { at: { gte: new Date(Date.now() - 30 * 86_400_000) } } } },
  });
  const s = suggestFor(items.map((i) => ({ ...i, defaultUnit: i.defaultUnit as UnitName, inventory: i.inventory.map((l) => ({ ...l, unit: l.unit as UnitName })) })));
  const d = buildDigest(s);
  if (!d) return null;
  // Email/push delivery is stubbed: the notification row is what the PWA shows.
  return prisma.notification.create({ data: { householdId, kind: 'digest', title: d.title, body: d.body } });
}
