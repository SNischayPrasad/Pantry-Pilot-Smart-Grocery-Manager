import { ForbiddenException, Global, Injectable, Module, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Per-household row checks. Every controller resolves the household that owns
 * the row being touched and asserts the caller is a member before acting.
 */
@Injectable()
export class AccessService {
  constructor(private prisma: PrismaService) {}

  async assertMember(userId: string, householdId: string) {
    const m = await this.prisma.householdMember.findUnique({
      where: { userId_householdId: { userId, householdId } },
    });
    if (!m) throw new ForbiddenException('Not a member of this household');
    return m;
  }

  async assertOwner(userId: string, householdId: string) {
    const m = await this.assertMember(userId, householdId);
    if (m.role !== 'OWNER') throw new ForbiddenException('Only the owner can do this');
    return m;
  }

  async item(userId: string, itemId: string) {
    const it = await this.prisma.item.findUnique({ where: { id: itemId } });
    if (!it) throw new NotFoundException('Item not found');
    await this.assertMember(userId, it.householdId);
    return it;
  }

  async lot(userId: string, lotId: string) {
    const lot = await this.prisma.inventoryLot.findUnique({ where: { id: lotId }, include: { item: true } });
    if (!lot) throw new NotFoundException('Lot not found');
    await this.assertMember(userId, lot.item.householdId);
    return lot;
  }

  async list(userId: string, listId: string) {
    const l = await this.prisma.groceryList.findUnique({ where: { id: listId } });
    if (!l) throw new NotFoundException('List not found');
    await this.assertMember(userId, l.householdId);
    return l;
  }

  async entry(userId: string, entryId: string) {
    const e = await this.prisma.groceryEntry.findUnique({ where: { id: entryId }, include: { list: true } });
    if (!e) throw new NotFoundException('Entry not found');
    await this.assertMember(userId, e.list.householdId);
    return e;
  }

  async recipe(userId: string, recipeId: string) {
    const r = await this.prisma.recipe.findUnique({ where: { id: recipeId } });
    if (!r) throw new NotFoundException('Recipe not found');
    await this.assertMember(userId, r.householdId);
    return r;
  }
}

@Global()
@Module({ providers: [AccessService], exports: [AccessService] })
export class AccessModule {}
