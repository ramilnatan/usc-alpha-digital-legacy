import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, ChevronDown, Crown, FileCheck2, Flag, Images, LayoutDashboard, ScrollText, UsersRound } from 'lucide-react';
import MemberNavbar from '@/components/MemberNavbar';
import AdminMemberManagementSection from '@/components/AdminMemberManagementSection';
import AdminCertificateManagementSection from '@/components/AdminCertificateManagementSection';
import AdminLeadershipManagementSection from '@/components/AdminLeadershipManagementSection';
import AdminEventsManagementSection from '@/components/AdminEventsManagementSection';
import AdminGalleryManagementSection from '@/components/AdminGalleryManagementSection';
import AdminHistoricalDocumentsManagementSection from '@/components/AdminHistoricalDocumentsManagementSection';
import AdminMilestonesManagementSection from '@/components/AdminMilestonesManagementSection';

import type { AdminRole } from '@/hooks/useAdminAuth';

type DashboardModule = 'home' | 'member-management' | 'certificate-management' | 'leadership-management' | 'events-management' | 'gallery-management' | 'historical-documents-management' | 'milestones-management';

interface AdminDashboardPageProps {
  onSignOut: () => Promise<void>;
  onBackToCommunity: () => void;
  role: AdminRole | null;
}

const FUTURE_MODULE_NAMES = ['Announcements'] as const;

function AdminDashboardPage({ onSignOut, onBackToCommunity, role }: AdminDashboardPageProps) {
  const [activeModule, setActiveModule] = useState<DashboardModule>('home');
  const [isModuleMenuOpen, setIsModuleMenuOpen] = useState(false);
  const moduleMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isModuleMenuOpen) return;
    const handlePointerDown = (pointerEvent: PointerEvent) => {
      if (moduleMenuRef.current && !moduleMenuRef.current.contains(pointerEvent.target as Node)) {
        setIsModuleMenuOpen(false);
      }
    };
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape') setIsModuleMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModuleMenuOpen]);

  const openMemberManagement = (): void => {
    setActiveModule('member-management');
    setIsModuleMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCertificateManagement = (): void => {
    setActiveModule('certificate-management');
    setIsModuleMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLeadershipManagement = (): void => {
    setActiveModule('leadership-management');
    setIsModuleMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };  const openEventsManagement = (): void => {
    setActiveModule('events-management');
    setIsModuleMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const openGalleryManagement = (): void => {
    setActiveModule('gallery-management');
    setIsModuleMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openHistoricalDocumentsManagement = (): void => {
    setActiveModule('historical-documents-management');
    setIsModuleMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMilestonesManagement = (): void => {
    setActiveModule('milestones-management');
    setIsModuleMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const backToHome = (): void => {
    setActiveModule('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="admin-view-section" aria-labelledby="admin-dashboard-title">
      <MemberNavbar onSignOut={onSignOut} isAuthorizedAdmin />

      <header className="admin-view-header">
        <div>
          <p className="admin-view-kicker">Admin Dashboard &middot; Authorized Only</p>
          <p id="admin-dashboard-title" className="admin-view-heading">USC Alpha &mdash; Administrative Workspace</p>
        </div>
        <div className="admin-view-actions">
          <button className="admin-view-secondary" type="button" onClick={onBackToCommunity}>
            &larr; Community
          </button>
        </div>
      </header>

      {activeModule === 'home' ? (
        <section className="dashboard-section" aria-label="Dashboard home">
          <div className="directory-card">
            <p className="directory-kicker">Control Center</p>
            <h2 className="directory-title">Administrative Modules</h2>
            <p className="directory-copy">
              Restricted to authorized administrators (Admin #1 and Admin #2) according to the approved
              permission matrix. Choose a module to open its dedicated workspace.
            </p>

            <div className="dashboard-picker-row">
              <div className="relative" ref={moduleMenuRef}>
                <button
                  type="button"
                  className="dashboard-picker-btn"
                  aria-expanded={isModuleMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setIsModuleMenuOpen((open) => !open)}
                >
                  <LayoutDashboard size={15} strokeWidth={1.8} aria-hidden="true" />
                  Select Module
                  <ChevronDown
                    size={14}
                    strokeWidth={1.8}
                    className={isModuleMenuOpen ? 'rotate-180 transition-transform' : 'transition-transform'}
                    aria-hidden="true"
                  />
                </button>
                {isModuleMenuOpen && (
                  <div className="legacy-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      className="dashboard-picker-item"
                      onClick={openMemberManagement}
                    >
                      <UsersRound size={15} strokeWidth={1.8} aria-hidden="true" />
                      Member Management
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="dashboard-picker-item"
                      onClick={openCertificateManagement}
                    >
                      <FileCheck2 size={15} strokeWidth={1.8} aria-hidden="true" />
                      Certificate Management
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="dashboard-picker-item"
                      onClick={openLeadershipManagement}
                    >
                      <Crown size={15} strokeWidth={1.8} aria-hidden="true" />
                      Leadership Management
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="dashboard-picker-item"
                      onClick={openEventsManagement}
                    >
                      <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" />
                      Events Management
                    </button>                    <button
                      type="button"
                      role="menuitem"
                      className="dashboard-picker-item"
                      onClick={openGalleryManagement}
                    >
                      <Images size={15} strokeWidth={1.8} aria-hidden="true" />
                      Gallery Management
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="dashboard-picker-item"
                      onClick={openHistoricalDocumentsManagement}
                    >
                      <ScrollText size={15} strokeWidth={1.8} aria-hidden="true" />
                      Historical Documents Management
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="dashboard-picker-item"
                      onClick={openMilestonesManagement}
                    >
                      <Flag size={15} strokeWidth={1.8} aria-hidden="true" />
                      Milestones Management
                    </button>
                    {FUTURE_MODULE_NAMES.map((name) => (
                      <button
                        type="button"
                        key={name}
                        role="menuitem"
                        className="member-nav-link-disabled dashboard-picker-item"
                        aria-disabled="true"
                        title="Coming soon"
                      >
                        {name}
                        <span className="sr-only"> (coming soon)</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="dashboard-modules">
              <button type="button" className="dashboard-module-card" onClick={openMemberManagement}>
                <span className="dashboard-module-icon">
                  <UsersRound size={26} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="dashboard-module-copy">
                  <span className="dashboard-module-name">Member Management</span>
                  <span className="dashboard-module-desc">
                    Master member list, Encode New Member, Active Status, and record actions.
                  </span>
                </span>
                <ArrowRight className="dashboard-module-arrow" size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="dashboard-module-card"
                onClick={openCertificateManagement}
              >
                <span className="dashboard-module-icon">
                  <FileCheck2 size={26} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="dashboard-module-copy">
                  <span className="dashboard-module-name">Certificate Management</span>
                  <span className="dashboard-module-desc">
                    Review certificate requests, issue permanent certificates, and manage authorized revocation.
                  </span>
                </span>
                <ArrowRight className="dashboard-module-arrow" size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>


              <button
                type="button"
                className="dashboard-module-card"
                onClick={openLeadershipManagement}
              >
                <span className="dashboard-module-icon">
                  <Crown size={26} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="dashboard-module-copy">
                  <span className="dashboard-module-name">Leadership Management</span>
                  <span className="dashboard-module-desc">
                    Manage Residents and Alumni yearly leadership and maintain the separate Alumni Board of Trustees archive.
                  </span>
                </span>
                <ArrowRight className="dashboard-module-arrow" size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            <button type="button" className="dashboard-module-card" onClick={openEventsManagement}>
              <span className="dashboard-module-icon">
                <CalendarDays size={26} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="dashboard-module-copy">
                <span className="dashboard-module-name">Events Management</span>
                <span className="dashboard-module-desc">
                  Create chapter Events, manage posters and schedules, and publish public and private gatherings.
                </span>
              </span>
              <ArrowRight className="dashboard-module-arrow" size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
              <button
                type="button"
                className="dashboard-module-card"
                onClick={openGalleryManagement}
              >
                <span className="dashboard-module-icon">
                  <Images size={26} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="dashboard-module-copy">
                  <span className="dashboard-module-name">Gallery Management</span>
                  <span className="dashboard-module-desc">
                    Preserve chapter photographs, organize albums, and welcome brothers' contributions.
                  </span>
                </span>
                <ArrowRight className="dashboard-module-arrow" size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="dashboard-module-card"
                onClick={openHistoricalDocumentsManagement}
              >
                <span className="dashboard-module-icon">
                  <ScrollText size={26} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="dashboard-module-copy">
                  <span className="dashboard-module-name">Historical Documents Management</span>
                  <span className="dashboard-module-desc">
                    Manage USC Alpha and AKRHO Cebu history documents, versions, publication, and audit records.
                  </span>
                </span>
                <ArrowRight className="dashboard-module-arrow" size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="dashboard-module-card"
                onClick={openMilestonesManagement}
              >
                <span className="dashboard-module-icon">
                  <Flag size={26} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="dashboard-module-copy">
                  <span className="dashboard-module-name">Milestones Management</span>
                  <span className="dashboard-module-desc">
                    Preserve verified chapter milestones, publish historical records, and archive important moments.
                  </span>
                </span>
                <ArrowRight className="dashboard-module-arrow" size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>

            <p className="directory-note">
              Additional administrative modules will appear here as they are approved. Each module keeps
              its own dedicated view inside this workspace.
            </p>
          </div>
        </section>
      ) : activeModule === 'member-management' ? (
        <section className="dashboard-section" aria-label="Member Management module">
          <div className="directory-card">
            <div className="admin-view-header dashboard-subheader">
              <div>
                <p className="directory-kicker">Admin Dashboard</p>
                <p className="admin-management-title">Member Management</p>
              </div>
              <button type="button" className="admin-view-secondary" onClick={backToHome}>
                &larr; Back to Dashboard
              </button>
            </div>

            <AdminMemberManagementSection role={role} />
          </div>
        </section>
      ) : activeModule === 'certificate-management' ? (
        <section className="dashboard-section" aria-label="Certificate Management module">
          <div className="directory-card">
            <div className="admin-view-header dashboard-subheader">
              <div>
                <p className="directory-kicker">Admin Dashboard</p>
                <p className="admin-management-title">Certificate Management</p>
              </div>
              <button type="button" className="admin-view-secondary" onClick={backToHome}>
                &larr; Back to Dashboard
              </button>
            </div>

            <AdminCertificateManagementSection role={role} />
          </div>
        </section>
      ) : activeModule === 'leadership-management' ? (
        <section className="dashboard-section" aria-label="Leadership Management module">
          <div className="directory-card">
            <div className="admin-view-header dashboard-subheader">
              <div>
                <p className="directory-kicker">Admin Dashboard</p>
                <p className="admin-management-title">Leadership Management</p>
              </div>
              <button type="button" className="admin-view-secondary" onClick={backToHome}>
                &larr; Back to Dashboard
              </button>
            </div>

            <AdminLeadershipManagementSection role={role} />
          </div>
        </section>
      ) : activeModule === 'events-management' ? (
        <section className="dashboard-section" aria-label="Events Management module">
          <div className="directory-card">
            <div className="admin-view-header dashboard-subheader">
              <div>
                <p className="directory-kicker">Admin Dashboard</p>
                <p className="admin-management-title">Events Management</p>
              </div>
              <button type="button" className="admin-view-secondary" onClick={backToHome}>
                &larr; Back to Dashboard
              </button>
            </div>
            <AdminEventsManagementSection role={role} />
          </div>
        </section>
      ) : activeModule === 'gallery-management' ? (
        <section className="dashboard-section" aria-label="Gallery Management module">
          <div className="directory-card">
            <div className="admin-view-header dashboard-subheader">
              <div>
                <p className="directory-kicker">Admin Dashboard</p>
                <p className="admin-management-title">Gallery Management</p>
              </div>
              <button type="button" className="admin-view-secondary" onClick={backToHome}>
                &larr; Back to Dashboard
              </button>
            </div>
            <AdminGalleryManagementSection role={role} />
          </div>
        </section>
      ) : activeModule === 'historical-documents-management' ? (
        <section className="dashboard-section" aria-label="Historical Documents Management module">
          <div className="directory-card">
            <div className="admin-view-header dashboard-subheader">
              <div>
                <p className="directory-kicker">Admin Dashboard</p>
                <p className="admin-management-title">Historical Documents Management</p>
              </div>
              <button type="button" className="admin-view-secondary" onClick={backToHome}>
                &larr; Back to Dashboard
              </button>
            </div>
            <AdminHistoricalDocumentsManagementSection role={role} />
          </div>
        </section>
      ) : activeModule === 'milestones-management' ? (
        <section className="dashboard-section" aria-label="Milestones Management module">
          <div className="directory-card">
            <div className="admin-view-header dashboard-subheader">
              <div>
                <p className="directory-kicker">Admin Dashboard</p>
                <p className="admin-management-title">Milestones Management</p>
              </div>
              <button type="button" className="admin-view-secondary" onClick={backToHome}>
                &larr; Back to Dashboard
              </button>
            </div>
            <AdminMilestonesManagementSection role={role} />
          </div>
        </section>
      ) : null}
    </section>
  );
}

export default AdminDashboardPage;
