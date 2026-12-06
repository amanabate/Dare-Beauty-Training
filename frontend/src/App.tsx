import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { HomePage } from '@/pages/HomePage';
import { SignInRoute } from '@/pages/SignInRoute';
import { DashboardPage } from '@/pages/DashboardPage';
import { AttendRoute } from '@/pages/AttendRoute';
import { InviteRoute } from '@/pages/InviteRoute';
import { VerifyCertificateRoute } from '@/pages/VerifyCertificateRoute';

// The dashboards are large; load each one only when its route is opened.
const AdminDashboard = lazy(() => import('@/components/dashboard/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const InstructorDashboard = lazy(() => import('@/components/dashboard/InstructorDashboard').then(m => ({ default: m.InstructorDashboard })));
const StudentDashboard = lazy(() => import('@/components/dashboard/StudentDashboard').then(m => ({ default: m.StudentDashboard })));

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/auth/signin" element={<SignInRoute />} />
      {/* Enrolling creates the account: the old Create Account page opens the Enrollment Application. */}
      <Route path="/auth/signup" element={<Navigate to="/?apply=1" replace />} />
      {/* Where the institute's attendance QR code leads (a phone camera opens this link). */}
      <Route path="/attend" element={<AttendRoute />} />
      {/* The one-time link a newly registered instructor opens to create their password. */}
      <Route path="/invite/:token" element={<InviteRoute />} />
      {/* The QR code on every certificate opens this page. */}
      <Route path="/verify/certificate/:token" element={<VerifyCertificateRoute />} />
      <Route path="/dashboard/admin" element={<DashboardPage Dashboard={AdminDashboard} />} />
      <Route path="/dashboard/instructor" element={<DashboardPage Dashboard={InstructorDashboard} />} />
      <Route path="/dashboard/student" element={<DashboardPage Dashboard={StudentDashboard} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
