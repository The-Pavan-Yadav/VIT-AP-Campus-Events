import { useNavigate } from 'react-router-dom';
import { SuperAdminLayout } from '../../components/layouts/SuperAdminLayout';
import {
  AdminDirectoryPanel,
  CreateAdminAccountForm,
} from '../../components/superadmin/AdminDirectoryPanel';

export function SuperAdminAllAdminsPage() {
  return (
    <SuperAdminLayout
      title="All Administrators"
      breadcrumb="All Administrators"
      subtitle="Full roster of campus administrators, roles, password resets, and session controls."
    >
      <AdminDirectoryPanel mode="all" />
    </SuperAdminLayout>
  );
}

export function SuperAdminCreateAdminPage() {
  const navigate = useNavigate();

  return (
    <SuperAdminLayout
      title="Create Admin Account"
      breadcrumb="Create Admin Account"
      subtitle="Provision a new campus moderator, event coordinator, or OD administrator with custom claims."
    >
      <section className="max-w-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg">
        <CreateAdminAccountForm
          onCreated={() => navigate('/super-admin/admins')}
          onCancel={() => navigate('/super-admin/admins')}
        />
      </section>
    </SuperAdminLayout>
  );
}

export function SuperAdminSuspendedAdminsPage() {
  return (
    <SuperAdminLayout
      title="Suspended Administrators"
      breadcrumb="Suspended Administrators"
      subtitle="Inactive administrator accounts whose Firebase refresh tokens have been revoked."
    >
      <AdminDirectoryPanel mode="suspended" />
    </SuperAdminLayout>
  );
}
