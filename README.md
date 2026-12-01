# 🌿 Pantry Pilot: Smart Pantry & Grocery Manager

> Track what's in your kitchen, catch expiries before food goes bad, predict restocks from how fast you actually use things, build grocery lists from recipes, scan barcodes and receipts, and share one live list with the whole family. Installable PWA with offline support.

![Dashboard](docs/screenshots/desktop-dashboard.png)

<p align="center">
  <img src="docs/screenshots/mobile-list.png" width="24%" />
  <img src="docs/screenshots/mobile-pantry-heat.png" width="24%" />
  <img src="docs/screenshots/mobile-recipes.png" width="24%" />
  <img src="docs/screenshots/mobile-scan.png" width="24%" />
</p>

---

## Table of contents
1. [Why](#why)
2. [Features](#features)
3. [Tech stack](#tech-stack)
4. [Architecture](#architecture)
5. [Repository layout](#repository-layout)
6. [Data model](#data-model)
7. [The suggestions engine](#the-suggestions-engine)
8. [Getting started (no Docker)](#getting-started-no-docker)
9. [Running with Docker](#running-with-docker)
10. [Environment variables](#environment-variables)
11. [API reference](#api-reference)
12. [PWA & offline](#pwa--offline)
13. [Background jobs](#background-jobs)
14. [Security](#security)
15. [Testing](#testing)
16. [Screenshots](#screenshots)
17. [Roadmap](#roadmap)

---

## Why
Households, hostel messes, tiffin services and small cafés waste food and money because nobody knows exactly what's in stock, what expires this week, or what's about to run out. Pantry Pilot tracks stock at the **lot** level (every pack has its own quantity and expiry), learns a **consumption rate** for each item, and turns that data into a grocery list. This is the same capture → inventory → list → insights loop that apps like BigBasket, Instacart and AnyList are built on.

## Features
| Area | What it does |
|---|---|
| 🔐 **Auth & households** | JWT auth with bcrypt password hashing. Signing up creates a household and its main list. The owner invites members by email, and every row is checked against household membership. |
| 🥫 **Inventory lots** | Each purchase is its own lot with qty, unit, purchase date, expiry and notes. Consumption is FEFO (first-expiring, first-out) across lots, with unit conversion (g↔kg, ml↔L, tsp↔tbsp). |
| 🌡️ **Expiry heat map** | Pantry grid colour-coded red (expired), amber (≤3 days), green (fresh) and grey (no expiry), with category filters and search. |
| ✨ **Smart suggestions** | **Low stock** (below the item's minimum), **predicted run-out** (from 30-day usage) and **expiry** alerts. "Smart-fill" pushes restocks onto the list in one tap. |
| 🧾 **Receipt import** | Upload a photo or .txt. The FastAPI service runs OCR (Tesseract when installed) and parses each line into item, qty, unit and price. You review and edit, then lots and price history are created. |
| 📷 **Barcode scan** | Camera scanning via the `BarcodeDetector` API on supported browsers, plus manual entry. Codes resolve against your pantry, then the ingest catalog, then (optionally) Open Food Facts. |
| 👨‍🍳 **Recipes** | Each recipe gets a readiness ring (% of ingredients in stock). "Add missing to list" adds only the shortfall, scaled by servings. |
| 🛒 **Shared list** | Grouped by store aisle in walking order, with who added each item, a source badge (low stock, predicted, recipe, manual) and an estimated bill from last-paid prices. **Live sync** polls every 4 s. **Done shopping** turns ticked items into pantry lots. |
| ₹ **Price tracker** | Last 5 prices per item with sparklines, trend arrows, % change and the cheapest store seen. The dashboard shows 6-month spend and rolling 30-day spend. |
| 🔔 **Daily digest** | A BullMQ repeatable job at 07:00 writes a notification summarising expiring, low and running-out items. Without Redis, an in-process scheduler does the same. |
| 📱 **PWA** | Installable (manifest + service worker). The app shell and API GETs are cached, and offline list changes are queued in IndexedDB and replayed on reconnect. |

## Tech stack
- **Frontend:** Next.js 15 (App Router), React 19, Tailwind CSS 3, self-hosted Fraunces + Plus Jakarta Sans, Service Worker, IndexedDB
- **API:** NestJS 11, Prisma 6, PostgreSQL, zod validation, `@nestjs/jwt`, bcryptjs, helmet, `@nestjs/throttler`, Multer
- **Jobs:** BullMQ + Redis (optional, with an in-process fallback)
- **Ingest microservice:** FastAPI, regex receipt parser, optional pytesseract
- **Tooling:** npm workspaces, Jest, pytest, Docker Compose, `embedded-postgres` for zero-install local dev

## Architecture
```
 ┌──────────────── Browser / installed PWA ────────────────┐
 │ Next.js pages ─ lib/api.ts ─ lib/offline.ts (IndexedDB) │
 │                 service worker (shell + API cache)      │
 └───────────────────────────┬─────────────────────────────┘
                             │ /api/*  (Next rewrite → API_URL)
                 ┌───────────▼───────────┐       ┌──────────────────┐
                 │   NestJS API :3001    │──────▶│ FastAPI ingest   │
                 │ auth · households     │ HTTP  │ /ocr/receipt     │
                 │ inventory · list      │       │ /barcode/{code}  │
                 │ suggestions · recipes │       └──────────────────┘
                 │ prices · import       │
                 │ dashboard · notifs    │──────▶ Redis ◀── BullMQ worker (digest @07:00)
                 └───────────┬───────────┘
                             │ Prisma
                       ┌─────▼─────┐
                       │ Postgres  │
                       └───────────┘
```
The browser only ever talks to its own origin. Next.js proxies `/api/*` to the API, so there are no CORS problems and the service worker can cache API responses.

## Repository layout
```
apps/
  api/                 NestJS + Prisma
    prisma/schema.prisma
    src/
      auth/            register · login · me · JwtGuard
      households/      create · invite · members
      inventory/       items · lots · consume (FEFO) · overview · barcode
      list/            current list (aisle-grouped) · add · check · checkout
      suggest/         engine.ts (pure logic, unit tested) + service
      recipes/         CRUD · readiness · add-missing-to-list
      prices/          history · summary · spend
      import/          receipt upload/preview/commit · barcode · receipt-parser.ts
      jobs/            BullMQ queue/worker · digest · fallback scheduler
      dashboard/       one-call home KPIs
      common/          units · zod pipe/schemas · AccessService (row checks)
      seed.ts          demo household
  web/                 Next.js PWA
    app/               / · list · pantry · scan · recipes · prices · household · login
    components/        Shell (nav, online state) · ui kit · icons · AddStock
    lib/               api client · offline queue
    public/            manifest · sw.js · icons
  ingest/              FastAPI OCR + barcode service (+ pytest)
infra/
  dev-db.mjs           local PostgreSQL without Docker
  docker-compose.yml   db · redis · ingest · api · web
docs/screenshots/
```

## Data model
`User` ⟷ `HouseholdMember (OWNER|MEMBER)` ⟷ `Household`, which owns `Item`, `GroceryList`, `Recipe` and `Notification`.

- **Item**: name, barcode, `defaultUnit`, category, preferred aisle and store, `minQty` (restock threshold)
- **InventoryLot**: per-purchase `qty`, `unit`, `boughtAt`, `expiryAt`, `consumedQty`
- **UsageEvent**: every consumption, used to infer the daily rate
- **GroceryEntry**: catalog item or free text, qty and unit, `checked`, `source`, `addedBy`
- **Recipe / RecipeIngredient**: ingredients linked to catalog items by name
- **PriceHistory**: price, store, currency (INR) and timestamp

Units: `PIECE G GRAM KG ML L TBSP TSP PACK`. `common/units.ts` converts within a dimension (mass, volume, count) and refuses to convert across dimensions.

## The suggestions engine
`apps/api/src/suggest/engine.ts` is pure (no database access) and covered by unit tests.

- **stock** = Σ (lot.qty − consumedQty), converted to the item's default unit
- **usage rate** = consumption in the last 30 days ÷ max(7, days since the first event). The 7-day floor stops a single burst from inflating the rate.
- **lowstock**: stock < minQty. It suggests buying back up to 2 × min, rounded to whole units for pieces and packs.
- **usage**: stock ÷ rate ≤ 5 days. It suggests about 14 days' worth.
- **expiry**: a lot with stock left expiring within 3 days (or already expired, with a "smaller pack next time" hint)
- Results are ranked by severity, then days left. Items already on the list are flagged `onList` so they aren't added twice.

## Getting started (no Docker)
Requirements: Node 22+ and Python 3.11+ (Python is only needed for the ingest service).

```bash
npm install
# 1) Database: real PostgreSQL 17 on :5433, data in infra/.pgdata
npm run db:dev                       # keep this terminal open

# 2) API
cp .env.example apps/api/.env        # DATABASE_URL already points at :5433
cd apps/api && npx prisma db push && npm run build && npm run seed && npm start   # :3001

# 3) Ingest (optional: the API falls back to its own text parser)
cd apps/ingest && python -m venv .venv && .venv/Scripts/pip install -r requirements.txt
.venv/Scripts/python -m uvicorn app:app --port 8000

# 4) Web
cd apps/web && npm run build && npm start   # http://localhost:3000
```
**Demo login:** `priya@demo.pantrypilot.app` / `demo1234` (also `arjun@…` and `meera@…`). This is the seeded "Sharma Family" household: 27 items, 30 days of usage, 6 months of prices, 5 Indian recipes and a shared list.

## Running with Docker
```bash
docker compose -f infra/docker-compose.yml up --build
docker compose -f infra/docker-compose.yml exec api node dist/seed.js
```
This starts Postgres 16, Redis 7, ingest (with Tesseract), the API and the web app on :3000.

## Environment variables
| Var | Where | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | api | – | Postgres connection |
| `JWT_SECRET` | api | dev value | JWT signing key. **Change it in production.** |
| `REDIS_HOST` / `REDIS_PORT` | api | unset / 6379 | Enables BullMQ. Unset means the in-process scheduler is used. |
| `RUN_WORKER_INLINE` | api | `true` | Set to `false` when running `npm run worker` separately |
| `DIGEST_CRON` | api | `0 7 * * *` | When the digest job runs |
| `INGEST_URL` | api | `http://localhost:8000` | FastAPI service |
| `CORS_ORIGIN` | api | any | Comma-separated list of allowed origins |
| `API_URL` | web | `http://localhost:3001` | Target of the `/api` rewrite |
| `BARCODE_ONLINE` | ingest | unset | `1` enables Open Food Facts lookups |
| `PGPORT` | dev-db | `5433` | Port for the local dev database |

## API reference
Every route except `/auth/register`, `/auth/login` and `/health` needs `Authorization: Bearer <token>`.

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` · `/auth/login` | → `{ token, user, householdId }` (rate limited) |
| GET | `/auth/me` | User plus their households |
| GET/POST | `/households` | List mine / create |
| GET | `/households/:id` | Members |
| POST | `/households/:id/invite` | `{ email }`, owner only |
| DELETE | `/households/:id/members/:userId` | Owner only |
| GET | `/inventory/items?householdId=` | Items with stock, usage, next expiry, last price and trend |
| POST/PATCH/DELETE | `/inventory/items[/:id]` | Item CRUD |
| POST | `/inventory/lots` | `{ itemId, qty, unit, expiryAt?, price?, store? }` |
| POST | `/inventory/consume` | `{ lotId, qty }` |
| POST | `/inventory/consume-item` | `{ itemId, qty }` (FEFO across lots) |
| GET | `/inventory/overview?householdId=` | Flat lot list for the heat map |
| GET | `/list/current?householdId=` | Entries grouped by aisle, totals, `version` |
| POST | `/list/:listId/add` | Merges qty if the item is already open on the list |
| PATCH | `/list/entry/:id/check` | `{ checked }` |
| PATCH/DELETE | `/list/entry/:id` | Update / remove an entry |
| POST | `/list/:listId/checkout` | Ticked items become lots |
| GET | `/suggestions?householdId=` | Ranked suggestions |
| POST | `/suggestions/apply` | Adds restock suggestions to the list |
| GET/POST/PUT/DELETE | `/recipes[/:id]` | Includes readiness and missing ingredients |
| POST | `/recipes/:id/add-to-list` | `{ servings? }` |
| GET | `/prices/item/:itemId/history` | Last 5 prices |
| GET | `/prices/summary?householdId=` | Trend table |
| POST | `/prices` | Record a price |
| POST | `/import/receipt` | multipart `file`, `householdId`, `store`. Returns a preview; `?commit=1` imports directly. |
| POST | `/import/items` | Commit reviewed lines |
| GET | `/import/barcode/:code?householdId=` | Resolve a barcode |
| GET | `/dashboard?householdId=` | KPIs, suggestions, spend, categories, digests |
| GET | `/notifications?householdId=` | Digests |
| POST | `/notifications/run-digest` | Run the digest now |
| GET | `/health` | Liveness |

Ingest service: `POST /ocr/receipt`, `GET /barcode/{code}`, `GET /health`.

## PWA & offline
- `public/manifest.webmanifest` makes the app installable as a standalone app, with shortcuts to the List and Scan pages.
- `public/sw.js` serves static assets cache-first, page navigations network-first with a cached fallback, and `GET /api/*` network-first with the last response as a fallback.
- `lib/offline.ts` caches the last list snapshot in IndexedDB. Changes made offline go into an **outbox** and replay in order on the `online` event. The UI shows Online/Offline status and the number of queued changes.

## Background jobs
`JobsService` registers one BullMQ repeatable job per household (`0 7 * * *`). The worker calls `runDigest()`, which runs the suggestions engine and stores a `Notification` (email and push delivery are stubbed). Use `npm run worker` to scale the worker out separately. When `REDIS_HOST` isn't set, a timer fires at 07:00 and runs the same code.

## Security
- bcrypt password hashes and JWTs that expire after 7 days
- **Per-household row checks**: `AccessService` resolves the household that owns each row before any read or write
- zod validation on every request body
- helmet, a global rate limit and stricter limits on the auth routes
- Uploads limited to 5 MB and JPEG/PNG/WEBP/HEIC/PDF/TXT, checked in both the API and the ingest service

## Testing
```bash
npm test                                         # API: 17 Jest tests (engine, units, parser, digest)
cd apps/ingest && .venv/Scripts/python -m pytest # ingest: 5 tests
```

## Screenshots
| | |
|---|---|
| ![](docs/screenshots/desktop-list.png) | ![](docs/screenshots/desktop-pantry-heat.png) |
| ![](docs/screenshots/desktop-recipes.png) | ![](docs/screenshots/desktop-scan-receipt.png) |
| ![](docs/screenshots/desktop-prices.png) | ![](docs/screenshots/desktop-login.png) |

## Social media kit
Ready-made Instagram carousel (1080×1350) and LinkedIn images (1920×1080, 1200×627) are in [`docs/social`](docs/social), with suggested captions in [`docs/social/CAPTIONS.md`](docs/social/CAPTIONS.md). Regenerate the app screenshots with [`infra/capture-screenshots.js`](infra/capture-screenshots.js).

<p align="center"><img src="docs/social/linkedin-post-1920x1080.png" width="80%" /></p>

## Roadmap
- Pending invites for emails that haven't signed up yet
- WebSocket/SSE sync to replace polling
- Real OCR model / NER for messy receipts
- Waste analytics (value of food thrown away)
- Push notifications for the digest

---
Built with Next.js, NestJS, Prisma, PostgreSQL, BullMQ and FastAPI.
