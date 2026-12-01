import { Controller, Get, Module, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { UnitName, round } from '../common/units';
import { remaining, stockOf } from '../suggest/engine';
import { SuggestModule, SuggestService } from '../suggest/suggest.module';
import { PricesModule, PricesService } from '../prices/prices.module';
import { ListModule, ListService } from '../list/list.module';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';

/** Home-screen KPIs in one round trip. */
@Controller('dashboard')
@UseGuards(JwtGuard)
export class DashboardController {
  constructor(
    private prisma: PrismaService, private access: AccessService,
    private suggest: SuggestService, private prices: PricesService, private list: ListService,
  ) {}

  @Get()
  async get(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) {
    await this.access.assertMember(u.sub, hh);
    const [items, suggestions, spend, list, household, notifications] = await Promise.all([
      this.prisma.item.findMany({ where: { householdId: hh }, include: { inventory: true } }),
      this.suggest.compute(hh, { expiryDays: 5 }),
      this.prices.spend(hh, 6),
      this.list.mainList(hh),
      this.prisma.household.findUniqueOrThrow({ where: { id: hh }, include: { members: { include: { user: { select: { name: true, email: true } } } } } }),
      this.prisma.notification.findMany({ where: { householdId: hh }, orderBy: { createdAt: 'desc' }, take: 3 }),
    ]);
    const openEntries = await this.prisma.groceryEntry.count({ where: { listId: list.id, checked: false } });
    const now = Date.now();
    const lots = items.flatMap((i) => i.inventory.filter((l) => remaining(l as any) > 0).map((l) => ({ ...l, item: i })));
    const inStock = items.filter((i) => stockOf({ defaultUnit: i.defaultUnit as UnitName, inventory: i.inventory.map((l) => ({ ...l, unit: l.unit as UnitName })) }) > 0).length;
    const expiringSoon = lots.filter((l) => l.expiryAt && l.expiryAt.getTime() - now < 3 * 86_400_000 && l.expiryAt.getTime() >= now - 86_400_000);
    const expired = lots.filter((l) => l.expiryAt && l.expiryAt.getTime() < now - 0);
    // Rolling 30-day spend vs the previous 30 days.
    const recent = await this.prisma.priceHistory.findMany({ where: { item: { householdId: hh }, recordedAt: { gte: new Date(now - 60 * 86_400_000) } }, select: { price: true, recordedAt: true } });
    const thisMonth = recent.filter((p) => p.recordedAt.getTime() >= now - 30 * 86_400_000).reduce((a, p) => a + p.price, 0);
    const lastMonth = recent.filter((p) => p.recordedAt.getTime() < now - 30 * 86_400_000).reduce((a, p) => a + p.price, 0);
    const byCategory = new Map<string, number>();
    for (const i of items) if (i.inventory.some((l) => remaining(l as any) > 0)) byCategory.set(i.category ?? 'Other', (byCategory.get(i.category ?? 'Other') ?? 0) + 1);

    return {
      household: { id: household.id, name: household.name, members: household.members.map((m) => ({ name: m.user.name ?? m.user.email, role: m.role })) },
      kpis: {
        itemsTracked: items.length, inStock, lots: lots.length,
        expiringSoon: expiringSoon.length, expired: expired.length,
        lowStock: suggestions.filter((s) => s.reason === 'lowstock').length,
        runningOut: suggestions.filter((s) => s.reason === 'usage').length,
        listOpen: openEntries,
        spendThisMonth: round(thisMonth, 2), spendLastMonth: round(lastMonth, 2),
        spendChangePct: lastMonth ? round(((thisMonth - lastMonth) / lastMonth) * 100, 1) : 0,
      },
      // A balanced mix for the home screen: most urgent of each kind.
      suggestions: [
        ...suggestions.filter((s) => s.reason === 'expiry').slice(0, 3),
        ...suggestions.filter((s) => s.reason === 'lowstock').slice(0, 3),
        ...suggestions.filter((s) => s.reason === 'usage').slice(0, 2),
      ],
      spend,
      categories: [...byCategory.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      notifications,
    };
  }
}

@Module({ imports: [SuggestModule, PricesModule, ListModule], controllers: [DashboardController] })
export class DashboardModule {}
