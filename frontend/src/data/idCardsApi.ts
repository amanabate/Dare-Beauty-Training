/**
 * Student ID cards (StudentIdCardController). Every student gets one automatically when they are
 * registered; the admin views, prints, downloads and regenerates them in the Students section.
 */
import { AdmissionsApiError, request } from './admissionsApi';

export interface IdCard {
  cardNumber: string;
  studentId: string;
  version: number;
  status: 'active' | 'replaced';
  academicYear: string;
  holderName: string;
  programName: string | null;
  issueReason: 'registration' | 'backfill' | 'regenerated';
  issuedAt: string;
  /** Null when the card was issued automatically. */
  issuedBy: string | null;
  replacedAt: string | null;
  replacedBy: string | null;
  replaceReason: string | null;
  printCount: number;
  lastPrintedAt: string | null;
  downloadCount: number;
  lastDownloadedAt: string | null;
  /** The student's name or program changed after this card was issued. */
  outdated: boolean;
}

export interface IdCardStudent {
  id: string;
  name: string;
  gender: 'Female' | 'Male' | 'Other' | null;
  program: string;
  duration: string;
  status: string;
  phone: string | null;
  regDate: string | null;
  hasPhoto: boolean;
  /** Changes whenever the photo is replaced (by the admin or by the student in their settings). */
  photoKey?: string | null;
}

export interface IdCardRow {
  student: IdCardStudent;
  /** Null only for a moment if generation failed; it is retried automatically. */
  card: IdCard | null;
  cardsIssued: number;
}

export interface IdCardSummary {
  students: number;
  issued: number;
  missing: number;
  printed: number;
  outdated: number;
}

export const listIdCards = () => request<{ data: IdCardRow[]; summary: IdCardSummary }>('/api/dashboard/id-cards');

export const getIdCardHistory = async (studentId: string) =>
  (await request<{ data: IdCard[] }>(`/api/dashboard/id-cards/${encodeURIComponent(studentId)}/history`)).data;

export const regenerateIdCard = (studentId: string, reason: string) =>
  request<{ message: string; data: IdCardRow }>(`/api/dashboard/id-cards/${encodeURIComponent(studentId)}/regenerate`, {
    method: 'POST',
    body: JSON.stringify({ reason: reason.trim() || null }),
  });

export const generateMissingIdCards = () =>
  request<{ issued: number; message: string }>('/api/dashboard/id-cards/generate-missing', { method: 'POST', body: '{}' });

/** Record that these cards were printed or downloaded (issuance tracking). Never throws. */
export async function logIdCardActivity(cards: string[], action: 'print' | 'download'): Promise<void> {
  if (!cards.length) return;
  try {
    await request('/api/dashboard/id-cards/activity', { method: 'POST', body: JSON.stringify({ cards, action }) });
  } catch { /* tracking must never stop a print */ }
}

export const uploadStudentPhoto = (studentId: string, file: File) => {
  const form = new FormData();
  form.append('photo', file);
  return request<{ message: string }>(`/api/dashboard/students/${encodeURIComponent(studentId)}/photo`, { method: 'POST', body: form });
};

export const deleteStudentPhoto = (studentId: string) =>
  request<{ message: string }>(`/api/dashboard/students/${encodeURIComponent(studentId)}/photo`, { method: 'DELETE' });

// ── Photos ─────────────────────────────────────────────────────────────────────

const photoCache = new Map<string, Promise<string | null>>();

/** Forget a student's cached photo (after it was changed or removed). */
export const forgetStudentPhoto = (studentId: string) => {
  for (const key of [...photoCache.keys()]) if (key.split('|')[0] === studentId) photoCache.delete(key);
};

/**
 * The student's photo as a JPEG data URL, centre-cropped to the card's 3:4 portrait and scaled
 * down (small PDFs, and works for PNG / WebP uploads too). Null when they have no photo.
 */
/** The student's photo at print quality (600 × 800) for certificates and transcripts. Not cached. */
export async function loadStudentPhotoHiRes(studentId: string): Promise<string | null> {
  let token: string | null = null;
  try { token = localStorage.getItem('dare_auth_token'); } catch { /* ignore */ }
  if (!token) return null;
  const res = await fetch(`/api/dashboard/students/${encodeURIComponent(studentId)}/photo`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new AdmissionsApiError('The photo could not be loaded.', res.status);
  return toPortraitJpeg(await res.blob(), 600, 800);
}

export function loadStudentPhoto(studentId: string, photoKey?: string | null): Promise<string | null> {
  const cacheKey = `${studentId}|${photoKey ?? ''}`;
  let cached = photoCache.get(cacheKey);
  if (!cached) {
    cached = (async () => {
      let token: string | null = null;
      try { token = localStorage.getItem('dare_auth_token'); } catch { /* ignore */ }
      if (!token) return null;
      const res = await fetch(`/api/dashboard/students/${encodeURIComponent(studentId)}/photo`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new AdmissionsApiError('The photo could not be loaded.', res.status);
      return toPortraitJpeg(await res.blob());
    })();
    // A failed load is not remembered, so the next try fetches again.
    cached.catch(() => photoCache.delete(cacheKey));
    photoCache.set(cacheKey, cached);
  }
  return cached;
}

/**
 * The signed-in student's own photo (the one on their ID card), as the same 3:4 portrait JPEG.
 * Null when they have none. Not cached: they may have just changed it in Settings.
 */
export async function loadMyPhoto(): Promise<string | null> {
  let token: string | null = null;
  try { token = localStorage.getItem('dare_auth_token'); } catch { /* ignore */ }
  if (!token) return null;
  const res = await fetch('/api/student/photo', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new AdmissionsApiError('The photo could not be loaded.', res.status);
  return toPortraitJpeg(await res.blob(), 600, 800);
}

async function toPortraitJpeg(blob: Blob, width = 360, height = 480): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('The photo could not be read.'));
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    // Faces sit in the upper part of a portrait: crop a little above centre.
    ctx.drawImage(img, (width - w) / 2, Math.min(0, (height - h) * 0.35), w, h);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}
