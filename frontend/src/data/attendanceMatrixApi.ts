/**
 * The attendance Activity Matrix (AttendanceMatrixController): real attendance records — the
 * student's QR check-ins and staff marks — for one year.
 */
import { request } from './admissionsApi';

export type MatrixStatus = 'present' | 'late' | 'absent';

export interface MatrixCell {
  status: MatrixStatus;
  /** 'qr' = the student scanned the institute code; 'manual' = marked by staff. */
  method: 'qr' | 'manual';
  checkedInAt: string | null;
  markedBy: string | null;
  updatedAt: string | null;
}

export interface MatrixTotals {
  classDays: number;
  present: number;
  late: number;
  absent: number;
  rate: number | null;
}

export interface MatrixStudent {
  id: string;
  name: string;
  program: string;
  status: string;
  shift: string | null;
  regDate: string | null;
  totals: MatrixTotals;
  records: Record<string, MatrixCell>;
}

export interface AttendanceMatrix {
  year: number;
  /** Today in the institute's time zone (YYYY-MM-DD). */
  today: string;
  /** The institute's time zone, for showing check-in times. */
  timezone: string;
  /** The first day any attendance was recorded; before it nothing counts as missed. */
  trackingFrom: string | null;
  /** ISO weekdays 1 (Mon) … 7 (Sun) with classes. */
  classDays: number[];
  checkIn: { opens: string; closes: string; lateAfter: string | null };
  canMark: boolean;
  students: MatrixStudent[];
}

export const getAttendanceMatrix = (year: number) =>
  request<AttendanceMatrix>(`/api/attendance/matrix?year=${year}`);

export const markAttendance = (studentId: string, date: string, status: MatrixStatus | 'clear') =>
  request<{ message: string; data: { studentId: string; date: string; record: MatrixCell | null; totals: MatrixTotals } }>(
    '/api/attendance/matrix/mark',
    { method: 'POST', body: JSON.stringify({ studentId, date, status }) },
  );

/** Fired after this browser records attendance (e.g. a QR check-in), so open matrices refresh at once. */
export const ATTENDANCE_CHANGED_EVENT = 'dare:attendance-changed';
export const announceAttendanceChanged = () => window.dispatchEvent(new Event(ATTENDANCE_CHANGED_EVENT));
