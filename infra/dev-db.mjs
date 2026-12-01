// Zero-install local Postgres for development (no Docker needed).
// Starts a real PostgreSQL 17 server on :5433 (override with PGPORT) with user/password postgres/postgres
// and a `grocery` database. Data lives in infra/.pgdata (git-ignored).
//
//   npm run db:dev        # leave running in its own terminal
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '.pgdata');
const PORT = Number(process.env.PGPORT || 5433);
const fresh = !existsSync(dir);
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port: PORT, persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'] });

if (fresh) await pg.initialise();
await pg.start();
try { await pg.createDatabase('grocery'); } catch { /* already exists */ }
console.log(`Postgres ready → postgresql://postgres:postgres@localhost:${PORT}/grocery  (Ctrl+C to stop)`);

const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
