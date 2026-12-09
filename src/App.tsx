import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireAdmin } from './components/auth/RequireAdmin';
import { RequireStudent } from './components/auth/RequireStudent';
import { RequireSuperAdmin } from './components/auth/RequireSuperAdmin';
import { ToastBanner } from './components/common/ToastBanner';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AppStateProvider } from './context/AppStateContext';
import { StudentAuthProvider } from './context/StudentAuthContext';
import { SuperAdminAuthProvider } from './context/SuperAdminAuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminEventsPage } from './pages/admin/AdminEventsPage';
import { AdminFeaturedEventsPage } from './pages/admin/AdminFeaturedEventsPage';
import { AdminFutureEventsPage } from './pages/admin/AdminFutureEventsPage';
import { AdminIssuesPage } from './pages/admin/AdminIssuesPage';
import { AdminLegalPage } from './pages/admin/AdminLegalPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminMessagesPage } from './pages/admin/AdminMessagesPage';
import { AdminOdPage } from './pages/admin/AdminOdPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage';
import { AdminSubmissionsPage } from './pages/admin/AdminSubmissionsPage';
import { CreateEventPage } from './pages/admin/CreateEventPage';
import { AboutUsPage } from './pages/legal/AboutUsPage';
import { ContactUsPage } from './pages/legal/ContactUsPage';
import { CookiePolicyPage } from './pages/legal/CookiePolicyPage';
import { PrivacyPolicyPage } from './pages/legal/PrivacyPolicyPage';
import { ReportIssuePage } from './pages/legal/ReportIssuePage';
import { TermsPage } from './pages/legal/TermsPage';
import { CalendarPage } from './pages/public/CalendarPage';
import { EventDetailsPage } from './pages/public/EventDetailsPage';
import { HomePage } from './pages/public/HomePage';
import { SavedEventsPage } from './pages/public/SavedEventsPage';
import { SubmitEventPage } from './pages/public/SubmitEventPage';
import { StudentLoginPage } from './pages/student/StudentLoginPage';
import { StudentOnboardingPage } from './pages/student/StudentOnboardingPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { StudentSignUpPage } from './pages/student/StudentSignUpPage';
import { SuperAdminLoginPage } from './pages/superadmin/SuperAdminLoginPage';
import { SuperAdminPortalPage } from './pages/superadmin/SuperAdminPortalPage';

export function App() {
  return (
    <ThemeProvider>
      <SuperAdminAuthProvider>
        <AdminAuthProvider>
          <StudentAuthProvider>
            <AppStateProvider>
              <BrowserRouter>
                <Routes>
            {/* Public & Student Discovery Portal */}
            <Route path="/" element={<HomePage />} />
            <Route path="/mobile" element={<Navigate to="/" replace />} />
            <Route path="/events/:id" element={<EventDetailsPage />} />
            <Route path="/event-details" element={<EventDetailsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/saved" element={<Navigate to="/saved-events" replace />} />
            <Route path="/saved-events" element={<SavedEventsPage />} />
            <Route path="/submit-event" element={<SubmitEventPage />} />

            {/* Student Auth & Profile */}
            <Route path="/student/login" element={<StudentLoginPage />} />
            <Route path="/student/signup" element={<StudentSignUpPage />} />
            <Route
              path="/student/onboarding"
              element={
                <RequireStudent requireCompletedProfile={false}>
                  <StudentOnboardingPage />
                </RequireStudent>
              }
            />
            <Route
              path="/student/profile"
              element={
                <RequireStudent>
                  <StudentProfilePage />
                </RequireStudent>
              }
            />

            {/* Informational, Support & Legal Pages */}
            <Route path="/about" element={<AboutUsPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/terms-and-conditions" element={<TermsPage />} />
            <Route path="/cookie-policy" element={<CookiePolicyPage />} />
            <Route path="/contact-us" element={<ContactUsPage />} />
            <Route path="/report-issue" element={<ReportIssuePage />} />

            {/* Admin Portal (isolated from public navbar) */}
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<RequireAdmin><AdminDashboardPage /></RequireAdmin>} />
            <Route path="/admin/analytics" element={<RequireAdmin><AdminAnalyticsPage /></RequireAdmin>} />
            <Route path="/admin/events" element={<RequireAdmin><AdminEventsPage view="all" /></RequireAdmin>} />
            <Route path="/admin/featured-events" element={<RequireAdmin><AdminFeaturedEventsPage /></RequireAdmin>} />
            <Route path="/admin/featured" element={<Navigate to="/admin/featured-events" replace />} />
            <Route path="/admin/events/new" element={<RequireAdmin><CreateEventPage /></RequireAdmin>} />
            <Route path="/admin/events/:id/edit" element={<RequireAdmin><CreateEventPage /></RequireAdmin>} />
            <Route path="/admin/future-events" element={<RequireAdmin><AdminFutureEventsPage /></RequireAdmin>} />
            <Route path="/admin/published-events" element={<RequireAdmin><AdminEventsPage view="published" /></RequireAdmin>} />
            <Route path="/admin/drafts" element={<RequireAdmin><AdminEventsPage view="drafts" /></RequireAdmin>} />
            <Route path="/admin/past-events" element={<RequireAdmin><AdminEventsPage view="past" /></RequireAdmin>} />
            <Route path="/admin/od" element={<RequireAdmin><AdminOdPage /></RequireAdmin>} />
            <Route path="/admin/submissions" element={<RequireAdmin><AdminSubmissionsPage /></RequireAdmin>} />
            <Route path="/admin/issues" element={<RequireAdmin><AdminIssuesPage /></RequireAdmin>} />
            <Route path="/admin/messages" element={<RequireAdmin><AdminMessagesPage /></RequireAdmin>} />
            <Route path="/admin/students" element={<RequireAdmin><AdminStudentsPage /></RequireAdmin>} />
            <Route path="/admin/categories" element={<RequireAdmin><AdminCategoriesPage /></RequireAdmin>} />
            <Route path="/admin/announcements" element={<RequireAdmin><AdminAnnouncementsPage /></RequireAdmin>} />
            <Route path="/admin/legal" element={<RequireAdmin><AdminLegalPage /></RequireAdmin>} />
            <Route path="/admin/platform" element={<Navigate to="/admin/legal" replace />} />
            <Route path="/admin/settings" element={<RequireAdmin><AdminSettingsPage /></RequireAdmin>} />
            <Route
              path="/admin/logs"
              element={
                <RequireSuperAdmin>
                  <Navigate to="/super-admin" replace />
                </RequireSuperAdmin>
              }
            />

            {/* Super Admin Portal */}
            <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
            <Route
              path="/super-admin"
              element={
                <RequireSuperAdmin>
                  <SuperAdminPortalPage />
                </RequireSuperAdmin>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                <ToastBanner />
              </BrowserRouter>
            </AppStateProvider>
          </StudentAuthProvider>
        </AdminAuthProvider>
      </SuperAdminAuthProvider>
    </ThemeProvider>
  );
}

export default App;
