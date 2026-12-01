import { BadRequestException, Body, Controller, Delete, Get, Injectable, Module, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { ZodPipe } from '../common/zod.pipe';
import { consumeItemSchema, consumeSchema, itemPatchSchema, itemSchema, lotSchema } from '../common/schemas';
import { UnitName, convertLoose, round } from '../common/units';
import { daysUntil, remaining, stockOf, usageRate } from '../suggest/engine';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';

const itemInclude = {
  inventory: { orderBy: [{ expiryAt: 'asc' }, { boughtAt: 'asc' }] },
  prices: { orderBy: { recordedAt: 'desc' }, take: 5 },
  usage: { where: { at: { gte: new Date(Date.now() - 30 * 86_400_000) } } },
} satisfies Prisma.ItemInclude;

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  async items(userId: string, householdId: string) {
    await this.access.assertMember(userId, householdId);
    const items = await this.prisma.item.findMany({ where: { householdId }, include: itemInclude, orderBy: { name: 'asc' } });
    return items.map((it) => this.present(it));
  }

  present(it: Prisma.ItemGetPayload<{ include: typeof itemInclude }>) {
    const lots = it.inventory.filter((l) => remaining(l as any) > 0);
    const stock = stockOf({ defaultUnit: it.defaultUnit as UnitName, inventory: lots as any });
    const rate = usageRate(it.usage, new Date());
    const nextExpiry = lots.map((l) => l.expiryAt).filter(Boolean).sort((a, b) => a!.getTime() - b!.getTime())[0] ?? null;
    const [p0, p1] = it.prices;
    return {
      id: it.id, name: it.name, barcode: it.barcode, defaultUnit: it.defaultUnit, category: it.category,
      preferredAisle: it.preferredAisle, preferredStore: it.preferredStore, minQty: it.minQty,
      stock, low: stock < it.minQty,
      dailyUsage: round(rate, 3),
      daysOfStock: rate > 0 ? Math.floor(stock / rate) : null,
      nextExpiry, daysToExpiry: daysUntil(nextExpiry),
      lastPrice: p0?.price ?? null,
      priceTrend: p0 && p1 ? (p0.price > p1.price ? 'up' : p0.price < p1.price ? 'down' : 'flat') : null,
      lots: lots.map((l) => ({ ...l, remaining: round(remaining(l as any), 3), daysLeft: daysUntil(l.expiryAt) })),
    };
  }

  async createItem(userId: string, dto: z.infer<typeof itemSchema>) {
    await this.access.assertMember(userId, dto.householdId);
    try {
      return await this.prisma.item.create({ data: { ...dto, defaultUnit: dto.defaultUnit as UnitName } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new BadRequestException('An item with that name already exists');
      }
      throw e;
    }
  }

  async updateItem(userId: string, id: string, dto: z.infer<typeof itemPatchSchema>) {
    await this.access.item(userId, id);
    return this.prisma.item.update({ where: { id }, data: { ...dto, defaultUnit: dto.defaultUnit as UnitName | undefined } });
  }

  async deleteItem(userId: string, id: string) {
    await this.access.item(userId, id);
    await this.prisma.item.delete({ where: { id } });
    return { ok: true };
  }

  async addLot(userId: string, dto: z.infer<typeof lotSchema>) {
    const item = await this.access.item(userId, dto.itemId);
    const lot = await this.prisma.inventoryLot.create({
      data: {
        itemId: dto.itemId, qty: dto.qty, unit: dto.unit as UnitName, notes: dto.notes ?? dto.store ?? null,
        expiryAt: dto.expiryAt ? new Date(dto.expiryAt) : null,
      },
    });
    if (dto.price !== undefined) {
      await this.prisma.priceHistory.create({ data: { itemId: item.id, price: dto.price, store: dto.store ?? item.preferredStore } });
    }
    return lot;
  }

  /** Consume from a specific lot. Clamped so consumedQty never exceeds qty. */
  async consume(userId: string, dto: z.infer<typeof consumeSchema>) {
    const lot = await this.access.lot(userId, dto.lotId);
    const take = Math.min(dto.qty, remaining(lot as any));
    if (take <= 0) throw new BadRequestException('Nothing left in this lot');
    const [updated] = await this.prisma.$transaction([
      this.prisma.inventoryLot.update({ where: { id: lot.id }, data: { consumedQty: { increment: take } } }),
      this.prisma.usageEvent.create({
        data: { itemId: lot.itemId, qty: convertLoose(take, lot.unit as UnitName, lot.item.defaultUnit as UnitName) },
      }),
    ]);
    return updated;
  }

  /** Consume by item: first-expiring-first-out across lots, qty in the item's default unit. */
  async consumeItem(userId: string, dto: z.infer<typeof consumeItemSchema>) {
    const item = await this.access.item(userId, dto.itemId);
    const lots = await this.prisma.inventoryLot.findMany({
      where: { itemId: item.id },
      orderBy: [{ expiryAt: { sort: 'asc', nulls: 'last' } }, { boughtAt: 'asc' }],
    });
    let left = dto.qty;
    const ops: Prisma.PrismaPromise<unknown>[] = [];
    for (const l of lots) {
      if (left <= 1e-9) break;
      const remInDefault = convertLoose(remaining(l as any), l.unit as UnitName, item.defaultUnit as UnitName);
      if (remInDefault <= 0) continue;
      const takeDefault = Math.min(left, remInDefault);
      const takeLotUnit = convertLoose(takeDefault, item.defaultUnit as UnitName, l.unit as UnitName);
      ops.push(this.prisma.inventoryLot.update({ where: { id: l.id }, data: { consumedQty: { increment: takeLotUnit } } }));
      left -= takeDefault;
    }
    const consumed = dto.qty - left;
    if (consumed <= 0) throw new BadRequestException('Out of stock');
    ops.push(this.prisma.usageEvent.create({ data: { itemId: item.id, qty: consumed } }));
    await this.prisma.$transaction(ops);
    return { consumed: round(consumed, 3), shortBy: round(Math.max(0, left), 3) };
  }

  async deleteLot(userId: string, id: string) {
    await this.access.lot(userId, id);
    await this.prisma.inventoryLot.delete({ where: { id } });
    return { ok: true };
  }

  /** Flat list of lots with stock left — used by the Pantry expiry heat view. */
  async overview(userId: string, householdId: string) {
    await this.access.assertMember(userId, householdId);
    const lots = await this.prisma.inventoryLot.findMany({
      where: { item: { householdId } },
      include: { item: true },
      orderBy: [{ expiryAt: { sort: 'asc', nulls: 'last' } }],
    });
    return lots.filter((l) => remaining(l as any) > 0).map((l) => ({
      lotId: l.id, itemId: l.itemId, itemName: l.item.name, category: l.item.category,
      qty: round(remaining(l as any), 3), unit: l.unit, expiryAt: l.expiryAt, boughtAt: l.boughtAt,
      daysLeft: daysUntil(l.expiryAt),
    }));
  }

  async byBarcode(userId: string, householdId: string, code: string) {
    await this.access.assertMember(userId, householdId);
    return this.prisma.item.findFirst({ where: { householdId, barcode: code } });
  }
}

@Controller('inventory')
@UseGuards(JwtGuard)
export class InventoryController {
  constructor(private svc: InventoryService) {}

  @Get('items')
  items(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) { return this.svc.items(u.sub, hh); }

  @Post('items')
  createItem(@CurrentUser() u: JwtUser, @Body(new ZodPipe(itemSchema)) dto: z.infer<typeof itemSchema>) {
    return this.svc.createItem(u.sub, dto);
  }

  @Patch('items/:id')
  updateItem(@CurrentUser() u: JwtUser, @Param('id') id: string, @Body(new ZodPipe(itemPatchSchema)) dto: z.infer<typeof itemPatchSchema>) {
    return this.svc.updateItem(u.sub, id, dto);
  }

  @Delete('items/:id')
  deleteItem(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.deleteItem(u.sub, id); }

  @Post('lots')
  addLot(@CurrentUser() u: JwtUser, @Body(new ZodPipe(lotSchema)) dto: z.infer<typeof lotSchema>) {
    return this.svc.addLot(u.sub, dto);
  }

  @Delete('lots/:id')
  deleteLot(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.deleteLot(u.sub, id); }

  @Post('consume')
  consume(@CurrentUser() u: JwtUser, @Body(new ZodPipe(consumeSchema)) dto: z.infer<typeof consumeSchema>) {
    return this.svc.consume(u.sub, dto);
  }

  @Post('consume-item')
  consumeItem(@CurrentUser() u: JwtUser, @Body(new ZodPipe(consumeItemSchema)) dto: z.infer<typeof consumeItemSchema>) {
    return this.svc.consumeItem(u.sub, dto);
  }

  @Get('overview')
  overview(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) { return this.svc.overview(u.sub, hh); }

  @Get('barcode/:code')
  byBarcode(@CurrentUser() u: JwtUser, @Query('householdId') hh: string, @Param('code') code: string) {
    return this.svc.byBarcode(u.sub, hh, code);
  }
}

@Module({ controllers: [InventoryController], providers: [InventoryService], exports: [InventoryService] })
export class InventoryModule {}
