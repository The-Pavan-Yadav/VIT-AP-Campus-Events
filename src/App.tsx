import React, { ComponentType, lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireAdmin } from './components/auth/RequireAdmin';
import { RequireStudent } from './components/auth/RequireStudent';
import { RequireSuperAdmin } from './components/auth/RequireSuperAdmin';
import { PublicAnalyticsTracker } from './components/analytics/PublicAnalyticsTracker';
import { BrandLogo } from './components/common/BrandLogo';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';
import { ToastBanner } from './components/common/ToastBanner';
import { MaintenanceGate } from './components/maintenance/MaintenanceGate';
import { ScrollManager } from './components/routing/ScrollManager';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { AppStateProvider } from './context/AppStateContext';
import { StudentAuthProvider } from './context/StudentAuthContext';
import { SuperAdminAuthProvider } from './context/SuperAdminAuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { isChunkLoadError, triggerSingleChunkReload } from './lib/chunkRecovery';
import { HomePage } from './pages/public/HomePage';

function lazyNamed<T extends ComponentType<any>>(
  loader: () => Promise<Record<string, unknown>>,
  name: string,
) {
  return lazy(async () => {
    try {
      const mod = await loader();
      return { default: mod[name] as T };
    } catch (error) {
      if (isChunkLoadError(error) && triggerSingleChunkReload()) {
        // Keep Suspense mounted while the browser reloads into the latest bundle.
        return new Promise<never>(() => undefined);
      }
      throw error;
    }
  });
}

const CalendarPage = lazyNamed(() => import('./pages/public/CalendarPage'), 'CalendarPage');
const ClubDetailsPage = lazyNamed(() => import('./pages/public/ClubDetailsPage'), 'ClubDetailsPage');
const ClubsPage = lazyNamed(() => import('./pages/public/ClubsPage'), 'ClubsPage');
const EventDetailsPage = lazyNamed(() => import('./pages/public/EventDetailsPage'), 'EventDetailsPage');
const SavedEventsPage = lazyNamed(() => import('./pages/public/SavedEventsPage'), 'SavedEventsPage');
const SubmitEventPage = lazyNamed(() => import('./pages/public/SubmitEventPage'), 'SubmitEventPage');
const DownloadAppPage = lazyNamed(() => import('./pages/public/DownloadAppPage'), 'DownloadAppPage');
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
const StudentVerifyEmailPage = lazyNamed(() => import('./pages/student/StudentVerifyEmailPage'), 'StudentVerifyEmailPage');
const StudentAuthActionPage = lazyNamed(() => import('./pages/student/StudentAuthActionPage'), 'StudentAuthActionPage');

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
const AdminSendNotificationPage = lazyNamed(
  () => import('./pages/admin/AdminNotificationsPages'),
  'AdminSendNotificationPage',
);
const AdminNotificationHistoryPage = lazyNamed(
  () => import('./pages/admin/AdminNotificationsPages'),
  'AdminNotificationHistoryPage',
);
const AdminOdPage = lazyNamed(() => import('./pages/admin/AdminOdPage'), 'AdminOdPage');
const AdminRecruitmentPage = lazyNamed(() => import('./pages/admin/AdminRecruitmentPage'), 'AdminRecruitmentPage');
const AdminStudentsPage = lazyNamed(() => import('./pages/admin/AdminStudentsPage'), 'AdminStudentsPage');
const AdminSubmissionsPage = lazyNamed(() => import('./pages/admin/AdminSubmissionsPage'), 'AdminSubmissionsPage');
const CreateEventPage = lazyNamed(() => import('./pages/admin/CreateEventPage'), 'CreateEventPage');
const AdminAiImportPage = lazyNamed(() => import('./pages/admin/AdminAiImportPage'), 'AdminAiImportPage');

const AdminPortalOutlet = lazyNamed(() => import('./components/layouts/AdminLayout'), 'AdminPortalOutlet');
const SuperAdminPortalOutlet = lazyNamed(() => import('./components/layouts/SuperAdminLayout'), 'SuperAdminPortalOutlet');
const SuperAdminShellBreadcrumb = lazyNamed(() => import('./components/layouts/SuperAdminLayout'), 'SuperAdminShellBreadcrumb');
const SuperAdminAllAdminsPage = lazyNamed(() => import('./pages/superadmin/SuperAdminAdminPages'), 'SuperAdminAllAdminsPage');
const SuperAdminAppUpdatesPage = lazyNamed(() => import('./pages/superadmin/SuperAdminAppUpdatesPage'), 'SuperAdminAppUpdatesPage');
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
      <BrandLogo size="lg" rounded="rounded-lg" className="animate-pulse" />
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
  return <SuperAdminShellBreadcrumb breadcrumb={breadcrumb}>{children}</SuperAdminShellBreadcrumb>;
}

export function App() {
  return (
    <ThemeProvider>
      <SuperAdminAuthProvider>
        <AdminAuthProvider>
          <StudentAuthProvider>
            <AppStateProvider>
              <BrowserRouter>
                <ScrollManager />
                <PublicAnalyticsTracker />
                <AppErrorBoundary>
                  <MaintenanceGate>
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
            <Route path="/download" element={<DownloadAppPage />} />

            {/* Student Auth & Profile */}
            <Route path="/student/login" element={<StudentLoginPage />} />
            <Route path="/student/signup" element={<StudentSignUpPage />} />
            <Route path="/student/verify-email" element={<StudentVerifyEmailPage />} />
            <Route path="/auth/action" element={<StudentAuthActionPage />} />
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
            <Route path="/admin/events/new" element={<RequireAdmin><CreateEventPage /></RequireAdmin>} />
            <Route path="/admin/events/:id/edit" element={<RequireAdmin><CreateEventPage /></RequireAdmin>} />
            <Route
              element={
                <RequireAdmin>
                  <AdminPortalOutlet />
                </RequireAdmin>
              }
            >
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
              <Route path="/admin/events" element={<AdminEventsPage view="all" />} />
              <Route path="/admin/events/import" element={<AdminAiImportPage />} />
              <Route path="/admin/featured-events" element={<AdminFeaturedEventsPage />} />
              <Route path="/admin/featured" element={<Navigate to="/admin/featured-events" replace />} />
              <Route path="/admin/future-events" element={<AdminFutureEventsPage />} />
              <Route path="/admin/published-events" element={<AdminEventsPage view="published" />} />
              <Route path="/admin/drafts" element={<AdminEventsPage view="drafts" />} />
              <Route path="/admin/past-events" element={<AdminEventsPage view="past" />} />
              <Route path="/admin/od" element={<AdminOdPage />} />
              <Route path="/admin/clubs" element={<AdminClubsPage />} />
              <Route path="/admin/clubs/new" element={<AdminClubFormPage />} />
              <Route path="/admin/clubs/:id/edit" element={<AdminClubFormPage />} />
              <Route path="/admin/clubs/recruitment" element={<AdminRecruitmentPage />} />
              <Route path="/admin/submissions" element={<AdminSubmissionsPage />} />
              <Route path="/admin/issues" element={<AdminIssuesPage />} />
              <Route path="/admin/messages" element={<AdminMessagesPage />} />
              <Route path="/admin/*" element={<Navigate to="/admin" replace />} />
            </Route>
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
              element={
                <RequireSuperAdmin>
                  <SuperAdminPortalOutlet />
                </RequireSuperAdmin>
              }
            >
              <Route path="/super-admin" element={<SuperAdminDashboardPage />} />
              <Route
                path="/super-admin/analytics"
                element={
                  <SuperAdminShell breadcrumb="Platform Analytics">
                    <AdminAnalyticsPage />
                  </SuperAdminShell>
                }
              />
              <Route path="/super-admin/admins" element={<SuperAdminAllAdminsPage />} />
              <Route path="/super-admin/admins/new" element={<SuperAdminCreateAdminPage />} />
              <Route path="/super-admin/admins/suspended" element={<SuperAdminSuspendedAdminsPage />} />
              <Route
                path="/super-admin/events"
                element={
                  <SuperAdminShell breadcrumb="Event Management">
                    <AdminEventsPage view="all" />
                  </SuperAdminShell>
                }
              />
              <Route
                path="/super-admin/events/import"
                element={
                  <SuperAdminShell breadcrumb="AI Event Import">
                    <AdminAiImportPage />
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
                path="/super-admin/categories"
                element={
                  <SuperAdminShell breadcrumb="Categories">
                    <AdminCategoriesPage />
                  </SuperAdminShell>
                }
              />
              <Route path="/super-admin/homepage" element={<SuperAdminHomepageSettingsPage />} />
              <Route path="/super-admin/app-updates" element={<SuperAdminAppUpdatesPage />} />
              <Route path="/super-admin/settings" element={<SuperAdminGlobalSettingsPage />} />
              <Route path="/super-admin/notifications" element={<SuperAdminNotificationsPage />} />
              <Route
                path="/super-admin/notifications/new"
                element={<Navigate to="/super-admin/notifications/send" replace />}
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
                element={<Navigate to="/super-admin/notifications/history" replace />}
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
              <Route path="/super-admin/activity" element={<SuperAdminRecentActivityPage />} />
              <Route path="/super-admin/logs" element={<SuperAdminActivityLogsPage />} />
              <Route path="/super-admin/login-history" element={<SuperAdminLoginHistoryPage />} />
              <Route path="/super-admin/security" element={<SuperAdminSecurityCentrePage />} />
              <Route path="/super-admin/health" element={<SuperAdminPlatformHealthPage />} />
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
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                  </MaintenanceGate>
                </AppErrorBoundary>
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
