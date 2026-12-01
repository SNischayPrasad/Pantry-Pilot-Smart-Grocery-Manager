# Social post kit

## Images
| File | Size | Use |
|---|---|---|
| `instagram-1-hero.png` … `instagram-6-tech-stack.png` | 1080×1350 (4:5) | Instagram carousel, posted in order 1→6 |
| `linkedin-post-1920x1080.png` | 1920×1080 | LinkedIn post image |
| `linkedin-banner-1200x627.png` | 1200×627 | LinkedIn link preview / featured section |
| `../screenshots/*` | desktop 1440×900, mobile 780×1688 | Extra slides or a LinkedIn document post |

To regenerate the images, open `compose.html#ig-1` (through `#ig-6`, `#li-1` or `#li-2`) in a browser and screenshot the `#canvas` element.

---

## Instagram caption
Know what's in your kitchen before it goes off. 🥫⏰

I built **Pantry Pilot**, a full-stack app that:
🌡️ tracks every pack with its own expiry date (expiry heat map)
✨ predicts when you'll run out, based on how fast you actually use things
🧾 scans receipts and barcodes to stock the pantry
👨‍🍳 adds only the missing recipe ingredients to your list
👨‍👩‍👧 keeps one live grocery list for the family, even offline (it's a PWA)

Stack: Next.js · NestJS · Prisma · PostgreSQL · BullMQ · Redis · FastAPI

Swipe through ➡️ Code is on GitHub (link in bio).

#fullstack #webdevelopment #nextjs #nestjs #reactjs #typescript #postgresql #pwa #python #fastapi #softwareengineering #buildinpublic #developer #coding #portfolio

---

## LinkedIn post
I just finished **Pantry Pilot**, a smart pantry and grocery manager built as a full-stack PWA. 🌿

The problem: households, hostel messes and small cafés waste food and money because nobody knows what's in stock, what expires this week, or what's about to run out.

What it does:
• **Lot-level inventory.** Every pack has its own quantity and expiry, and consumption is first-expiring, first-out with unit conversion.
• **Suggestions engine.** It flags low stock and expiries, and predicts run-outs from a 30-day consumption rate. It's pure, unit-tested logic.
• **Receipt OCR and barcode scan.** A FastAPI microservice parses bills into item, qty, unit and price. You review the lines, and lots and price history are created.
• **Recipe-driven lists.** Each recipe gets a readiness score, and only the shortfall is added to the list, scaled by servings.
• **Shared, offline-first list.** It's grouped by store aisle and syncs live across family members. Changes made offline are queued in IndexedDB.
• **Daily digest.** A BullMQ job runs at 7 AM. Price tracking shows trends and the cheapest store seen.

Tech: Next.js 15 · React 19 · Tailwind · NestJS 11 · Prisma · PostgreSQL · BullMQ/Redis · FastAPI · Jest/pytest · Docker Compose
Security: bcrypt + JWT, per-household row checks, zod validation, rate limiting and upload limits.

Code and a detailed README: https://github.com/SNischayPrasad/Pantry-Pilot-Smart-Grocery-Manager

#FullStack #NextJS #NestJS #TypeScript #PostgreSQL #PWA #FastAPI #SoftwareEngineering #Portfolio
