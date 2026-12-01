import { Body, Controller, Get, Injectable, Module, Param, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { ZodPipe } from '../common/zod.pipe';
import { priceSchema } from '../common/schemas';
import { round } from '../common/units';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';

@Injectable()
export class PricesService {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  async history(userId: string, itemId: string, take = 5) {
    await this.access.item(userId, itemId);
    return this.prisma.priceHistory.findMany({ where: { itemId }, orderBy: { recordedAt: 'desc' }, take });
  }

  async record(userId: string, dto: z.infer<typeof priceSchema>) {
    await this.access.item(userId, dto.itemId);
    return this.prisma.priceHistory.create({ data: { itemId: dto.itemId, price: dto.price, store: dto.store, currency: dto.currency ?? 'INR' } });
  }

  /**
   * Per-item price summary for the household: last 5 prices, trend vs previous,
   * cheapest store seen and % change.
   */
  async summary(userId: string, householdId: string) {
    await this.access.assertMember(userId, householdId);
    const items = await this.prisma.item.findMany({
      where: { householdId, prices: { some: {} } },
      include: { prices: { orderBy: { recordedAt: 'desc' }, take: 5 } },
      orderBy: { name: 'asc' },
    });
    return items.map((it) => {
      const [last, prev] = it.prices;
      const cheapest = [...it.prices].sort((a, b) => a.price - b.price)[0];
      const changePct = prev ? round(((last.price - prev.price) / prev.price) * 100, 1) : 0;
      return {
        itemId: it.id, name: it.name, category: it.category, last: last.price, prev: prev?.price ?? null, changePct,
        trend: !prev ? 'flat' : last.price > prev.price ? 'up' : last.price < prev.price ? 'down' : 'flat',
        cheapestStore: cheapest?.store ?? null, cheapestPrice: cheapest?.price ?? null,
        history: [...it.prices].reverse().map((p) => ({ price: p.price, store: p.store, at: p.recordedAt })),
      };
    });
  }

  /** Spend per month for the last `months` months (sum of recorded prices). */
  async spend(householdId: string, months = 6) {
    const since = new Date(); since.setMonth(since.getMonth() - (months - 1), 1); since.setHours(0, 0, 0, 0);
    const rows = await this.prisma.priceHistory.findMany({ where: { item: { householdId }, recordedAt: { gte: since } }, select: { price: true, recordedAt: true } });
    const out: { month: string; total: number }[] = [];
    for (let i = 0; i < months; i++) {
      const d = new Date(since); d.setMonth(since.getMonth() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      out.push({ month: key, total: 0 });
    }
    for (const r of rows) {
      const key = `${r.recordedAt.getFullYear()}-${String(r.recordedAt.getMonth() + 1).padStart(2, '0')}`;
      const m = out.find((o) => o.month === key); if (m) m.total = round(m.total + r.price, 2);
    }
    return out;
  }
}

@Controller('prices')
@UseGuards(JwtGuard)
export class PricesController {
  constructor(private svc: PricesService) {}

  @Get('item/:itemId/history')
  history(@CurrentUser() u: JwtUser, @Param('itemId') itemId: string) { return this.svc.history(u.sub, itemId); }

  @Post()
  record(@CurrentUser() u: JwtUser, @Body(new ZodPipe(priceSchema)) dto: z.infer<typeof priceSchema>) { return this.svc.record(u.sub, dto); }

  @Get('summary')
  summary(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) { return this.svc.summary(u.sub, hh); }
}

@Module({ controllers: [PricesController], providers: [PricesService], exports: [PricesService] })
export class PricesModule {}
