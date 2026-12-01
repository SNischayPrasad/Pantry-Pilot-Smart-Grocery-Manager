import { convert, parseUnit } from './units';
import { parseReceiptText } from '../import/receipt-parser';

describe('units', () => {
  it('converts within a dimension', () => {
    expect(convert(1.5, 'KG', 'G')).toBe(1500);
    expect(convert(250, 'ML', 'L')).toBe(0.25);
    expect(convert(2, 'TBSP', 'TSP')).toBe(6);
    expect(convert(100, 'GRAM', 'G')).toBe(100);
  });
  it('refuses cross-dimension conversion', () => {
    expect(convert(1, 'KG', 'L')).toBeNull();
    expect(convert(1, 'PACK', 'PIECE')).toBeNull();
  });
  it('parses loose unit strings', () => {
    expect(parseUnit('kg')).toBe('KG');
    expect(parseUnit('Ltr')).toBe('L');
    expect(parseUnit('pcs')).toBe('PIECE');
    expect(parseUnit('pkt')).toBe('PACK');
    expect(parseUnit('???')).toBe('PIECE');
  });
});

describe('parseReceiptText', () => {
  it('extracts item lines and skips totals', () => {
    const r = parseReceiptText(`DMART  Invoice #123
Amul Milk 1L 64.00
Tomato 1 kg Rs 32
Parle-G x2 20.00
GST 5.00
TOTAL 121.00`);
    expect(r).toEqual([
      { name: 'Amul Milk', qty: 1, unit: 'L', price: 64, category: 'Dairy' },
      { name: 'Tomato', qty: 1, unit: 'KG', price: 32, category: 'Vegetables' },
      { name: 'Parle-G', qty: 2, unit: 'PIECE', price: 20, category: 'Snacks' },
    ]);
  });
});
