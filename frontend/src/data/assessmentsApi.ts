/**
 * Practical assessments on the server (AssessmentController): instructors grade their students,
 * students read their own results.
 */
import { request } from './admissionsApi';
import type { ApiStudent } from './admissionsApi';

export interface ApiAssessment {
  id: string;
  studentId: string;
  unit: string;
  date: string;
  score: number;
  maxScore: number;
  percent: number;
  competency: string;
  notes: string;
  gradedBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export type RosterStudent = ApiStudent & { shift: 'morning' | 'afternoon' | 'weekend' | null; average: number | null };

export interface AssessmentSummary {
  count: number;
  average: number | null;
  competency: string | null;
}

/** The students the signed-in instructor grades (all students for an admin). */
export const listRoster = async () => (await request<{ data: RosterStudent[] }>('/api/instructor/students')).data;

export const listAssessments = async () => (await request<{ data: ApiAssessment[] }>('/api/instructor/assessments')).data;

/** One unit for one or many students. */
export const createAssessments = async (input: { unit: string; date: string; maxScore: number; notes?: string; scores: { studentId: string; score: number }[] }) =>
  (await request<{ data: ApiAssessment[] }>('/api/instructor/assessments', { method: 'POST', body: JSON.stringify(input) })).data;

export const updateAssessment = async (id: string, input: { unit?: string; date?: string; maxScore?: number; score?: number; notes?: string }) =>
  (await request<{ data: ApiAssessment }>(`/api/instructor/assessments/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) })).data;

export const deleteAssessment = (id: string) =>
  request(`/api/instructor/assessments/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** The signed-in student's own results. */
export const listMyAssessments = () => request<{ data: ApiAssessment[]; summary: AssessmentSummary }>('/api/student/assessments');

/** The first field error, or the message: what to show when saving fails. */
export function apiErrorText(e: unknown, fallback: string): string {
  const fields = (e as { fieldErrors?: Record<string, string[]> })?.fieldErrors ?? {};
  return Object.values(fields)[0]?.[0] ?? (e instanceof Error ? e.message : fallback);
}
