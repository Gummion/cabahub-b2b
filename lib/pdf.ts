import fs from 'fs';
import path from 'path';
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';
import QRCode from 'qrcode';

const BLUE = rgb(0.08, 0.39, 0.95);
const INK = rgb(0.07, 0.14, 0.17);
const SOFT = rgb(0.32, 0.38, 0.42);
const LINE = rgb(0.85, 0.88, 0.9);

function clean(s: unknown): string {
  return String(s ?? '')
    .replace(/[→⇒]/g, '->')
    .replace(/[’‘]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/…/g, '...')
    .replace(/[  ]/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/★/g, '*');
}

export class PdfDoc {
  doc!: PDFDocument;
  font!: PDFFont;
  bold!: PDFFont;
  page!: PDFPage;
  y = 0;
  readonly W = 595.28;
  readonly H = 841.89;
  readonly M = 48;
  private title = '';
  private number = '';
  private qr?: Uint8Array;
  private logo?: Uint8Array;

  static async create(title: string, number: string, verifyUrl?: string) {
    const d = new PdfDoc();
    d.doc = await PDFDocument.create();
    d.doc.setTitle(`${title} ${number}`);
    d.doc.setAuthor('CabaHub B2B');
    d.font = await d.doc.embedFont(StandardFonts.Helvetica);
    d.bold = await d.doc.embedFont(StandardFonts.HelveticaBold);
    d.title = title;
    d.number = number;
    try {
      d.logo = fs.readFileSync(path.join(process.cwd(), 'public', 'mascotte.png'));
    } catch {
      /* no logo */
    }
    if (verifyUrl) d.qr = await QRCode.toBuffer(verifyUrl, { margin: 0, width: 220 });
    await d.newPage();
    return d;
  }

  safe(s: unknown, f: PDFFont = this.font) {
    const t = clean(s);
    let out = '';
    for (const ch of t) {
      try {
        f.encodeText(ch);
        out += ch;
      } catch {
        out += '?';
      }
    }
    return out;
  }

  async newPage() {
    this.page = this.doc.addPage([this.W, this.H]);
    const p = this.page;
    p.drawRectangle({ x: 0, y: this.H - 6, width: this.W, height: 6, color: BLUE });
    if (this.logo) {
      const img = await this.doc.embedPng(this.logo);
      p.drawImage(img, { x: this.M, y: this.H - 86, width: 50, height: 50 });
    }
    p.drawText('CabaHub B2B', { x: this.M + 60, y: this.H - 52, size: 16, font: this.bold, color: INK });
    p.drawText('Transport au kilo et achats a l\'etranger', { x: this.M + 60, y: this.H - 68, size: 9, font: this.font, color: SOFT });
    p.drawText(this.safe(this.title, this.bold), { x: this.M, y: this.H - 120, size: 18, font: this.bold, color: INK });
    p.drawText(this.safe(this.number), { x: this.M, y: this.H - 138, size: 11, font: this.font, color: BLUE });
    if (this.qr) {
      const q = await this.doc.embedPng(this.qr);
      p.drawImage(q, { x: this.W - this.M - 72, y: this.H - 140, width: 72, height: 72 });
      p.drawText('Scannez pour verifier', { x: this.W - this.M - 82, y: this.H - 152, size: 7, font: this.font, color: SOFT });
    }
    p.drawText(this.safe(`Genere le ${new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Algiers' })} - document CabaHub`), {
      x: this.M, y: 24, size: 7, font: this.font, color: SOFT,
    });
    this.y = this.H - 175;
  }

  async ensure(h: number) {
    if (this.y - h < 50) await this.newPage();
  }

  async heading(t: string) {
    await this.ensure(30);
    this.y -= 8;
    this.page.drawText(this.safe(t, this.bold), { x: this.M, y: this.y, size: 12, font: this.bold, color: INK });
    this.y -= 8;
    this.page.drawLine({ start: { x: this.M, y: this.y }, end: { x: this.W - this.M, y: this.y }, thickness: 0.6, color: LINE });
    this.y -= 14;
  }

  wrap(text: string, size: number, width: number, f: PDFFont = this.font): string[] {
    const words = this.safe(text, f).split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (f.widthOfTextAtSize(test, size) > width && cur) {
        lines.push(cur);
        cur = w;
      } else cur = test;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  async para(t: string, size = 9.5, color = SOFT) {
    const lines = this.wrap(t, size, this.W - 2 * this.M);
    for (const l of lines) {
      await this.ensure(size + 4);
      this.page.drawText(l, { x: this.M, y: this.y, size, font: this.font, color });
      this.y -= size + 4;
    }
    this.y -= 4;
  }

  async kv(rows: [string, string][], boldLast = false) {
    for (let i = 0; i < rows.length; i++) {
      const [k, v] = rows[i];
      const b = boldLast && i === rows.length - 1;
      await this.ensure(18);
      const f = b ? this.bold : this.font;
      this.page.drawText(this.safe(k, f), { x: this.M, y: this.y, size: b ? 11 : 9.5, font: f, color: b ? INK : SOFT });
      const vt = this.safe(v, f);
      const sz = b ? 11 : 9.5;
      this.page.drawText(vt, { x: this.W - this.M - f.widthOfTextAtSize(vt, sz), y: this.y, size: sz, font: f, color: b ? BLUE : INK });
      this.y -= b ? 20 : 16;
    }
    this.y -= 4;
  }

  async table(headers: string[], widths: number[], rows: string[][]) {
    const total = this.W - 2 * this.M;
    const ws = widths.map((w) => (w / widths.reduce((a, b) => a + b, 0)) * total);
    const drawHeader = async () => {
      await this.ensure(24);
      this.page.drawRectangle({ x: this.M, y: this.y - 5, width: total, height: 18, color: rgb(0.93, 0.96, 1) });
      let x = this.M + 4;
      headers.forEach((h, i) => {
        this.page.drawText(this.safe(h, this.bold), { x, y: this.y, size: 8, font: this.bold, color: INK });
        x += ws[i];
      });
      this.y -= 20;
    };
    await drawHeader();
    for (const r of rows) {
      const cells = r.map((c, i) => this.wrap(String(c ?? ''), 8.5, ws[i] - 8));
      const h = Math.max(...cells.map((c) => c.length)) * 11 + 6;
      if (this.y - h < 50) {
        await this.newPage();
        await drawHeader();
      }
      let x = this.M + 4;
      cells.forEach((lines, i) => {
        lines.forEach((l, j) => this.page.drawText(l, { x, y: this.y - j * 11, size: 8.5, font: this.font, color: INK }));
        x += ws[i];
      });
      this.y -= h;
      this.page.drawLine({ start: { x: this.M, y: this.y + 8 }, end: { x: this.W - this.M, y: this.y + 8 }, thickness: 0.4, color: LINE });
    }
    this.y -= 6;
  }

  async signatures(a: string, b: string) {
    await this.ensure(80);
    this.y -= 20;
    const half = (this.W - 2 * this.M) / 2;
    [a, b].forEach((t, i) => {
      const x = this.M + i * half;
      this.page.drawText(this.safe(t), { x, y: this.y, size: 9, font: this.font, color: SOFT });
      this.page.drawLine({ start: { x, y: this.y - 40 }, end: { x: x + half - 30, y: this.y - 40 }, thickness: 0.6, color: LINE });
    });
    this.y -= 60;
  }

  async bigLabel(lines: string[], qrUrl: string) {
    await this.ensure(190);
    const top = this.y;
    this.page.drawRectangle({ x: this.M, y: top - 170, width: this.W - 2 * this.M, height: 175, borderColor: INK, borderWidth: 1.2 });
    const q = await this.doc.embedPng(await QRCode.toBuffer(qrUrl, { margin: 0, width: 300 }));
    this.page.drawImage(q, { x: this.M + 14, y: top - 155, width: 140, height: 140 });
    let y = top - 30;
    lines.forEach((l, i) => {
      const f = i === 0 ? this.bold : this.font;
      const s = i === 0 ? 26 : 12;
      this.page.drawText(this.safe(l, f), { x: this.M + 175, y, size: s, font: f, color: INK });
      y -= i === 0 ? 32 : 18;
    });
    this.y = top - 190;
  }

  async bytes() {
    return this.doc.save();
  }
}

export function pdfResponse(bytes: Uint8Array, filename: string) {
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${filename}"`, 'Cache-Control': 'private, no-store' },
  });
}
