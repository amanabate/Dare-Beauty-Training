/**
 * The Dare Beauty Institute completion certificate: an A4 landscape PDF (297 × 210 mm), drawn
 * as vector text and lines so it stays sharp at any print size. Everything on it comes from the
 * certificate record; long names and program titles shrink or wrap to fit, never cut off.
 * The PDF libraries load only when a certificate is made.
 */
import { instituteInfo } from '../data/instituteData';
import { printPdf } from './pdfPrint';

export type Doc = import('jspdf').jsPDF;
export type RGB = [number, number, number];

export interface CertificateData {
  number: string;
  holderName: string;
  programName: string;
  programDuration: string | null;
  completionDate: string; // YYYY-MM-DD
  issuedAt: string;       // ISO
  grade: string | null;
  /** What the QR code opens: the public verification page of this certificate. */
  verifyUrl: string;
  /** The holder's photo (3:4 portrait JPEG data URL), or null for none. */
  photo?: string | null;
}

const PAGE_W = 297;
const PAGE_H = 210;
const CX = PAGE_W / 2;

export const INK: RGB = [22, 20, 17];
export const GOLD: RGB = [176, 138, 30];        // borders, seal (prints well on office printers)
export const GOLD_DEEP: RGB = [140, 106, 18];   // gold text: dark enough to read
export const GOLD_SOFT: RGB = [222, 196, 120];
export const MUTED: RGB = [95, 90, 82];
export const PAPER: RGB = [255, 253, 247];

/** Latin text only for the built-in fonts; other scripts go through drawScriptText. */
export const LATIN = /^[\x20-\x7E -ɏ–—’•]*$/;
export const tidy = (v: string | null | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();

export const formatLongDate = (value: string) => {
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

// ── Assets ────────────────────────────────────────────────────────────────────

let logoPromise: Promise<string | null> | null = null;

/** The institute logo, cut to its round badge (the file has black corners) as a sharp PNG. */
export function loadRoundLogo(): Promise<string | null> {
  logoPromise ??= (async () => {
    try {
      const res = await fetch('/images/dareLogo.jpeg');
      if (!res.ok) return null;
      const url = URL.createObjectURL(await res.blob());
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = reject;
          i.src = url;
        });
        const size = 900;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d')!;
        // The badge circle inside the 1080 px square (measured from the logo file).
        const s = img.naturalWidth / 1080;
        const cx = 540 * s, cy = 527 * s, r = 506 * s;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, cx - r, cy - r, 2 * r, 2 * r, 0, 0, size, size);
        return canvas.toDataURL('image/png');
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      return null;
    }
  })();
  return logoPromise;
}

/**
 * Text in a script the built-in PDF fonts lack (e.g. a name in Ge'ez letters): drawn with the
 * device's fonts at high resolution and placed as an image, centred at (x, baseline y).
 */
export function drawScriptText(doc: Doc, text: string, x: number, y: number, sizePt: number, maxW: number, color: RGB, italic = false, align: 'center' | 'left' = 'center') {
  const scale = 12; // px per mm → ~300 dpi
  const sizeMm = sizePt * 0.3528;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `${italic ? 'italic ' : ''}700 ${sizeMm * scale}px "Noto Serif Ethiopic", "Nyala", "Abyssinica SIL", "Times New Roman", serif`;
  ctx.font = font;
  let width = ctx.measureText(text).width / scale;
  let size = sizeMm;
  if (width > maxW) { size *= maxW / width; width = maxW; }
  const hMm = size * 1.5;
  canvas.width = Math.ceil(width * scale) + 8;
  canvas.height = Math.ceil(hMm * scale);
  ctx.font = font.replace(`${sizeMm * scale}px`, `${size * scale}px`);
  ctx.fillStyle = `rgb(${color.join(',')})`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, 4, size * 1.1 * scale);
  const left = align === 'center' ? x - canvas.width / scale / 2 : x - 4 / scale;
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', left, y - size * 1.1, canvas.width / scale, canvas.height / scale);
}

// ── Drawing helpers ───────────────────────────────────────────────────────────

/** Letter-spaced text centred on x (jsPDF's own centring ignores letter spacing). */
export function centredSpaced(doc: Doc, text: string, x: number, y: number, charSpace: number) {
  const w = doc.getTextWidth(text) + charSpace * Math.max(0, text.length - 1);
  doc.text(text, x - w / 2, y, { charSpace });
}

/** Largest font size (pt) ≤ max at which every line fits in maxW mm; never below min. */
export function fitSize(doc: Doc, lines: string[], max: number, min: number, maxW: number): number {
  let size = max;
  while (size > min) {
    doc.setFontSize(size);
    if (lines.every(l => doc.getTextWidth(l) <= maxW)) return size;
    size -= 0.5;
  }
  return min;
}

/** Split text into at most two balanced lines at a space. */
function twoLines(text: string): string[] {
  const words = text.split(' ');
  if (words.length < 2) return [text];
  let best = [text], bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) { bestDiff = diff; best = [a, b]; }
  }
  return best;
}

/** Fit text in up to two lines: one line if it fits at a good size, else two. */
function layoutText(doc: Doc, text: string, max: number, min: number, maxW: number, twoLineMin: number) {
  const one = fitSize(doc, [text], max, min, maxW);
  doc.setFontSize(one);
  if (doc.getTextWidth(text) <= maxW && one >= twoLineMin) return { lines: [text], size: one };
  const two = twoLines(text);
  return { lines: two, size: fitSize(doc, two, max, min, maxW) };
}

export function diamond(doc: Doc, x: number, y: number, r: number, color: RGB) {
  doc.setFillColor(...color);
  doc.lines([[r, r], [-r, r], [-r, -r], [r, -r]], x, y - r, [1, 1], 'F', true);
}

/** Gold rule with a small diamond in the middle. */
export function ornamentRule(doc: Doc, y: number, half: number, cx = CX) {
  doc.setDrawColor(...GOLD).setLineWidth(0.3);
  doc.line(cx - half, y, cx - 3.2, y);
  doc.line(cx + 3.2, y, cx + half, y);
  diamond(doc, cx, y, 1.6, GOLD);
  diamond(doc, cx - half - 1.6, y, 0.7, GOLD);
  diamond(doc, cx + half + 1.6, y, 0.7, GOLD);
}

/** Page background, the black-and-gold border and corner ornaments (any page size). */
export function frame(doc: Doc, W = PAGE_W, H = PAGE_H) {
  doc.setFillColor(...PAPER).rect(0, 0, W, H, 'F');
  // Outer band, a fine inner line, and corner ornaments.
  doc.setDrawColor(...INK).setLineWidth(1.6).rect(7, 7, W - 14, H - 14, 'S');
  doc.setDrawColor(...GOLD).setLineWidth(0.6).rect(9.6, 9.6, W - 19.2, H - 19.2, 'S');
  doc.setDrawColor(...GOLD).setLineWidth(0.2).rect(11.4, 11.4, W - 22.8, H - 22.8, 'S');

  const corner = (x: number, y: number, sx: number, sy: number) => {
    doc.setDrawColor(...GOLD).setLineWidth(0.45);
    doc.line(x, y + sy * 16, x, y);
    doc.line(x, y, x + sx * 16, y);
    doc.setLineWidth(0.2);
    doc.line(x + sx * 2.2, y + sy * 10, x + sx * 2.2, y + sy * 2.2);
    doc.line(x + sx * 2.2, y + sy * 2.2, x + sx * 10, y + sy * 2.2);
    diamond(doc, x + sx * 5, y + sy * 5, 1.4, GOLD);
  };
  const m = 14.2;
  corner(m, m, 1, 1);
  corner(W - m, m, -1, 1);
  corner(m, H - m, 1, -1);
  corner(W - m, H - m, -1, -1);
}

/**
 * A passport-style photo (3:4) in a white mat with a gold frame: used on the certificate and the
 * transcript. (x, y) is the top-left of the frame.
 */
export function framedPhoto(doc: Doc, photo: string, x: number, y: number, w: number) {
  const h = w * (4 / 3);
  doc.setFillColor(255, 255, 255).setDrawColor(...GOLD).setLineWidth(0.5).rect(x, y, w, h, 'FD');
  doc.setDrawColor(...GOLD).setLineWidth(0.15).rect(x + 1.1, y + 1.1, w - 2.2, h - 2.2, 'S');
  doc.addImage(photo, 'JPEG', x + 1.6, y + 1.6, w - 3.2, h - 3.2, undefined, 'SLOW');
}

/** The institute seal: a gold rosette with the institute's name around it. */
export function seal(doc: Doc, x: number, y: number) {
  const R = 15.5;
  const points = 60;
  const pts: [number, number][] = [];
  for (let i = 0; i <= points * 2; i++) {
    const a = (Math.PI * i) / points;
    const r = i % 2 === 0 ? R + 1.1 : R;
    pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
  }
  const deltas = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
  doc.setFillColor(...GOLD);
  doc.lines(deltas, pts[0][0], pts[0][1], [1, 1], 'F', true);

  doc.setDrawColor(...PAPER).setLineWidth(0.35).circle(x, y, R - 1.4, 'S');
  doc.setLineWidth(0.25).circle(x, y, R - 6.3, 'S');

  // Lettering around the ring, reading clockwise from the top.
  const ring = `${tidy(instituteInfo.nameShort).toUpperCase()} • OFFICIAL SEAL • ${tidy(instituteInfo.nameShort).toUpperCase()} • `;
  doc.setFont('helvetica', 'bold').setFontSize(5.2).setTextColor(...PAPER);
  const chars = [...ring];
  const step = 360 / chars.length;
  const rText = R - 5.2;
  chars.forEach((ch, i) => {
    const deg = 90 - i * step;
    const a = (deg * Math.PI) / 180;
    const w = doc.getTextWidth(ch);
    const tx = Math.sin(a), ty = Math.cos(a); // reading direction (clockwise)
    const px = x + rText * Math.cos(a) - (w / 2) * tx;
    const py = y - rText * Math.sin(a) - (w / 2) * ty;
    doc.text(ch, px, py, { angle: deg - 90 });
  });

  doc.setFont('times', 'bold').setFontSize(11).setTextColor(...PAPER);
  doc.text('DARE', x, y + 1.2, { align: 'center' });
  doc.setFont('helvetica', 'bold').setFontSize(3.8);
  centredSpaced(doc, 'CERTIFIED', x, y + 4.6, 0.5);
  diamond(doc, x, y - 4.2, 0.9, PAPER);
}

export function signature(doc: Doc, x: number, y: number, title: string) {
  doc.setDrawColor(...INK).setLineWidth(0.3).line(x - 29, y, x + 29, y);
  doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(...INK);
  centredSpaced(doc, title.toUpperCase(), x, y + 5, 0.6);
  doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(...MUTED);
  doc.text(tidy(instituteInfo.nameShort), x, y + 8.6, { align: 'center' });
}

// ── The certificate ───────────────────────────────────────────────────────────

function drawCertificate(doc: Doc, c: CertificateData, logo: string | null, qr: string | null, GState: typeof import('jspdf').GState) {
  frame(doc);

  // Watermark: the badge, very faint, behind the text.
  if (logo) {
    doc.saveGraphicsState();
    doc.setGState(new GState({ opacity: 0.045 }));
    doc.addImage(logo, 'PNG', CX - 52, 52, 104, 104, 'logo', 'SLOW');
    doc.restoreGraphicsState();
  }

  // Header: logo, institute name, place.
  if (logo) doc.addImage(logo, 'PNG', CX - 11, 16.5, 22, 22, 'logo', 'SLOW');
  doc.setFont('helvetica', 'bold').setTextColor(...INK);
  const name = tidy(instituteInfo.nameEn).toUpperCase();
  doc.setFontSize(fitSize(doc, [name], 11.5, 8, 200));
  centredSpaced(doc, name, CX, 45.5, 0.9);
  doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...MUTED);
  centredSpaced(doc, tidy(instituteInfo.locationEn), CX, 50.3, 0.3);

  // Title.
  doc.setFont('times', 'bold').setFontSize(34).setTextColor(...INK);
  centredSpaced(doc, 'CERTIFICATE', CX, 66, 3.2);
  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...GOLD_DEEP);
  centredSpaced(doc, 'OF COMPLETION', CX, 73.5, 3.4);
  ornamentRule(doc, 79, 34);

  // Body: measured first, then centred between the title and the footer (y 84 … 150).
  const holder = tidy(c.holderName) || '—';
  const program = tidy(c.programName) || '—';
  // With a photo on the left, the centred text keeps clear of it.
  const photo = c.photo ?? null;
  const nameMaxW = photo ? 184 : 226;
  const progMaxW = photo ? 180 : 210;
  const holderLatin = LATIN.test(holder);
  const programLatin = LATIN.test(program);

  // Try roomy sizes first; tighten until the whole body ends above the footer (y ≤ 149.5).
  const tiers = [
    { name: 40, prog: 21, gaps: [15, 13, 10.5, 9.5] },
    { name: 34, prog: 19, gaps: [14, 12, 10, 9] },
    { name: 30, prog: 17, gaps: [13, 11.5, 9.5, 8.5] },
    { name: 26, prog: 15, gaps: [12.5, 11, 9, 8] },
  ];
  const measure = (t: typeof tiers[number]) => {
    doc.setFont('times', 'bolditalic');
    const nameFit = holderLatin ? layoutText(doc, holder, t.name, 20, nameMaxW, Math.min(30, t.name)) : { lines: [holder], size: Math.min(34, t.name) };
    doc.setFontSize(nameFit.size);
    const nameW = holderLatin ? Math.max(...nameFit.lines.map(l => doc.getTextWidth(l))) : 120;
    doc.setFont('times', 'bold');
    const progFit = programLatin ? layoutText(doc, program, t.prog, 12, progMaxW, Math.min(17, t.prog)) : { lines: [program], size: Math.min(19, t.prog) };
    const nameLh = nameFit.size * 0.3528 * 1.12;
    const progLh = progFit.size * 0.3528 * 1.15;
    const extra = (nameFit.lines.length - 1) * nameLh + (progFit.lines.length - 1) * progLh;
    const height = t.gaps.reduce((a, b) => a + b, 0) + extra;
    const top = 84 + Math.max(0, (66 - height - 5) / 2) + 4;
    return { ...t, nameFit, nameW, progFit, nameLh, progLh, top, end: top + height };
  };
  const fit = tiers.map(measure).find(m => m.end <= 149.5) ?? measure(tiers[tiers.length - 1]);
  const { nameFit, nameW, progFit, nameLh, progLh } = fit;
  const [gName, gStatement, gProgram, gDetails] = fit.gaps;
  let y = fit.top;

  doc.setFont('times', 'italic').setFontSize(13).setTextColor(...MUTED);
  doc.text('This is to certify that', CX, y, { align: 'center' });

  // The holder's name: the centrepiece. Shrinks, then wraps, to fit.
  y += gName;
  if (holderLatin) {
    doc.setFont('times', 'bolditalic').setFontSize(nameFit.size).setTextColor(...INK);
    nameFit.lines.forEach((l, i) => doc.text(l, CX, y + i * nameLh, { align: 'center' }));
    y += (nameFit.lines.length - 1) * nameLh;
  } else {
    drawScriptText(doc, holder, CX, y, nameFit.size, nameMaxW, INK, true);
  }
  const rule = Math.min(photo ? 190 : 236, Math.max(130, nameW + 18)) / 2;
  doc.setDrawColor(...GOLD).setLineWidth(0.4).line(CX - rule, y + 4.5, CX + rule, y + 4.5);

  y += gStatement;
  doc.setFont('times', 'italic').setFontSize(12).setTextColor(...MUTED);
  doc.text('has successfully completed the professional training program in', CX, y, { align: 'center' });

  // Program.
  y += gProgram;
  if (programLatin) {
    doc.setFont('times', 'bold').setFontSize(progFit.size).setTextColor(...GOLD_DEEP);
    progFit.lines.forEach((l, i) => doc.text(l, CX, y + i * progLh, { align: 'center' }));
    y += (progFit.lines.length - 1) * progLh;
  } else {
    drawScriptText(doc, program, CX, y, progFit.size, progMaxW, GOLD_DEEP);
  }

  // Details: duration, grade, completion date.
  const details = [
    tidy(c.programDuration) && `Duration: ${tidy(c.programDuration)}`,
    tidy(c.grade) && `Grade: ${tidy(c.grade)}`,
    `Completed on ${formatLongDate(c.completionDate)}`,
  ].filter(Boolean).join('   •   ');
  y += gDetails;
  doc.setFont('helvetica', 'normal').setTextColor(...INK);
  doc.setFontSize(fitSize(doc, [details], 9.5, 7, photo ? 184 : 220));
  doc.text(details, CX, y, { align: 'center' });

  // The holder's photo: left of the text, level with the name block.
  if (photo) {
    const pw = 30, ph = 40;
    const nameTop = fit.top + gName - nameFit.size * 0.3528;
    const py = Math.min(Math.max(84, nameTop - 6), 150 - ph);
    framedPhoto(doc, photo, 22, py, pw);
  }

  // Footer: signatures either side of the seal; QR and certificate number at the edges.
  signature(doc, 97, 176, 'Institute Director');
  signature(doc, 200, 176, 'Head of Training');
  seal(doc, CX, 170);

  if (qr) {
    doc.setFillColor(255, 255, 255).rect(253.5, 153.5, 25, 25, 'F');
    doc.addImage(qr, 'PNG', 254.5, 154.5, 23, 23);
    doc.setFont('helvetica', 'bold').setFontSize(5.8).setTextColor(...INK);
    centredSpaced(doc, 'SCAN TO VERIFY', 266, 182, 0.35);
  }

  doc.setFont('helvetica', 'normal').setFontSize(6.3).setTextColor(...MUTED);
  doc.text('CERTIFICATE NO.', 19, 176.5, { charSpace: 0.4 });
  doc.setFont('courier', 'bold').setFontSize(9).setTextColor(...INK);
  doc.text(c.number, 19, 181);
  doc.setFont('helvetica', 'normal').setFontSize(6.3).setTextColor(...MUTED);
  doc.text(`Issued ${formatLongDate(c.issuedAt)}`, 19, 185);

  // Bottom line: how to verify.
  doc.setFont('helvetica', 'normal').setFontSize(6).setTextColor(...MUTED);
  const host = (() => { try { return new URL(c.verifyUrl).host; } catch { return ''; } })();
  doc.text(
    `The authenticity of this certificate can be confirmed by scanning the QR code with a phone camera${host ? ` (${host})` : ''}. Any alteration renders it invalid.`,
    CX, 194, { align: 'center' },
  );
}

/** Build the certificate PDF (one A4 landscape page per certificate). */
export async function buildCertificatePdf(certs: CertificateData[]): Promise<Doc> {
  const [{ jsPDF, GState }, QR, logo] = await Promise.all([import('jspdf'), import('qrcode'), loadRoundLogo()]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  doc.viewerPreferences({ PrintScaling: 'None' });
  doc.setProperties({
    title: certs.length === 1 ? `Certificate ${certs[0].number}` : 'Certificates',
    subject: 'Certificate of Completion',
    author: tidy(instituteInfo.nameEn),
    creator: tidy(instituteInfo.nameEn),
  });
  for (let i = 0; i < certs.length; i++) {
    if (i > 0) doc.addPage('a4', 'landscape');
    const qr = await QR.default.toDataURL(certs[i].verifyUrl, {
      margin: 0, width: 600, errorCorrectionLevel: 'M', color: { dark: '#16140f', light: '#ffffff' },
    }).catch(() => null);
    drawCertificate(doc, certs[i], logo, qr, GState);
  }
  return doc;
}

const fileSafe = (s: string) => s.replace(/[^A-Za-z0-9-]+/g, '_').replace(/^_|_$/g, '');

export const certificateFileName = (c: CertificateData) =>
  `Certificate_${fileSafe(c.number)}_${fileSafe(c.holderName) || 'holder'}.pdf`;

export async function downloadCertificate(c: CertificateData): Promise<void> {
  (await buildCertificatePdf([c])).save(certificateFileName(c));
}

export async function printCertificate(c: CertificateData): Promise<void> {
  await printPdf(await buildCertificatePdf([c]), `Certificate ${c.number}`, certificateFileName(c));
}

/** A blob URL of the PDF, for an exact on-screen preview. Revoke it when done. */
export async function certificatePreviewUrl(c: CertificateData): Promise<string> {
  return URL.createObjectURL((await buildCertificatePdf([c])).output('blob'));
}
