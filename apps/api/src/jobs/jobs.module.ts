import { Body, Controller, Get, Injectable, Logger, Module, OnApplicationBootstrap, OnModuleDestroy, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';
import { runDigest } from './digest';

export const DIGEST_QUEUE = 'digest';
export const DIGEST_CRON = process.env.DIGEST_CRON || '0 7 * * *'; // 7am daily

export function redisConnection() {
  return process.env.REDIS_HOST ? { host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT || 6379) } : null;
}

/**
 * With REDIS_HOST set: a BullMQ repeatable job per household (cron 07:00) and an
 * in-process worker (run `npm run worker` to scale it out separately).
 * Without Redis: an in-process timer that fires once a day at 07:00 — same digest code.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private log = new Logger('Jobs');
  private queue?: Queue;
  private worker?: Worker;
  private timer?: NodeJS.Timeout;

  constructor(private prisma: PrismaService) {}

  async onApplicationBootstrap() {
    const connection = redisConnection();
    if (connection) {
      this.queue = new Queue(DIGEST_QUEUE, { connection });
      if (process.env.RUN_WORKER_INLINE !== 'false') {
        this.worker = new Worker(DIGEST_QUEUE, async (job) => runDigest(this.prisma, job.data.householdId), { connection });
      }
      const hh = await this.prisma.household.findMany({ select: { id: true } });
      for (const h of hh) await this.scheduleDaily(h.id);
      this.log.log(`BullMQ digest scheduled for ${hh.length} households (${DIGEST_CRON})`);
    } else {
      this.log.log('REDIS_HOST not set — using in-process daily scheduler');
      const tick = () => {
        const next = new Date(); next.setHours(7, 0, 0, 0);
        if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
        this.timer = setTimeout(async () => { await this.runAll(); tick(); }, next.getTime() - Date.now());
        this.timer.unref?.();
      };
      tick();
    }
  }

  async scheduleDaily(householdId: string) {
    if (!this.queue) return;
    await this.queue.add('daily', { householdId }, { repeat: { pattern: DIGEST_CRON }, jobId: `daily:${householdId}`, removeOnComplete: 50 });
  }

  async runAll() {
    const hh = await this.prisma.household.findMany({ select: { id: true } });
    for (const h of hh) await runDigest(this.prisma, h.id);
  }

  async runNow(householdId: string) {
    if (this.queue) {
      await this.queue.add('now', { householdId }, { removeOnComplete: true });
      return { queued: true };
    }
    return { queued: false, notification: await runDigest(this.prisma, householdId) };
  }

  async onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
    await this.worker?.close();
    await this.queue?.close();
  }
}

@Controller('notifications')
@UseGuards(JwtGuard)
export class NotificationsController {
  constructor(private prisma: PrismaService, private access: AccessService, private jobs: JobsService) {}

  @Get()
  async list(@CurrentUser() u: JwtUser, @Query('householdId') hh: string) {
    await this.access.assertMember(u.sub, hh);
    return this.prisma.notification.findMany({ where: { householdId: hh }, orderBy: { createdAt: 'desc' }, take: 20 });
  }

  @Post('run-digest')
  async run(@CurrentUser() u: JwtUser, @Body() dto: { householdId: string }) {
    await this.access.assertMember(u.sub, dto.householdId);
    return this.jobs.runNow(dto.householdId);
  }

  @Patch(':id/read')
  async read(@CurrentUser() u: JwtUser, @Param('id') id: string) {
    const n = await this.prisma.notification.findUniqueOrThrow({ where: { id } });
    await this.access.assertMember(u.sub, n.householdId);
    return this.prisma.notification.update({ where: { id }, data: { read: true } });
  }
}

@Module({ controllers: [NotificationsController], providers: [JobsService], exports: [JobsService] })
export class JobsModule {}
