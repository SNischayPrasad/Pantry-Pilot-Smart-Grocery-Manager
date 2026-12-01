import { Body, Controller, Delete, Get, Injectable, Module, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { ZodPipe } from '../common/zod.pipe';
import { recipeSchema } from '../common/schemas';
import { UnitName } from '../common/units';
import { ListModule, ListService } from '../list/list.module';
import { missingIngredients, stockOf } from '../suggest/engine';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';

@Injectable()
export class RecipesService {
  constructor(private prisma: PrismaService, private access: AccessService, private list: ListService) {}

  private async stockMap(householdId: string) {
    const items = await this.prisma.item.findMany({ where: { householdId }, include: { inventory: true } });
    return new Map(items.map((i) => [i.id, {
      stock: stockOf({ defaultUnit: i.defaultUnit as UnitName, inventory: i.inventory.map((l) => ({ ...l, unit: l.unit as UnitName })) }),
      unit: i.defaultUnit as UnitName,
    }]));
  }

  /** Recipes with a "cookable" score: share of ingredients already in the pantry. */
  async all(userId: string, householdId: string) {
    await this.access.assertMember(userId, householdId);
    const [recipes, stock] = await Promise.all([
      this.prisma.recipe.findMany({ where: { householdId }, include: { ingredients: true }, orderBy: { title: 'asc' } }),
      this.stockMap(householdId),
    ]);
    return recipes.map((r) => {
      const missing = missingIngredients(r.ingredients.map((i) => ({ ...i, unit: i.unit as UnitName })), stock);
      const total = r.ingredients.length || 1;
      return { ...r, missing, haveCount: total - missing.length, readiness: Math.round(((total - missing.length) / total) * 100) };
    });
  }

  /** Resolve ingredient names to catalog items in this household (case-insensitive). */
  private async link(householdId: string, ings: z.infer<typeof recipeSchema>['ingredients']) {
    const items = await this.prisma.item.findMany({ where: { householdId }, select: { id: true, name: true } });
    const byName = new Map(items.map((i) => [i.name.toLowerCase(), i.id]));
    return ings.map((i) => ({ ...i, unit: i.unit as UnitName, itemId: i.itemId ?? byName.get(i.name.toLowerCase()) ?? null }));
  }

  async create(userId: string, dto: z.infer<typeof recipeSchema>) {
    await this.access.assertMember(userId, dto.householdId);
    const ingredients = await this.link(dto.householdId, dto.ingredients);
    return this.prisma.recipe.create({
      data: { householdId: dto.householdId, title: dto.title, stepsMd: dto.stepsMd, servings: dto.servings ?? 2, ingredients: { create: ingredients } },
      include: { ingredients: true },
    });
  }

  async update(userId: string, id: string, dto: z.infer<typeof recipeSchema>) {
    const r = await this.access.recipe(userId, id);
    const ingredients = await this.link(r.householdId, dto.ingredients);
    return this.prisma.recipe.update({
      where: { id },
      data: { title: dto.title, stepsMd: dto.stepsMd, servings: dto.servings ?? r.servings, ingredients: { deleteMany: {}, create: ingredients } },
      include: { ingredients: true },
    });
  }

  async remove(userId: string, id: string) {
    await this.access.recipe(userId, id);
    await this.prisma.recipe.delete({ where: { id } });
    return { ok: true };
  }

  /** Adds only the missing ingredients (scaled by servings) to the household's main list. */
  async addToList(userId: string, id: string, servings?: number, by?: string) {
    const r = await this.access.recipe(userId, id);
    const full = await this.prisma.recipe.findUniqueOrThrow({ where: { id }, include: { ingredients: true } });
    const factor = servings ? servings / full.servings : 1;
    const missing = missingIngredients(full.ingredients.map((i) => ({ ...i, unit: i.unit as UnitName })), await this.stockMap(r.householdId), factor);
    const list = await this.list.mainList(r.householdId);
    for (const m of missing) {
      await this.list.addEntry(list.id, { itemId: m.itemId, customText: m.itemId ? null : m.name, qty: m.qty, unit: m.unit, source: 'recipe' }, by);
    }
    return { added: missing.length, missing };
  }
}

@Controller('recipes')
@UseGuards(JwtGuard)
export class RecipesController {
  constructor(private svc: RecipesService) {}

  @Get()
  all(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) { return this.svc.all(u.sub, hh); }

  @Post()
  create(@CurrentUser() u: JwtUser, @Body(new ZodPipe(recipeSchema)) dto: z.infer<typeof recipeSchema>) { return this.svc.create(u.sub, dto); }

  @Put(':id')
  update(@CurrentUser() u: JwtUser, @Param('id') id: string, @Body(new ZodPipe(recipeSchema)) dto: z.infer<typeof recipeSchema>) {
    return this.svc.update(u.sub, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() u: JwtUser, @Param('id') id: string) { return this.svc.remove(u.sub, id); }

  @Post(':id/add-to-list')
  addToList(@CurrentUser() u: JwtUser, @Param('id') id: string, @Body() dto: { servings?: number }) {
    return this.svc.addToList(u.sub, id, dto?.servings, u.name ?? u.email);
  }
}

@Module({ imports: [ListModule], controllers: [RecipesController], providers: [RecipesService] })
export class RecipesModule {}
