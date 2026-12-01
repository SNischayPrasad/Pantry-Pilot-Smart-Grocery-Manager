import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.service';
import { AccessModule } from './common/access.service';
import { AuthModule } from './auth/auth.module';
import { HouseholdsModule } from './households/households.module';
import { InventoryModule } from './inventory/inventory.module';
import { ListModule } from './list/list.module';
import { SuggestModule } from './suggest/suggest.module';
import { RecipesModule } from './recipes/recipes.module';
import { PricesModule } from './prices/prices.module';
import { ImportModule } from './import/import.module';
import { JobsModule } from './jobs/jobs.module';
import { DashboardModule } from './dashboard/dashboard.module';

@Controller()
class HealthController {
  @Get('health')
  health() { return { ok: true, service: 'pantry-pilot-api', time: new Date().toISOString() }; }
}

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule, AccessModule, AuthModule, HouseholdsModule, InventoryModule, ListModule,
    SuggestModule, RecipesModule, PricesModule, ImportModule, JobsModule, DashboardModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
