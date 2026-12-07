/**
 * The academic transcript (practical assessment report) as an A4 portrait PDF, in the same
 * style as the certificate: black-and-gold border, round logo, gold seal and signatures.
 * Built from the student's record and their real assessments; a long list continues onto more
 * pages, and the signatures and seal always sit on the last one.
 */
import { instituteInfo } from '../data/instituteData';
import { printPdf } from './pdfPrint';
import {
  type Doc, type RGB, GOLD, GOLD_DEEP, INK, LATIN, MUTED,
  centredSpaced, drawScriptText, fitSize, formatLongDate, frame, framedPhoto, loadRoundLogo, ornamentRule, seal, signature, tidy,
} from './certificatePdf';

export interface TranscriptAssessment {
  unit: string;
  date: string; // YYYY-MM-DD
  score: number;
  maxScore: number;
  percent: number;
  competency: string;
}

export interface TranscriptData {
  student: {
    id: string;
    name: string;
    program: string;
    duration: string | null;
    regDate: string | null;
    status: string | null;
    attendance: number | null;
    competency: string | null;
  };
  assessments: TranscriptAssessment[];
  /** The student's valid certificate, if any: shown with its QR code. */
  certificate?: { number: string; verifyUrl: string } | null;
  /** The student's photo (3:4 portrait JPEG data URL), or null for none. */
  photo?: string | null;
}

const W = 210;
const H = 297;
const CX = W / 2;
const LEFT = 21;
const RIGHT = W - 21;
const ROW_BG: RGB = [250, 244, 228];

/** Same thresholds as the server (Assessment::competencyFor). */
export const competencyFor = (percent: number) =>
  percent >= 90 ? 'Highly Competent' : percent >= 75 ? 'Competent' : 'Developing Competence';

export function transcriptSummary(t: TranscriptData) {
  const n = t.assessments.length;
  const average = n ? Math.round(t.assessments.reduce((a, r) => a + r.percent, 0) / n) : null;
  return { count: n, average, competency: average === null ? (t.student.competency || null) : competencyFor(average) };
}

const fmtScore = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const shortDate = (d: string) => {
  const x = new Date(`${d}T12:00:00`);
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

// Table columns (x positions and widths, mm).
const COLS = {
  no: { x: LEFT + 2, w: 8 },
  unit: { x: LEFT + 11, w: 74 },
  date: { x: LEFT + 87, w: 24 },
  score: { x: LEFT + 110, w: 17 },
  pct: { x: LEFT + 128, w: 12 },
  comp: { x: LEFT + 144, w: RIGHT - (LEFT + 144) - 1.5 },
};

function watermark(doc: Doc, logo: string | null, GState: typeof import('jspdf').GState) {
  if (!logo) return;
  doc.saveGraphicsState();
  doc.setGState(new GState({ opacity: 0.04 }));
  doc.addImage(logo, 'PNG', CX - 60, 95, 120, 120, 'logo', 'SLOW');
  doc.restoreGraphicsState();
}

function tableHeader(doc: Doc, y: number): number {
  doc.setFillColor(...INK).rect(LEFT, y, RIGHT - LEFT, 8, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(6.8).setTextColor(233, 195, 73);
  const t = (s: string, x: number, align: 'left' | 'right' = 'left') => doc.text(s, x, y + 5.3, { align, charSpace: 0.3 });
  t('NO.', COLS.no.x);
  t('PRACTICAL UNIT / MODULE', COLS.unit.x);
  t('DATE', COLS.date.x);
  t('SCORE', COLS.score.x + COLS.score.w, 'right');
  t('%', COLS.pct.x + COLS.pct.w, 'right');
  t('COMPETENCY', COLS.comp.x);
  return y + 8;
}

/** Header for continuation pages. */
function continuationHeader(doc: Doc, t: TranscriptData, logo: string | null): number {
  if (logo) doc.addImage(logo, 'PNG', LEFT + 1, 18, 12, 12, 'logo', 'SLOW');
  doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(...INK);
  doc.text(tidy(instituteInfo.nameEn).toUpperCase(), LEFT + 16, 22.5, { charSpace: 0.4 });
  doc.setFont('times', 'bold').setFontSize(11).setTextColor(...GOLD_DEEP);
  doc.text('Academic Transcript (continued)', LEFT + 16, 28);
  doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...MUTED);
  const who = `${t.student.id}`;
  doc.text(who, RIGHT, 22.5, { align: 'right' });
  if (LATIN.test(t.student.name)) doc.text(tidy(t.student.name), RIGHT, 28, { align: 'right' });
  doc.setDrawColor(...GOLD).setLineWidth(0.3).line(LEFT, 33, RIGHT, 33);
  return 38;
}

function studentPanel(doc: Doc, t: TranscriptData, y: number, qr: string | null): number {
  const s = t.student;
  const photo = t.photo ?? null;
  const h = 46;
  doc.setFillColor(...ROW_BG).setDrawColor(...GOLD).setLineWidth(0.3).rect(LEFT, y, RIGHT - LEFT, h, 'FD');

  const field = (label: string, value: string, x: number, yy: number, maxW: number, opts: { big?: boolean; mono?: boolean; color?: RGB } = {}) => {
    doc.setFont('helvetica', 'normal').setFontSize(6).setTextColor(...MUTED);
    doc.text(label.toUpperCase(), x, yy, { charSpace: 0.35 });
    const v = tidy(value) || '—';
    if (!LATIN.test(v)) {
      drawScriptText(doc, v, x, yy + 5, opts.big ? 12 : 9, maxW, opts.color ?? INK, false, 'left');
      return;
    }
    doc.setFont(opts.big ? 'times' : opts.mono ? 'courier' : 'helvetica', 'bold').setTextColor(...(opts.color ?? INK));
    doc.setFontSize(fitSize(doc, [v], opts.big ? 13 : 9, 6.5, maxW));
    doc.text(v, x, yy + 4.6);
  };

  // The photo on the left (passport style), then two columns of details, then the QR code.
  if (photo) framedPhoto(doc, photo, LEFT + 4, y + 4.5, 28.5);
  const c1 = photo ? LEFT + 38 : LEFT + 5;
  const right = qr ? RIGHT - 27 : RIGHT - 4;
  const c2 = photo ? LEFT + 100 : LEFT + 86;
  const w1 = c2 - c1 - 4;
  const w2 = right - c2;

  field('Student name', s.name, c1, y + 7, w1, { big: true });
  field('Student ID', s.id, c2, y + 7, w2, { mono: true });
  field('Program', s.program, c1, y + 17.5, w1);
  field('Duration', s.duration ?? '', c2, y + 17.5, w2);
  field('Registration date', s.regDate ? formatLongDate(s.regDate) : '', c1, y + 28, 32);
  field('Status', s.status ?? '', c1 + 35, y + 28, w1 - 35);
  const att = s.attendance;
  field('Attendance', att === null || att === undefined ? '' : `${att}%`, c2, y + 28, w2, { color: att !== null && att < 75 ? [180, 40, 40] : INK });
  field('Overall competency', transcriptSummary(t).competency ?? '', c1, y + 38.5, w1);
  if (t.certificate) field('Certificate No.', t.certificate.number, c2, y + 38.5, w2, { mono: true });

  if (qr) {
    doc.setFillColor(255, 255, 255).rect(RIGHT - 24, y + 5, 20, 20, 'F');
    doc.addImage(qr, 'PNG', RIGHT - 23.5, y + 5.5, 19, 19);
    doc.setFont('helvetica', 'bold').setFontSize(4.8).setTextColor(...INK);
    centredSpaced(doc, 'SCAN TO VERIFY', RIGHT - 14, y + 28.5, 0.25);
    doc.setFont('helvetica', 'normal').setFontSize(4.6).setTextColor(...MUTED);
    doc.text('the certificate', RIGHT - 14, y + 31.3, { align: 'center' });
  }
  return y + h;
}

function drawFooter(doc: Doc, issued: string) {
  signature(doc, 52, 262, 'Registrar');
  signature(doc, 158, 262, 'Head of Training');
  seal(doc, CX, 256);
  doc.setFont('helvetica', 'normal').setFontSize(6).setTextColor(...MUTED);
  doc.text(
    `Issued ${formatLongDate(issued)}. This transcript is valid only with the institute's signature and seal. Any alteration renders it invalid.`,
    CX, 279.5, { align: 'center' },
  );
}

function pageNumbers(doc: Doc) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(6).setTextColor(...MUTED);
    doc.text(`Page ${i} of ${n}`, CX, 284, { align: 'center' });
  }
}

/** Build the transcript PDF. */
export async function buildTranscriptPdf(t: TranscriptData): Promise<Doc> {
  const [{ jsPDF, GState }, QR, logo] = await Promise.all([import('jspdf'), import('qrcode'), loadRoundLogo()]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  doc.viewerPreferences({ PrintScaling: 'None' });
  doc.setProperties({
    title: `Academic Transcript ${t.student.id}`,
    subject: 'Academic Transcript & Practical Assessment Report',
    author: tidy(instituteInfo.nameEn),
    creator: tidy(instituteInfo.nameEn),
  });
  const qr = t.certificate?.verifyUrl
    ? await QR.default.toDataURL(t.certificate.verifyUrl, { margin: 0, width: 480, errorCorrectionLevel: 'M', color: { dark: '#16140f', light: '#ffffff' } }).catch(() => null)
    : null;
  const issued = new Date().toISOString();

  // ── First page header ──
  frame(doc, W, H);
  watermark(doc, logo, GState);
  if (logo) doc.addImage(logo, 'PNG', CX - 9.5, 17, 19, 19, 'logo', 'SLOW');
  doc.setFont('helvetica', 'bold').setTextColor(...INK);
  const inst = tidy(instituteInfo.nameEn).toUpperCase();
  doc.setFontSize(fitSize(doc, [inst], 9.5, 7, 150));
  centredSpaced(doc, inst, CX, 42, 0.6);
  doc.setFont('helvetica', 'normal').setFontSize(6.8).setTextColor(...MUTED);
  centredSpaced(doc, tidy(instituteInfo.locationEn), CX, 46.3, 0.2);
  doc.setFont('times', 'bold').setFontSize(22).setTextColor(...INK);
  centredSpaced(doc, 'ACADEMIC TRANSCRIPT', CX, 58, 1.6);
  doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(...GOLD_DEEP);
  centredSpaced(doc, 'PRACTICAL ASSESSMENT REPORT', CX, 64, 2.2);
  ornamentRule(doc, 69, 26, CX);

  let y = studentPanel(doc, t, 74, qr) + 7;

  // ── Results table ──
  doc.setFont('times', 'bold').setFontSize(11).setTextColor(...INK);
  doc.text('Practical assessment results', LEFT, y);
  y += 3;
  y = tableHeader(doc, y);

  const TABLE_BOTTOM = 270;      // pages that continue
  // The page with the summary (~28 mm) must stay clear of the seal (its top is at y ≈ 239).
  const LAST_BOTTOM = 208;
  const rows = [...t.assessments].sort((a, b) => a.date.localeCompare(b.date));

  if (!rows.length) {
    doc.setFont('helvetica', 'italic').setFontSize(8.5).setTextColor(...MUTED);
    doc.text('No practical assessments recorded yet.', CX, y + 7, { align: 'center' });
    y += 11;
  }

  doc.setFont('helvetica', 'normal').setFontSize(8);
  const laid = rows.map(r => {
    const latin = LATIN.test(r.unit);
    const unitLines: string[] = latin ? doc.splitTextToSize(tidy(r.unit) || '—', COLS.unit.w) : [r.unit];
    return { latin, unitLines, rowH: Math.max(7, 3.2 + unitLines.length * 3.6) };
  });
  const restHeight = laid.map((_, i) => laid.slice(i).reduce((a, l) => a + l.rowH, 0));

  rows.forEach((r, i) => {
    const { latin, unitLines, rowH } = laid[i];
    // When everything left fits on this page, this is the last page: stop early enough for the
    // summary, signatures and seal (the rest of the rows then move to the next page with them).
    const limit = y + restHeight[i] <= TABLE_BOTTOM ? LAST_BOTTOM : TABLE_BOTTOM;
    if (y + rowH > limit) {
      doc.addPage('a4', 'portrait');
      frame(doc, W, H);
      watermark(doc, logo, GState);
      y = tableHeader(doc, continuationHeader(doc, t, logo));
    }
    if (i % 2 === 1) doc.setFillColor(...ROW_BG).rect(LEFT, y, RIGHT - LEFT, rowH, 'F');
    const base = y + 4.6;
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...MUTED);
    doc.text(String(i + 1), COLS.no.x, base);
    doc.setTextColor(...INK);
    if (latin) doc.text(unitLines, COLS.unit.x, base, { lineHeightFactor: 1.27 });
    else drawScriptText(doc, r.unit, COLS.unit.x, base, 8, COLS.unit.w, INK, false, 'left');
    doc.text(shortDate(r.date), COLS.date.x, base);
    doc.text(`${fmtScore(r.score)} / ${fmtScore(r.maxScore)}`, COLS.score.x + COLS.score.w, base, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(`${Math.round(r.percent)}%`, COLS.pct.x + COLS.pct.w, base, { align: 'right' });
    doc.setTextColor(...(r.percent >= 75 ? GOLD_DEEP : [180, 40, 40] as RGB));
    doc.setFontSize(fitSize(doc, [r.competency], 7.5, 5.5, COLS.comp.w));
    doc.text(r.competency, COLS.comp.x, base);
    doc.setDrawColor(230, 222, 200).setLineWidth(0.15).line(LEFT, y + rowH, RIGHT, y + rowH);
    y += rowH;
  });

  // ── Summary and grading key (on the last page, above the footer) ──
  if (y > LAST_BOTTOM) {
    doc.addPage('a4', 'portrait');
    frame(doc, W, H);
    watermark(doc, logo, GState);
    y = continuationHeader(doc, t, logo);
  }
  const sum = transcriptSummary(t);
  y += 5;
  doc.setDrawColor(...GOLD).setLineWidth(0.4).line(LEFT, y, RIGHT, y);
  y += 6;
  const cell = (label: string, value: string, x: number) => {
    doc.setFont('helvetica', 'normal').setFontSize(6).setTextColor(...MUTED);
    doc.text(label.toUpperCase(), x, y, { charSpace: 0.35 });
    doc.setFont('times', 'bold').setFontSize(12).setTextColor(...INK);
    doc.text(value, x, y + 5.5);
  };
  cell('Assessments', String(sum.count), LEFT + 2);
  cell('Average score', sum.average === null ? '—' : `${sum.average}%`, LEFT + 40);
  cell('Overall competency', sum.competency ?? '—', LEFT + 85);
  y += 10;
  doc.setDrawColor(...GOLD).setLineWidth(0.4).line(LEFT, y, RIGHT, y);
  y += 5;
  doc.setFont('helvetica', 'normal').setFontSize(6.3).setTextColor(...MUTED);
  doc.text('Grading key:  Highly Competent 90–100%   •   Competent 75–89%   •   Developing Competence below 75%. Pass mark: 75%.', LEFT, y);

  drawFooter(doc, issued);
  pageNumbers(doc);
  return doc;
}

const fileSafe = (s: string) => s.replace(/[^A-Za-z0-9-]+/g, '_').replace(/^_|_$/g, '');
export const transcriptFileName = (t: TranscriptData) =>
  `Transcript_${fileSafe(t.student.id)}_${fileSafe(t.student.name) || 'student'}.pdf`;

export async function downloadTranscript(t: TranscriptData): Promise<void> {
  (await buildTranscriptPdf(t)).save(transcriptFileName(t));
}

export async function printTranscript(t: TranscriptData): Promise<void> {
  await printPdf(await buildTranscriptPdf(t), `Transcript ${t.student.id}`, transcriptFileName(t));
}

export async function transcriptPreviewUrl(t: TranscriptData): Promise<string> {
  return URL.createObjectURL((await buildTranscriptPdf(t)).output('blob'));
}

