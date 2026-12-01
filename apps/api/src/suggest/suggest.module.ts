import { Body, Controller, Get, Injectable, Module, Post, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { UnitName } from '../common/units';
import { ListModule, ListService } from '../list/list.module';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';
import { Suggestion, suggestFor } from './engine';

@Injectable()
export class SuggestService {
  constructor(private prisma: PrismaService, private list: ListService) {}

  async compute(householdId: string, opts: { expiryDays?: number } = {}): Promise<Suggestion[]> {
    const items = await this.prisma.item.findMany({
      where: { householdId },
      include: { inventory: true, usage: { where: { at: { gte: new Date(Date.now() - 30 * 86_400_000) } } } },
    });
    const all = suggestFor(items.map((i) => ({ ...i, defaultUnit: i.defaultUnit as UnitName, inventory: i.inventory.map((l) => ({ ...l, unit: l.unit as UnitName })) })), opts);
    // Hide restock suggestions for items that are already open on the list.
    const list = await this.list.mainList(householdId);
    const open = await this.prisma.groceryEntry.findMany({ where: { listId: list.id, checked: false, itemId: { not: null } }, select: { itemId: true } });
    const onList = new Set(open.map((o) => o.itemId));
    return all.map((s) => ({ ...s, onList: onList.has(s.itemId) } as Suggestion & { onList: boolean }));
  }

  /** Push all restock (lowstock + usage) suggestions onto the main list. */
  async apply(householdId: string, by?: string) {
    const s = (await this.compute(householdId)) as (Suggestion & { onList: boolean })[];
    const list = await this.list.mainList(householdId);
    let added = 0;
    for (const x of s) {
      if (x.reason === 'expiry' || x.onList) continue;
      await this.list.addEntry(list.id, { itemId: x.itemId, qty: x.qty, unit: x.unit, source: x.reason }, by);
      added++;
    }
    return { added };
  }
}

@Controller('suggestions')
@UseGuards(JwtGuard)
export class SuggestController {
  constructor(private svc: SuggestService, private access: AccessService) {}

  @Get()
  async get(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) {
    await this.access.assertMember(u.sub, hh);
    return this.svc.compute(hh);
  }

  @Post('apply')
  async apply(@CurrentUser() u: JwtUser, @Body() dto: { householdId: string }) {
    await this.access.assertMember(u.sub, dto.householdId);
    return this.svc.apply(dto.householdId, u.name ?? u.email);
  }
}

@Module({ imports: [ListModule], controllers: [SuggestController], providers: [SuggestService], exports: [SuggestService] })
export class SuggestModule {}
