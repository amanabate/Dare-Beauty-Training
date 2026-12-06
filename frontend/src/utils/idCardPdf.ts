/**
 * Draws student ID cards as PDFs: the standard ID-1 / CR80 card size (85.6 × 53.98 mm, the size
 * of a bank card), front and back, always printed at that real size. Three layouts:
 *  - 'a4':        A4 paper, each card's front and back side by side, 4 cards per sheet: any office
 *                 printer, single-sided; cut out both sides and laminate them together (default);
 *  - 'a4-duplex': A4, 8 cards per sheet with cut guides; each sheet of fronts is followed by its
 *                 backs, mirrored, so double-sided (long-edge) printing lines them up;
 *  - 'card':      one card per page (front, then back): only for plastic ID card printers.
 * Every PDF asks the viewer not to scale it, so the card comes out at 85.6 × 54 mm.
 * The PDF libraries load only when a card is made.
 */
import type { IdCard, IdCardStudent } from '../data/idCardsApi';
import { instituteInfo } from '../data/instituteData';

export const CARD_W = 85.6;
export const CARD_H = 53.98;

export type CardLayout = 'a4' | 'a4-duplex' | 'card';

export interface CardData {
  student: IdCardStudent;
  card: IdCard;
  /** JPEG data URL (3:4), or null for the initials placeholder. */
  photo: string | null;
}

type RGB = [number, number, number];
export const INK: RGB = [17, 17, 17];
export const GOLD: RGB = [201, 162, 39];
export const GOLD_LIGHT: RGB = [233, 195, 73];
export const MUTED: RGB = [112, 108, 100];
export const CREAM: RGB = [248, 244, 233];

export const STATUS_COLOR: Record<string, RGB> = {
  Active: [22, 128, 61],
  Graduated: [29, 78, 216],
  'At Risk': [180, 105, 0],
  Suspended: [185, 28, 28],
  Withdrawn: [100, 100, 100],
};
export const statusColor = (status: string): RGB => STATUS_COLOR[status] ?? MUTED;

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('') || '?';

export const formatIssued = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/** The built-in PDF font only has Latin letters: drop anything else rather than print boxes. */
const clean = (v: string | null | undefined) => (v ?? '').replace(/[^\x20-\x7E -ɏ–—•]/g, '').replace(/\s+/g, ' ').trim();

/** What the QR code on the back holds: the card number and student ID, for scanning at the office. */
export const cardQrText = (c: CardData) => `DBI-ID|${c.card.cardNumber}|${c.student.id}`;

let assets: Promise<{ logo: string | null }> | null = null;
function loadAssets() {
  assets ??= fetch('/images/dareLogo.jpeg')
    .then(r => (r.ok ? r.blob() : null))
    .then(blob => blob && new Promise<string | null>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    }))
    .catch(() => null)
    .then(logo => ({ logo }));
  return assets;
}

type Doc = import('jspdf').jsPDF;

/** Right-aligned text with letter spacing (jsPDF's own right-align ignores the spacing). */
function textRightSpaced(doc: Doc, text: string, right: number, y: number, charSpace: number) {
  const width = doc.getTextWidth(text) + charSpace * Math.max(0, text.length - 1);
  doc.text(text, right - width, y, { charSpace });
}

function drawFront(doc: Doc, c: CardData, ox: number, oy: number, logo: string | null) {
  const W = CARD_W;
  const H = CARD_H;
  const X = (v: number) => ox + v;
  const Y = (v: number) => oy + v;

  doc.setFillColor(255, 255, 255).rect(X(0), Y(0), W, H, 'F');

  // Header
  doc.setFillColor(...INK).rect(X(0), Y(0), W, 12.5, 'F');
  doc.setFillColor(...GOLD_LIGHT).rect(X(0), Y(12.5), W, 0.7, 'F');
  let tx = 3.5;
  if (logo) {
    try { doc.addImage(logo, 'JPEG', X(2.6), Y(1.75), 9, 9); tx = 13.6; } catch { /* without the logo */ }
  }
  doc.setFont('helvetica', 'bold').setFontSize(8.2).setTextColor(255, 255, 255).text('DARE BEAUTY INSTITUTE', X(tx), Y(6.1));
  doc.setFont('helvetica', 'normal').setFontSize(4.6).setTextColor(...GOLD_LIGHT).text('HAIR & BEAUTY TRAINING', X(tx), Y(9.5), { charSpace: 0.25 });
  doc.setFont('helvetica', 'bold').setFontSize(5).setTextColor(...GOLD_LIGHT);
  textRightSpaced(doc, 'STUDENT ID CARD', X(W - 3.5), Y(6.1), 0.2);
  doc.setFont('helvetica', 'normal').setFontSize(4.6).setTextColor(255, 255, 255).text(clean(c.card.academicYear), X(W - 3.5), Y(9.5), { align: 'right' });

  // Photo (3:4), or initials when there is none
  const px = 4.5, py = 16, pw = 20, ph = 26.7;
  if (c.photo) {
    try { doc.addImage(c.photo, 'JPEG', X(px), Y(py), pw, ph); } catch { c = { ...c, photo: null }; }
  }
  if (!c.photo) {
    doc.setFillColor(...CREAM).rect(X(px), Y(py), pw, ph, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(...GOLD).text(initials(clean(c.student.name)), X(px + pw / 2), Y(py + ph / 2 + 2), { align: 'center' });
  }
  doc.setDrawColor(...GOLD).setLineWidth(0.35).rect(X(px), Y(py), pw, ph, 'S');

  // Details
  const x0 = 28.5;
  const maxW = W - x0 - 3.5;
  doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...INK);
  const nameLines: string[] = (doc.splitTextToSize(clean(c.student.name).toUpperCase(), maxW) as string[]).slice(0, 2);
  let y = 18.8;
  doc.text(nameLines, X(x0), Y(y), { lineHeightFactor: 1.12 });
  y += (nameLines.length - 1) * 3.6;

  const label = (text: string, lx: number, ly: number) =>
    doc.setFont('helvetica', 'normal').setFontSize(4.2).setTextColor(...MUTED).text(text, X(lx), Y(ly), { charSpace: 0.2 });

  y += 3.8;
  label('STUDENT ID', x0, y);
  doc.setFont('courier', 'bold').setFontSize(8).setTextColor(...INK).text(clean(c.student.id), X(x0), Y(y + 3));

  y += 6.2;
  label('PROGRAM', x0, y);
  doc.setFont('helvetica', 'bold').setFontSize(6.2).setTextColor(...INK);
  const programLines: string[] = (doc.splitTextToSize(clean(c.student.program) || '-', maxW) as string[]).slice(0, 2);
  doc.text(programLines, X(x0), Y(y + 2.9), { lineHeightFactor: 1.15 });
  y += (programLines.length - 1) * 2.75;

  y += 6.2;
  label('ACADEMIC YEAR', x0, y);
  doc.setFont('helvetica', 'bold').setFontSize(6.6).setTextColor(...INK).text(clean(c.card.academicYear), X(x0), Y(y + 3));
  const sx = x0 + 26;
  label('STATUS', sx, y);
  const status = clean(c.student.status).toUpperCase();
  doc.setFont('helvetica', 'bold').setFontSize(4.8);
  const pillW = doc.getTextWidth(status) + 3;
  doc.setFillColor(...statusColor(c.student.status)).roundedRect(X(sx), Y(y + 0.75), pillW, 3, 0.8, 0.8, 'F');
  doc.setTextColor(255, 255, 255).text(status, X(sx + 1.5), Y(y + 2.95));

  // Footer
  doc.setFillColor(...CREAM).rect(X(0), Y(H - 6.5), W, 5.5, 'F');
  doc.setFillColor(...GOLD_LIGHT).rect(X(0), Y(H - 1), W, 1, 'F');
  doc.setFont('helvetica', 'normal').setFontSize(4.4).setTextColor(...MUTED);
  doc.text(`Card No. ${clean(c.card.cardNumber)}`, X(4.5), Y(H - 3.2));
  doc.text(`Issued ${formatIssued(c.card.issuedAt)}`, X(W - 3.5), Y(H - 3.2), { align: 'right' });
}

function drawBack(doc: Doc, c: CardData, ox: number, oy: number, qr: string | null) {
  const W = CARD_W;
  const H = CARD_H;
  const X = (v: number) => ox + v;
  const Y = (v: number) => oy + v;

  doc.setFillColor(255, 255, 255).rect(X(0), Y(0), W, H, 'F');
  doc.setFillColor(...INK).rect(X(0), Y(0), W, 7, 'F');
  doc.setFillColor(...GOLD_LIGHT).rect(X(0), Y(7), W, 0.6, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(6).setTextColor(255, 255, 255).text('DARE BEAUTY INSTITUTE', X(4.5), Y(4.6));
  doc.setFont('helvetica', 'normal').setFontSize(4.4).setTextColor(...GOLD_LIGHT);
  textRightSpaced(doc, 'STUDENT IDENTITY CARD', X(W - 3.5), Y(4.6), 0.2);

  const textW = 55;
  let y = 11.5;
  doc.setFont('helvetica', 'bold').setFontSize(4.6).setTextColor(...INK).text('TERMS OF USE', X(4.5), Y(y), { charSpace: 0.2 });
  y += 2.6;
  doc.setFont('helvetica', 'normal').setFontSize(4.5).setTextColor(60, 60, 60);
  const terms = doc.splitTextToSize(
    'This card is the property of Dare Beauty Institute. It identifies the holder as a registered student, must be carried on institute premises and shown on request, and is not transferable. Report a lost card to the office immediately.',
    textW,
  ) as string[];
  doc.text(terms, X(4.5), Y(y), { lineHeightFactor: 1.3 });
  y += terms.length * 2.1 + 2.2;

  doc.setFont('helvetica', 'bold').setFontSize(4.6).setTextColor(...INK).text('IF FOUND, PLEASE RETURN TO', X(4.5), Y(y), { charSpace: 0.2 });
  y += 2.6;
  doc.setFont('helvetica', 'normal').setFontSize(4.5).setTextColor(60, 60, 60);
  const contact = [
    ...(doc.splitTextToSize(clean(instituteInfo.locationEn), textW) as string[]),
    `Tel ${clean(instituteInfo.phonePrimary)}  •  ${clean(instituteInfo.email)}`,
  ];
  doc.text(contact, X(4.5), Y(y), { lineHeightFactor: 1.3 });

  // QR code (card number + student ID)
  const qs = 19;
  const qx = W - 3.5 - qs;
  if (qr) {
    try { doc.addImage(qr, 'PNG', X(qx), Y(10), qs, qs); } catch { /* without the code */ }
  }
  doc.setFont('courier', 'bold').setFontSize(4.6).setTextColor(...INK).text(clean(c.card.cardNumber), X(qx + qs / 2), Y(31.6), { align: 'center' });

  // Signature and validity
  const sy = H - 8.5;
  doc.setDrawColor(150, 150, 150).setLineWidth(0.2).line(X(4.5), Y(sy), X(34), Y(sy));
  doc.setFont('helvetica', 'normal').setFontSize(4.2).setTextColor(...MUTED).text('Authorized signature', X(4.5), Y(sy + 2.4));
  doc.text(`Valid for academic year ${clean(c.card.academicYear)}`, X(W - 3.5), Y(sy + 2.4), { align: 'right' });
  doc.setFillColor(...GOLD_LIGHT).rect(X(0), Y(H - 1), W, 1, 'F');
}

/** Builds the PDF for these cards. */
export async function buildIdCardsPdf(cards: CardData[], layout: CardLayout): Promise<Doc> {
  const [{ jsPDF }, QR, { logo }] = await Promise.all([import('jspdf'), import('qrcode'), loadAssets()]);
  const qrs = await Promise.all(cards.map(c =>
    QR.default.toDataURL(cardQrText(c), { margin: 0, width: 240, errorCorrectionLevel: 'M' }).catch(() => null),
  ));

  if (layout === 'card') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [CARD_W, CARD_H], compress: true });
    doc.viewerPreferences({ PrintScaling: 'None' });
    cards.forEach((c, i) => {
      if (i > 0) doc.addPage([CARD_W, CARD_H], 'landscape');
      drawFront(doc, c, 0, 0, logo);
      doc.addPage([CARD_W, CARD_H], 'landscape');
      drawBack(doc, c, 0, 0, qrs[i]);
    });
    return doc;
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  // Ask the print dialog for "Actual size" rather than "Fit to page".
  doc.viewerPreferences({ PrintScaling: 'None' });
  const guide = (x: number, y: number) => doc.setDrawColor(205, 205, 205).setLineWidth(0.1).rect(x - 0.4, y - 0.4, CARD_W + 0.8, CARD_H + 0.8, 'S');
  const note = (text: string, y: number) => doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(...MUTED).text(text, 105, y, { align: 'center' });

  if (layout === 'a4') {
    // Front | back on each row, 4 cards per sheet, real size.
    const gapX = 6, gapY = 12, perSheet = 4;
    const left = (210 - 2 * CARD_W - gapX) / 2;
    const top = 22;
    for (let start = 0; start < cards.length; start += perSheet) {
      if (start > 0) doc.addPage('a4', 'portrait');
      note('Student ID cards - real size 85.6 x 54 mm. Print at 100% ("Actual size"), cut along the grey lines,', top - 10);
      note('then place each front and back together and laminate.', top - 6.5);
      cards.slice(start, start + perSheet).forEach((c, i) => {
        const y = top + i * (CARD_H + gapY);
        guide(left, y);
        drawFront(doc, c, left, y, logo);
        guide(left + CARD_W + gapX, y);
        drawBack(doc, c, left + CARD_W + gapX, y, qrs[start + i]);
      });
    }
    return doc;
  }

  // A4 double-sided: 2 × 4 cards, fronts then (mirrored) backs.
  const cols = 2, rows = 4, gap = 8;
  const left = (210 - cols * CARD_W - (cols - 1) * gap) / 2;
  const top = (297 - rows * CARD_H - (rows - 1) * gap) / 2;
  const per = cols * rows;
  const at = (col: number, row: number) => [left + col * (CARD_W + gap), top + row * (CARD_H + gap)] as const;

  for (let start = 0; start < cards.length; start += per) {
    const sheet = cards.slice(start, start + per);
    if (start > 0) doc.addPage('a4', 'portrait');
    sheet.forEach((c, i) => {
      const [x, y] = at(i % cols, Math.floor(i / cols));
      guide(x, y);
      drawFront(doc, c, x, y, logo);
    });
    note('Student ID cards - fronts. Print double-sided at 100% (flip on long edge), then cut along the grey lines.', top - 6);
    doc.addPage('a4', 'portrait');
    sheet.forEach((c, i) => {
      // Mirrored left↔right so each back lands behind its front when printed double-sided.
      const [x, y] = at(cols - 1 - (i % cols), Math.floor(i / cols));
      guide(x, y);
      drawBack(doc, c, x, y, qrs[start + i]);
    });
  }
  return doc;
}

const fileSafe = (s: string) => s.replace(/[^A-Za-z0-9-]+/g, '_').replace(/^_|_$/g, '');

export function idCardsFileName(cards: CardData[]): string {
  const date = new Date().toISOString().slice(0, 10);
  return cards.length === 1
    ? `ID_Card_${fileSafe(cards[0].student.id)}_${fileSafe(cards[0].student.name)}.pdf`
    : `Student_ID_Cards_${cards.length}_${date}.pdf`;
}

/** Download the cards as one PDF. */
export async function downloadIdCards(cards: CardData[], layout: CardLayout): Promise<void> {
  const doc = await buildIdCardsPdf(cards, layout);
  doc.save(idCardsFileName(cards));
}

/**
 * Open the print dialog for the cards. Prints from a hidden frame; if the browser cannot, the PDF
 * opens in a new tab (where its own Print button works), or downloads when pop-ups are blocked.
 */
export async function printIdCards(cards: CardData[], layout: CardLayout): Promise<void> {
  const doc = await buildIdCardsPdf(cards, layout);
  doc.setProperties({ title: cards.length === 1 ? `ID card ${cards[0].student.id}` : 'Student ID cards' });
  const url = URL.createObjectURL(doc.output('blob'));
  await new Promise<void>(resolve => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    const cleanup = () => setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
    const fallback = () => {
      if (!window.open(url, '_blank')) doc.save(idCardsFileName(cards));
    };
    frame.onload = () => {
      setTimeout(() => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } catch {
          fallback();
        }
        cleanup();
        resolve();
      }, 300);
    };
    frame.src = url;
    document.body.appendChild(frame);
  });
}
