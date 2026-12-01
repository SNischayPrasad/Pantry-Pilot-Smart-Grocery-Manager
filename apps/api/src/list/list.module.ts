import { Body, Controller, Delete, Get, Injectable, Module, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { ZodPipe } from '../common/zod.pipe';
import { checkSchema, entrySchema } from '../common/schemas';
import { UnitName, convert, round } from '../common/units';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';

/** Walking order through a typical Indian supermarket — used to sort aisle groups. */
export const AISLE_ORDER = ['Produce', 'Fruits', 'Vegetables', 'Dairy', 'Bakery', 'Staples', 'Grains', 'Pulses', 'Spices', 'Oils', 'Snacks', 'Beverages', 'Frozen', 'Household', 'Personal Care', 'Other'];

export function aisleOf(e: { item?: { preferredAisle: string | null; category: string | null } | null }) {
  return e.item?.preferredAisle || e.item?.category || 'Other';
}
export function aisleRank(a: string) {
  const i = AISLE_ORDER.findIndex((x) => x.toLowerCase() === a.toLowerCase());
  return i === -1 ? AISLE_ORDER.length - 1 : i;
}

type AddDto = { itemId?: string | null; customText?: string | null; qty?: number | null; unit?: string | null; source?: string; neededBy?: string | null };

@Injectable()
export class ListService {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  /** Each household has a "Main List"; created lazily. */
  async mainList(householdId: string) {
    const l = await this.prisma.groceryList.findFirst({ where: { householdId }, orderBy: { createdAt: 'asc' } });
    return l ?? this.prisma.groceryList.create({ data: { householdId, title: 'Main List' } });
  }

  async current(userId: string, householdId: string) {
    await this.access.assertMember(userId, householdId);
    const list = await this.mainList(householdId);
    const entries = await this.prisma.groceryEntry.findMany({
      where: { listId: list.id },
      include: { item: { select: { id: true, name: true, category: true, preferredAisle: true, preferredStore: true, defaultUnit: true, prices: { orderBy: { recordedAt: 'desc' }, take: 1 }, inventory: { orderBy: { boughtAt: 'desc' }, take: 1, select: { qty: true, unit: true } } } } },
      orderBy: [{ checked: 'asc' }, { createdAt: 'asc' }],
    });
    const shaped = entries.map((e) => {
      const lastPrice = e.item?.prices[0]?.price ?? null;
      let estCost: number | null = null;
      if (lastPrice !== null && e.item) {
        // Prices are recorded per purchase, so scale by the last purchased lot size.
        const lastLot = e.item.inventory[0];
        const du = e.item.defaultUnit as UnitName;
        const want = e.qty ? convert(e.qty, (e.unit ?? du) as UnitName, du) : null;
        const pack = lastLot ? convert(lastLot.qty, lastLot.unit as UnitName, du) : null;
        estCost = round(want && pack ? lastPrice * (want / pack) : lastPrice, 0);
      }
      const { prices, inventory, ...item } = e.item ?? ({ prices: [], inventory: [] } as any);
      return { ...e, item: e.item ? item : null, aisle: aisleOf(e), lastPrice, estCost };
    });
    const groups = new Map<string, typeof shaped>();
    for (const e of shaped) groups.set(e.aisle, [...(groups.get(e.aisle) ?? []), e]);
    const aisles = [...groups.entries()]
      .sort(([a], [b]) => aisleRank(a) - aisleRank(b) || a.localeCompare(b))
      .map(([aisle, entries]) => ({ aisle, entries }));
    const version = entries.reduce((m, e) => Math.max(m, e.updatedAt.getTime()), list.createdAt.getTime());
    return {
      id: list.id, title: list.title, householdId, version: `${entries.length}-${version}`,
      entries: shaped, aisles,
      totals: {
        open: shaped.filter((e) => !e.checked).length,
        done: shaped.filter((e) => e.checked).length,
        estCost: round(shaped.filter((e) => !e.checked).reduce((a, e) => a + (e.estCost ?? 0), 0), 2),
      },
    };
  }

  /** Adds an entry; if the same catalog item is already open on the list, its qty is merged. */
  async addEntry(listId: string, dto: AddDto, addedBy?: string) {
    if (dto.itemId) {
      const open = await this.prisma.groceryEntry.findFirst({ where: { listId, itemId: dto.itemId, checked: false } });
      if (open) {
        const merged = open.qty && dto.qty && (!dto.unit || dto.unit === open.unit) ? open.qty + dto.qty : open.qty ?? dto.qty;
        return this.prisma.groceryEntry.update({ where: { id: open.id }, data: { qty: merged ?? null } });
      }
    }
    return this.prisma.groceryEntry.create({
      data: {
        listId, itemId: dto.itemId ?? null, customText: dto.customText ?? null, qty: dto.qty ?? null,
        unit: (dto.unit as UnitName) ?? null, source: dto.source ?? 'manual', addedBy: addedBy ?? null,
        neededBy: dto.neededBy ? new Date(dto.neededBy) : null,
      },
    });
  }

  async add(userId: string, listId: string, dto: AddDto, by?: string) {
    await this.access.list(userId, listId);
    return this.addEntry(listId, dto, by);
  }

  async toggle(userId: string, id: string, checked: boolean) {
    await this.access.entry(userId, id);
    return this.prisma.groceryEntry.update({ where: { id }, data: { checked } });
  }

  async update(userId: string, id: string, dto: { qty?: number | null; unit?: string | null }) {
    await this.access.entry(userId, id);
    return this.prisma.groceryEntry.update({ where: { id }, data: { qty: dto.qty ?? null, unit: (dto.unit as UnitName) ?? undefined } });
  }

  async remove(userId: string, id: string) {
    await this.access.entry(userId, id);
    await this.prisma.groceryEntry.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * "Done shopping": checked catalog entries become new inventory lots
   * (with a default shelf life per category), then all checked entries are cleared.
   */
  async checkout(userId: string, listId: string) {
    await this.access.list(userId, listId);
    const checked = await this.prisma.groceryEntry.findMany({ where: { listId, checked: true }, include: { item: true } });
    let stocked = 0;
    for (const e of checked) {
      if (!e.item) continue;
      const days = SHELF_LIFE[e.item.category ?? ''] ?? null;
      await this.prisma.inventoryLot.create({
        data: {
          itemId: e.item.id, qty: e.qty ?? 1, unit: (e.unit ?? e.item.defaultUnit) as UnitName,
          expiryAt: days ? new Date(Date.now() + days * 86_400_000) : null, notes: 'From grocery list',
        },
      });
      stocked++;
    }
    await this.prisma.groceryEntry.deleteMany({ where: { listId, checked: true } });
    return { cleared: checked.length, stocked };
  }
}

export const SHELF_LIFE: Record<string, number> = {
  Dairy: 5, Produce: 6, Vegetables: 6, Fruits: 7, Bakery: 4, Meat: 2, Frozen: 60,
  Staples: 180, Grains: 180, Pulses: 240, Spices: 365, Oils: 270, Snacks: 90, Beverages: 120,
};

@Controller('list')
@UseGuards(JwtGuard)
export class ListController {
  constructor(private svc: ListService) {}

  @Get('current')
  current(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) { return this.svc.current(u.sub, hh); }

  @Post(':listId/add')
  addToList(@CurrentUser() u: JwtUser, @Param('listId') listId: string, @Body(new ZodPipe(entrySchema)) dto: z.infer<typeof entrySchema>) {
    return this.svc.add(u.sub, listId, dto, u.name ?? u.email);
  }

  @Post(':listId/checkout')
  checkout(@CurrentUser() u: JwtUser, @Param('listId') listId: string) { return this.svc.checkout(u.sub, listId); }

  @Patch('entry/:id/check')
  toggle(@CurrentUser() u: JwtUser, @Param('id') id: string, @Body(new ZodPipe(checkSchema)) dto: z.infer<typeof checkSchema>) {
    return this.svc.toggle(u.sub, id, dto.checked);
  }

  @Patch('entry/:id')
  update(@CurrentUser() u: JwtUser, @Param('id') id: string, @Body() dto: { qty?: number; unit?: string }) {
    return this.svc.update(u.sub, id, dto);
  }

  @Delete('entry/:id')
  remove(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.remove(u.sub, id); }
}

@Module({ controllers: [ListController], providers: [ListService], exports: [ListService] })
export class ListModule {}
