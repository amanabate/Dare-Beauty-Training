/**
 * Completion certificates (CertificateController): the admin issues, revokes and reissues them,
 * the student downloads their own, and the QR code on each opens the public verification page.
 */
import { request } from './admissionsApi';

export type CertificateStatus = 'issued' | 'revoked' | 'replaced';

export interface Certificate {
  number: string;
  studentId: string | null;
  holderName: string;
  programName: string;
  programDuration: string | null;
  completionDate: string;
  grade: string | null;
  status: CertificateStatus;
  issuedAt: string;
  issuedBy: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revokeReason: string | null;
  replacedBy: string | null;
  /** Only for a valid certificate: what its QR code links to. */
  verifyToken: string | null;
  printCount: number;
  downloadCount: number;
  lastPrintedAt: string | null;
}

export interface EligibleGraduate {
  id: string;
  name: string;
  program: string;
  duration: string | null;
  competency: string | null;
  suggestedGrade: string;
  regDate: string | null;
}

export interface CertificatesList {
  data: Certificate[];
  eligible: EligibleGraduate[];
  grades: string[];
}

export const listCertificates = () => request<CertificatesList>('/api/dashboard/certificates');

export const issueCertificates = (studentIds: string[], completionDate: string, grade?: string | null) =>
  request<{ message: string; data: Certificate[]; skipped: { studentId: string; message: string }[] }>('/api/dashboard/certificates', {
    method: 'POST',
    body: JSON.stringify({ studentIds, completionDate, grade: grade || null }),
  });

export const revokeCertificate = (number: string, reason: string) =>
  request<{ message: string; data: Certificate }>(`/api/dashboard/certificates/${encodeURIComponent(number)}/revoke`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

export const reissueCertificate = (number: string, reason: string) =>
  request<{ message: string; data: Certificate; replaced: Certificate }>(`/api/dashboard/certificates/${encodeURIComponent(number)}/reissue`, {
    method: 'POST',
    body: JSON.stringify({ reason: reason.trim() || null }),
  });

/** Record a print or download (issuance tracking). Never throws. */
export async function logCertificateActivity(number: string, action: 'print' | 'download', asStudent = false): Promise<void> {
  try {
    const base = asStudent ? '/api/student/certificates' : '/api/dashboard/certificates';
    await request(`${base}/${encodeURIComponent(number)}/activity`, { method: 'POST', body: JSON.stringify({ action }) });
  } catch { /* tracking must never stop a print */ }
}

export const getMyCertificates = () => request<{ data: Certificate[]; graduated: boolean }>('/api/student/certificates');

export type VerifyResult =
  | { status: 'valid'; certificate: { number: string; holderName: string; programName: string; programDuration: string | null; completionDate: string; issuedAt: string; grade: string | null } }
  | { status: 'revoked' | 'replaced'; certificate: { number: string; revokedAt: string | null } }
  | { status: 'not_found' };

/** Public: check a certificate by the token in its QR code. */
export async function verifyCertificate(token: string): Promise<VerifyResult> {
  const res = await fetch(`/api/public/certificates/${encodeURIComponent(token)}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (res.status === 404) return { status: 'not_found' };
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many checks from this device. Wait a minute and try again.' : 'The certificate could not be checked right now.');
  return res.json();
}

/** The address the QR code on a certificate opens. */
export const certificateVerifyUrl = (token: string) => `${window.location.origin}/verify/certificate/${token}`;
