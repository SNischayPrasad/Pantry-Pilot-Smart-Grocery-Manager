import { BadRequestException, Body, Controller, Get, Injectable, Logger, Module, Param, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { ZodPipe } from '../common/zod.pipe';
import { importItemsSchema } from '../common/schemas';
import { UnitName, parseUnit } from '../common/units';
import { SHELF_LIFE } from '../list/list.module';
import { CurrentUser, JwtGuard, JwtUser } from '../auth/jwt.guard';
import { ParsedLine, guessCategory, parseReceiptText } from './receipt-parser';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf', 'text/plain'];
const INGEST = () => process.env.INGEST_URL || 'http://localhost:8000';

/** Tiny offline barcode table so the demo works without the ingest service. */
const LOCAL_BARCODES: Record<string, { name: string; unit: UnitName; category: string }> = {
  '8901262010015': { name: 'Amul Taaza Milk', unit: 'L', category: 'Dairy' },
  '8901063010017': { name: 'Parle-G', unit: 'PACK', category: 'Snacks' },
  '8901058851298': { name: 'Maggi Noodles', unit: 'PACK', category: 'Snacks' },
  '8901725181109': { name: 'Aashirvaad Atta', unit: 'KG', category: 'Staples' },
  '8906002090017': { name: 'Tata Salt', unit: 'KG', category: 'Staples' },
};

@Injectable()
export class ImportService {
  private log = new Logger('Import');
  constructor(private prisma: PrismaService, private access: AccessService) {}

  /** Calls the FastAPI OCR service; falls back to the local text parser. */
  async parse(file: Express.Multer.File): Promise<{ items: ParsedLine[]; engine: string }> {
    try {
      const fd = new FormData();
      fd.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
      const r = await fetch(`${INGEST()}/ocr/receipt`, { method: 'POST', body: fd, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`ingest ${r.status}`);
      const j = (await r.json()) as { items: any[]; engine?: string };
      return {
        engine: j.engine ?? 'ingest',
        items: j.items.map((i) => ({ name: i.name, qty: Number(i.qty) || 1, unit: parseUnit(i.unit), price: Number(i.price) || 0, category: i.category ?? guessCategory(i.name) })),
      };
    } catch (e) {
      this.log.warn(`Ingest unavailable (${(e as Error).message}); using local parser`);
      if (file.mimetype !== 'text/plain') {
        throw new BadRequestException('OCR service is offline — upload a .txt receipt or start apps/ingest');
      }
      return { items: parseReceiptText(file.buffer.toString('utf8')), engine: 'local-text' };
    }
  }

  async upsertItem(householdId: string, name: string, unit: UnitName, category?: string) {
    const existing = await this.prisma.item.findFirst({ where: { householdId, name: { equals: name, mode: 'insensitive' } } });
    if (existing) return existing;
    return this.prisma.item.create({ data: { householdId, name, defaultUnit: unit, category: category ?? guessCategory(name) } });
  }

  /** Creates inventory lots + price history rows for reviewed receipt lines. */
  async commit(userId: string, dto: z.infer<typeof importItemsSchema>) {
    await this.access.assertMember(userId, dto.householdId);
    let imported = 0;
    for (const it of dto.items) {
      const unit = parseUnit(it.unit);
      const item = await this.upsertItem(dto.householdId, it.name, unit, it.category);
      const days = it.expiryDays ?? SHELF_LIFE[item.category ?? ''] ?? null;
      await this.prisma.inventoryLot.create({
        data: { itemId: item.id, qty: it.qty, unit, notes: dto.store ?? 'Receipt import', expiryAt: days ? new Date(Date.now() + days * 86_400_000) : null },
      });
      if (it.price !== undefined) {
        await this.prisma.priceHistory.create({ data: { itemId: item.id, store: dto.store, price: it.price } });
      }
      imported++;
    }
    return { imported };
  }

  async barcode(userId: string, householdId: string, code: string) {
    await this.access.assertMember(userId, householdId);
    const known = await this.prisma.item.findFirst({ where: { householdId, barcode: code } });
    if (known) return { source: 'pantry', item: known, name: known.name, unit: known.defaultUnit, category: known.category };
    try {
      const r = await fetch(`${INGEST()}/barcode/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(5_000) });
      if (r.ok) {
        const j = (await r.json()) as { name: string; unit: string; category: string };
        if (j.name !== 'Unknown') return { source: 'ingest', item: null, ...j, unit: parseUnit(j.unit) };
      }
    } catch { /* fall through to local table */ }
    const local = LOCAL_BARCODES[code];
    if (local) return { source: 'local', item: null, ...local };
    return { source: 'none', item: null, name: '', unit: 'PIECE', category: 'Other' };
  }
}

@Controller('import')
@UseGuards(JwtGuard)
export class ImportController {
  constructor(private svc: ImportService, private access: AccessService) {}

  /** Upload a receipt. `?commit=1` imports immediately; otherwise returns a preview to review. */
  @Post('receipt')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, f, cb) => cb(ALLOWED.includes(f.mimetype) ? null : new BadRequestException(`Unsupported file type ${f.mimetype}`), ALLOWED.includes(f.mimetype)),
  }))
  async receipt(@CurrentUser() u: JwtUser, @UploadedFile() f: Express.Multer.File, @Body() dto: { householdId: string; store?: string }, @Query('commit') commit?: string) {
    if (!f) throw new BadRequestException('file is required');
    await this.access.assertMember(u.sub, dto.householdId);
    const parsed = await this.svc.parse(f);
    if (commit === '1' || commit === 'true') {
      if (!parsed.items.length) return { imported: 0, engine: parsed.engine };
      const r = await this.svc.commit(u.sub, { householdId: dto.householdId, store: dto.store, items: parsed.items });
      return { ...r, engine: parsed.engine };
    }
    return parsed;
  }

  @Post('items')
  commit(@CurrentUser() u: JwtUser, @Body(new ZodPipe(importItemsSchema)) dto: z.infer<typeof importItemsSchema>) {
    return this.svc.commit(u.sub, dto);
  }

  @Get('barcode/:code')
  barcode(@CurrentUser() u: JwtUser, @Param('code') code: string, @Query('householdId') hh: string) {
    return this.svc.barcode(u.sub, hh, code);
  }
}

@Module({ controllers: [ImportController], providers: [ImportService] })
export class ImportModule {}
