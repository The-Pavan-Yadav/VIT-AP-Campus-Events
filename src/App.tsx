import React, { ComponentType, lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireAdmin } from './components/auth/RequireAdmin';
import { RequireStudent } from './components/auth/RequireStudent';
import { RequireSuperAdmin } from './components/auth/RequireSuperAdmin';
import { PublicAnalyticsTracker } from './components/analytics/PublicAnalyticsTracker';
import { ToastBanner } from './components/common/ToastBanner';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AppStateProvider } from './context/AppStateContext';
import { StudentAuthProvider } from './context/StudentAuthContext';
import { SuperAdminAuthProvider } from './context/SuperAdminAuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { CalendarPage } from './pages/public/CalendarPage';
import { ClubDetailsPage } from './pages/public/ClubDetailsPage';
import { ClubsPage } from './pages/public/ClubsPage';
import { EventDetailsPage } from './pages/public/EventDetailsPage';
import { HomePage } from './pages/public/HomePage';
import { SavedEventsPage } from './pages/public/SavedEventsPage';

function lazyNamed<T extends ComponentType<any>>(
  loader: () => Promise<Record<string, unknown>>,
  name: string,
) {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[name] as T };
  });
}

const SubmitEventPage = lazyNamed(() => import('./pages/public/SubmitEventPage'), 'SubmitEventPage');
const AboutUsPage = lazyNamed(() => import('./pages/legal/AboutUsPage'), 'AboutUsPage');
const ContactUsPage = lazyNamed(() => import('./pages/legal/ContactUsPage'), 'ContactUsPage');
const CookiePolicyPage = lazyNamed(() => import('./pages/legal/CookiePolicyPage'), 'CookiePolicyPage');
const PrivacyPolicyPage = lazyNamed(() => import('./pages/legal/PrivacyPolicyPage'), 'PrivacyPolicyPage');
const ReportIssuePage = lazyNamed(() => import('./pages/legal/ReportIssuePage'), 'ReportIssuePage');
const TermsPage = lazyNamed(() => import('./pages/legal/TermsPage'), 'TermsPage');

const StudentLoginPage = lazyNamed(() => import('./pages/student/StudentLoginPage'), 'StudentLoginPage');
const StudentOnboardingPage = lazyNamed(() => import('./pages/student/StudentOnboardingPage'), 'StudentOnboardingPage');
const StudentProfilePage = lazyNamed(() => import('./pages/student/StudentProfilePage'), 'StudentProfilePage');
const StudentSignUpPage = lazyNamed(() => import('./pages/student/StudentSignUpPage'), 'StudentSignUpPage');

const AdminAnalyticsPage = lazyNamed(() => import('./pages/admin/AdminAnalyticsPage'), 'AdminAnalyticsPage');
const AdminAnnouncementsPage = lazyNamed(() => import('./pages/admin/AdminAnnouncementsPage'), 'AdminAnnouncementsPage');
const AdminCategoriesPage = lazyNamed(() => import('./pages/admin/AdminCategoriesPage'), 'AdminCategoriesPage');
const AdminClubFormPage = lazyNamed(() => import('./pages/admin/AdminClubFormPage'), 'AdminClubFormPage');
const AdminClubsPage = lazyNamed(() => import('./pages/admin/AdminClubsPage'), 'AdminClubsPage');
const AdminDashboardPage = lazyNamed(() => import('./pages/admin/AdminDashboardPage'), 'AdminDashboardPage');
const AdminEventsPage = lazyNamed(() => import('./pages/admin/AdminEventsPage'), 'AdminEventsPage');
const AdminFeaturedEventsPage = lazyNamed(() => import('./pages/admin/AdminFeaturedEventsPage'), 'AdminFeaturedEventsPage');
const AdminFutureEventsPage = lazyNamed(() => import('./pages/admin/AdminFutureEventsPage'), 'AdminFutureEventsPage');
const AdminIssuesPage = lazyNamed(() => import('./pages/admin/AdminIssuesPage'), 'AdminIssuesPage');
const AdminLegalPage = lazyNamed(() => import('./pages/admin/AdminLegalPage'), 'AdminLegalPage');
const AdminLoginPage = lazyNamed(() => import('./pages/admin/AdminLoginPage'), 'AdminLoginPage');
const AdminMessagesPage = lazyNamed(() => import('./pages/admin/AdminMessagesPage'), 'AdminMessagesPage');
const AdminCreateNotificationPage = lazyNamed(
  () => import('./pages/admin/AdminNotificationsPages'),
  'AdminCreateNotificationPage',
);
const AdminSendNotificationPage = lazyNamed(
  () => import('./pages/admin/AdminNotificationsPages'),
  'AdminSendNotificationPage',
);
const AdminScheduledNotificationsPage = lazyNamed(
  () => import('./pages/admin/AdminNotificationsPages'),
  'AdminScheduledNotificationsPage',
);
const AdminNotificationHistoryPage = lazyNamed(
  () => import('./pages/admin/AdminNotificationsPages'),
  'AdminNotificationHistoryPage',
);
const AdminOdPage = lazyNamed(() => import('./pages/admin/AdminOdPage'), 'AdminOdPage');
const AdminRecruitmentPage = lazyNamed(() => import('./pages/admin/AdminRecruitmentPage'), 'AdminRecruitmentPage');
const AdminSettingsPage = lazyNamed(() => import('./pages/admin/AdminSettingsPage'), 'AdminSettingsPage');
const AdminStudentsPage = lazyNamed(() => import('./pages/admin/AdminStudentsPage'), 'AdminStudentsPage');
const AdminSubmissionsPage = lazyNamed(() => import('./pages/admin/AdminSubmissionsPage'), 'AdminSubmissionsPage');
const CreateEventPage = lazyNamed(() => import('./pages/admin/CreateEventPage'), 'CreateEventPage');

const SuperAdminLayout = lazyNamed(() => import('./components/layouts/SuperAdminLayout'), 'SuperAdminLayout');
const SuperAdminAllAdminsPage = lazyNamed(() => import('./pages/superadmin/SuperAdminAdminPages'), 'SuperAdminAllAdminsPage');
const SuperAdminCreateAdminPage = lazyNamed(() => import('./pages/superadmin/SuperAdminAdminPages'), 'SuperAdminCreateAdminPage');
const SuperAdminSuspendedAdminsPage = lazyNamed(() => import('./pages/superadmin/SuperAdminAdminPages'), 'SuperAdminSuspendedAdminsPage');
const SuperAdminDashboardPage = lazyNamed(() => import('./pages/superadmin/SuperAdminDashboardPage'), 'SuperAdminDashboardPage');
const SuperAdminLoginPage = lazyNamed(() => import('./pages/superadmin/SuperAdminLoginPage'), 'SuperAdminLoginPage');
const SuperAdminActivityLogsPage = lazyNamed(() => import('./pages/superadmin/SuperAdminMonitoringPages'), 'SuperAdminActivityLogsPage');
const SuperAdminLoginHistoryPage = lazyNamed(() => import('./pages/superadmin/SuperAdminMonitoringPages'), 'SuperAdminLoginHistoryPage');
const SuperAdminPlatformHealthPage = lazyNamed(() => import('./pages/superadmin/SuperAdminMonitoringPages'), 'SuperAdminPlatformHealthPage');
const SuperAdminRecentActivityPage = lazyNamed(() => import('./pages/superadmin/SuperAdminMonitoringPages'), 'SuperAdminRecentActivityPage');
const SuperAdminSecurityCentrePage = lazyNamed(() => import('./pages/superadmin/SuperAdminMonitoringPages'), 'SuperAdminSecurityCentrePage');
const SuperAdminGlobalSettingsPage = lazyNamed(() => import('./pages/superadmin/SuperAdminPlatformPages'), 'SuperAdminGlobalSettingsPage');
const SuperAdminHomepageSettingsPage = lazyNamed(() => import('./pages/superadmin/SuperAdminPlatformPages'), 'SuperAdminHomepageSettingsPage');
const SuperAdminNotificationsPage = lazyNamed(
  () => import('./pages/superadmin/SuperAdminNotificationsPage'),
  'SuperAdminNotificationsPage',
);

function RouteFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant">
      <span className="material-symbols-outlined text-[32px] text-light-primary dark:text-dark-primary animate-pulse">
        hourglass_top
      </span>
      <span className="font-body text-body-md">Loading...</span>
    </div>
  );
}

function SuperAdminShell({
  breadcrumb,
  children,
}: {
  breadcrumb: string;
  children: React.ReactNode;
}) {
  return (
    <RequireSuperAdmin>
      <SuperAdminLayout breadcrumb={breadcrumb} title={breadcrumb}>
        {children}
      </SuperAdminLayout>
    </RequireSuperAdmin>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <SuperAdminAuthProvider>
        <AdminAuthProvider>
          <StudentAuthProvider>
            <AppStateProvider>
              <BrowserRouter>
                <PublicAnalyticsTracker />
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
            {/* Public & Student Discovery Portal */}
            <Route path="/" element={<HomePage />} />
            <Route path="/mobile" element={<Navigate to="/" replace />} />
            <Route path="/events/:id" element={<EventDetailsPage />} />
            <Route path="/event-details" element={<EventDetailsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/clubs" element={<ClubsPage />} />
            <Route path="/clubs/:id" element={<ClubDetailsPage />} />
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
            <Route path="/admin/clubs" element={<RequireAdmin><AdminClubsPage /></RequireAdmin>} />
            <Route path="/admin/clubs/new" element={<RequireAdmin><AdminClubFormPage /></RequireAdmin>} />
            <Route path="/admin/clubs/:id/edit" element={<RequireAdmin><AdminClubFormPage /></RequireAdmin>} />
            <Route path="/admin/clubs/recruitment" element={<RequireAdmin><AdminRecruitmentPage /></RequireAdmin>} />
            <Route path="/admin/submissions" element={<RequireAdmin><AdminSubmissionsPage /></RequireAdmin>} />
            <Route path="/admin/issues" element={<RequireAdmin><AdminIssuesPage /></RequireAdmin>} />
            <Route path="/admin/messages" element={<RequireAdmin><AdminMessagesPage /></RequireAdmin>} />
            <Route path="/admin/students" element={<RequireAdmin><AdminStudentsPage /></RequireAdmin>} />
            <Route path="/admin/notifications" element={<Navigate to="/admin/notifications/send" replace />} />
            <Route path="/admin/notifications/new" element={<RequireAdmin><AdminCreateNotificationPage /></RequireAdmin>} />
            <Route path="/admin/notifications/send" element={<RequireAdmin><AdminSendNotificationPage /></RequireAdmin>} />
            <Route path="/admin/notifications/scheduled" element={<RequireAdmin><AdminScheduledNotificationsPage /></RequireAdmin>} />
            <Route path="/admin/notifications/history" element={<RequireAdmin><AdminNotificationHistoryPage /></RequireAdmin>} />
            <Route path="/admin/categories" element={<RequireAdmin><AdminCategoriesPage /></RequireAdmin>} />
            <Route path="/admin/announcements" element={<RequireAdmin><AdminAnnouncementsPage /></RequireAdmin>} />
            <Route path="/admin/legal" element={<RequireAdmin><AdminLegalPage /></RequireAdmin>} />
            <Route path="/admin/platform" element={<Navigate to="/admin/legal" replace />} />
            <Route path="/admin/settings" element={<RequireAdmin><AdminSettingsPage /></RequireAdmin>} />
            <Route
              path="/admin/logs"
              element={
                <RequireSuperAdmin>
                  <Navigate to="/super-admin/logs" replace />
                </RequireSuperAdmin>
              }
            />

            {/* Super Admin Portal */}
            <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
            <Route
              path="/super-admin"
              element={
                <RequireSuperAdmin>
                  <SuperAdminDashboardPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/analytics"
              element={
                <SuperAdminShell breadcrumb="Platform Analytics">
                  <AdminAnalyticsPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/admins"
              element={
                <RequireSuperAdmin>
                  <SuperAdminAllAdminsPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/admins/new"
              element={
                <RequireSuperAdmin>
                  <SuperAdminCreateAdminPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/admins/suspended"
              element={
                <RequireSuperAdmin>
                  <SuperAdminSuspendedAdminsPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/events"
              element={
                <SuperAdminShell breadcrumb="Event Management">
                  <AdminEventsPage view="all" />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/events/new"
              element={
                <SuperAdminShell breadcrumb="Create Event">
                  <CreateEventPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/events/:id/edit"
              element={
                <SuperAdminShell breadcrumb="Edit Event">
                  <CreateEventPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/clubs"
              element={
                <SuperAdminShell breadcrumb="Club Management">
                  <AdminClubsPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/clubs/new"
              element={
                <SuperAdminShell breadcrumb="Add Club">
                  <AdminClubFormPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/clubs/:id/edit"
              element={
                <SuperAdminShell breadcrumb="Edit Club">
                  <AdminClubFormPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/clubs/recruitment"
              element={
                <SuperAdminShell breadcrumb="Recruitment Management">
                  <AdminRecruitmentPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/students"
              element={
                <SuperAdminShell breadcrumb="Student Management">
                  <AdminStudentsPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/featured-events"
              element={
                <SuperAdminShell breadcrumb="Featured Events">
                  <AdminFeaturedEventsPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/announcements"
              element={
                <SuperAdminShell breadcrumb="Announcements">
                  <AdminAnnouncementsPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/homepage"
              element={
                <RequireSuperAdmin>
                  <SuperAdminHomepageSettingsPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/settings"
              element={
                <RequireSuperAdmin>
                  <SuperAdminGlobalSettingsPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/notifications"
              element={
                <RequireSuperAdmin>
                  <SuperAdminNotificationsPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/notifications/new"
              element={
                <SuperAdminShell breadcrumb="Create Notification">
                  <AdminCreateNotificationPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/notifications/send"
              element={
                <SuperAdminShell breadcrumb="Send Notification">
                  <AdminSendNotificationPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/notifications/scheduled"
              element={
                <SuperAdminShell breadcrumb="Scheduled Notifications">
                  <AdminScheduledNotificationsPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/notifications/history"
              element={
                <SuperAdminShell breadcrumb="Notification History">
                  <AdminNotificationHistoryPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/legal"
              element={
                <SuperAdminShell breadcrumb="Legal Pages">
                  <AdminLegalPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/activity"
              element={
                <RequireSuperAdmin>
                  <SuperAdminRecentActivityPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/logs"
              element={
                <RequireSuperAdmin>
                  <SuperAdminActivityLogsPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/login-history"
              element={
                <RequireSuperAdmin>
                  <SuperAdminLoginHistoryPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/security"
              element={
                <RequireSuperAdmin>
                  <SuperAdminSecurityCentrePage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/health"
              element={
                <RequireSuperAdmin>
                  <SuperAdminPlatformHealthPage />
                </RequireSuperAdmin>
              }
            />
            <Route
              path="/super-admin/submissions"
              element={
                <SuperAdminShell breadcrumb="Event Submissions">
                  <AdminSubmissionsPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/issues"
              element={
                <SuperAdminShell breadcrumb="Reported Issues">
                  <AdminIssuesPage />
                </SuperAdminShell>
              }
            />
            <Route
              path="/super-admin/messages"
              element={
                <SuperAdminShell breadcrumb="Contact Messages">
                  <AdminMessagesPage />
                </SuperAdminShell>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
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
