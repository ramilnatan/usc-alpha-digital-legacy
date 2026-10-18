import AdminMemberManagementSection from '@/components/AdminMemberManagementSection';

interface AdminDashboardSectionProps {
  isAuthorizedAdmin: boolean;
}

function AdminDashboardSection({ isAuthorizedAdmin }: AdminDashboardSectionProps) {
  if (!isAuthorizedAdmin) {
    return (
      <section id="admin-dashboard" className="dashboard-section scroll-mt-28" aria-labelledby="admin-dashboard-title">
        <div className="directory-card">
          <p className="directory-kicker">Admin Dashboard</p>
          <h2 id="admin-dashboard-title" className="directory-title">Administrative Tools</h2>
          <p className="directory-copy">
            This area is restricted to authorized administrators (Admin #1 and Admin #2) according to
            the approved permission matrix.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      id="admin-dashboard"
      className="dashboard-section scroll-mt-28"
      aria-labelledby="admin-dashboard-title"
    >
      <div className="directory-card">
        <p className="directory-kicker">Admin Dashboard</p>
        <h2 id="admin-dashboard-title" className="directory-title">Administrative Tools</h2>
        <p className="directory-copy">
          Restricted to authorized administrators (Admin #1 and Admin #2) according to the approved
          permission matrix.
        </p>

        <AdminMemberManagementSection />
      </div>
    </section>
  );
}

export default AdminDashboardSection;
