import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { HomePage } from '@/pages/HomePage';
import { SignInRoute } from '@/pages/SignInRoute';
import { SignUpRoute } from '@/pages/SignUpRoute';
import { DashboardPage } from '@/pages/DashboardPage';

// The dashboards are large; load each one only when its route is opened.
const AdminDashboard = lazy(() => import('@/components/dashboard/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const InstructorDashboard = lazy(() => import('@/components/dashboard/InstructorDashboard').then(m => ({ default: m.InstructorDashboard })));
const StudentDashboard = lazy(() => import('@/components/dashboard/StudentDashboard').then(m => ({ default: m.StudentDashboard })));

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/auth/signin" element={<SignInRoute />} />
      <Route path="/auth/signup" element={<SignUpRoute />} />
      <Route path="/dashboard/admin" element={<DashboardPage Dashboard={AdminDashboard} />} />
      <Route path="/dashboard/instructor" element={<DashboardPage Dashboard={InstructorDashboard} />} />
      <Route path="/dashboard/student" element={<DashboardPage Dashboard={StudentDashboard} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
