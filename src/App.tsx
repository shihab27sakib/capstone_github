import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import type { UserRole } from './types/index.ts';

import { HomePage } from './pages/HomePage.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { HowItWorksPage } from './pages/HowItWorksPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { StudentRegisterPage } from './pages/StudentRegisterPage.tsx';
import { InstitutionRegisterPage } from './pages/InstitutionRegisterPage.tsx';
import { AdminLoginPage } from './pages/AdminLoginPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { InstitutionDashboardPage } from './pages/InstitutionDashboardPage.tsx';
import { StudentDashboardPage } from './pages/StudentDashboardPage.tsx';
import { IssueCertificatePage } from './pages/IssueCertificatePage.tsx';
import { CertificateManagementPage } from './pages/CertificateManagementPage.tsx';
import { CertificateDetailsPage } from './pages/CertificateDetailsPage.tsx';
import { QrScannerPage } from './pages/QrScannerPage.tsx';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage.tsx';
import { BlockchainTransactionsPage } from './pages/BlockchainTransactionsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { ContactPage } from './pages/ContactPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: ReactNode;
}) {
  const { token, user } = useAuth();
  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback =
      user.role === 'admin'
        ? '/admin/dashboard'
        : user.role === 'institution'
          ? '/institution/dashboard'
          : '/student/dashboard';
    return <Navigate to={fallback} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Pages */}
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register/student" element={<StudentRegisterPage />} />
            <Route path="/register/institution" element={<InstitutionRegisterPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/scan" element={<QrScannerPage />} />
            <Route path="/verify" element={<VerifyCertificatePage />} />
            <Route path="/verify/:certificateId" element={<VerifyCertificatePage />} />
            <Route path="/verification-result/:certificateId" element={<VerifyCertificatePage />} />
            <Route path="/transactions" element={<BlockchainTransactionsPage />} />
            <Route path="/contact" element={<ContactPage />} />

            {/* Protected Dashboards */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/institution/dashboard"
              element={
                <ProtectedRoute allowedRoles={['institution']}>
                  <InstitutionDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/institution/issue"
              element={
                <ProtectedRoute allowedRoles={['institution']}>
                  <IssueCertificatePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/dashboard"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/certificates"
              element={
                <ProtectedRoute>
                  <CertificateManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/certificates/:id"
              element={
                <ProtectedRoute>
                  <CertificateDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
