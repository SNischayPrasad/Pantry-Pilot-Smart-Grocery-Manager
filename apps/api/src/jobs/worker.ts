/**
 * Standalone BullMQ worker. Run it as a separate process to take digest work off
 * the API: `RUN_WORKER_INLINE=false` on the API, then `npm run worker`.
 */
import { Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { DIGEST_QUEUE, redisConnection } from './jobs.module';
import { runDigest } from './digest';

const prisma = new PrismaClient();
const connection = redisConnection();
if (!connection) {
  console.error('REDIS_HOST is required for the standalone worker');
  process.exit(1);
}

const worker = new Worker(DIGEST_QUEUE, async (job) => {
  const n = await runDigest(prisma, job.data.householdId);
  return n ? { notificationId: n.id } : { skipped: true };
}, { connection, concurrency: 4 });

worker.on('completed', (job) => console.log(`[digest] ${job.id} done`));
worker.on('failed', (job, err) => console.error(`[digest] ${job?.id} failed`, err));
console.log('Digest worker listening on queue', DIGEST_QUEUE);
