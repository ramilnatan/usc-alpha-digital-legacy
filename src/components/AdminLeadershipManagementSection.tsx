import { useState } from 'react';
import {
  BookOpen,
  Crown,
  GraduationCap,
  Landmark,
  UsersRound,
} from 'lucide-react';
import type { AdminRole } from '@/hooks/useAdminAuth';

type LeadershipArea = 'residents' | 'alumni' | 'trustees';

interface AdminLeadershipManagementSectionProps {
  role: AdminRole | null;
}

const LEADERSHIP_AREAS = [
  {
    id: 'residents',
    title: 'Residents Leadership',
    description:
      'Preserve the history of the USC Alpha Residents, their elected officers and their service to the brotherhood.',
    termLabel: 'Residents leadership terms',
    termSummary:
      'One-year standard terms from 1990–2017 and two-year standard terms from 2018 onward. Actual service dates take precedence when appointments end early.',
    positions: [
      { code: 'GS', label: 'Grand Skeptron' },
      { code: 'VGS-TC', label: 'Vice Grand Skeptron — Technological Campus' },
      { code: 'VGS-Main', label: 'Vice Grand Skeptron — Main Campus' },
      { code: 'Scroll', label: 'Scroll' },
      { code: 'Purser', label: 'Purser' },
      { code: 'Auditor', label: 'Auditor' },
      { code: 'M.I. Alpha', label: 'M.I. Alpha' },
      { code: 'M.I. Kappa', label: 'M.I. Kappa' },
    ],
    pendingMessage:
      'Verified Residents leadership appointments will appear here when the historical records and database connection are ready.',
  },
  {
    id: 'alumni',
    title: 'Alumni Yearly Leadership',
    description:
      'Preserve the separate leadership history of USC Alpha Alumni and the brothers who have served its organization.',
    termLabel: 'Alumni leadership terms',
    termSummary:
      'Two-year standard terms beginning with the Alumni organization in 2015. Actual service dates take precedence when appointments end early.',
    positions: [
      { code: 'GS', label: 'Grand Skeptron' },
      { code: 'VGS-Internal', label: 'Vice Grand Skeptron — Internal' },
      { code: 'VGS-External', label: 'Vice Grand Skeptron — External' },
      { code: 'Scroll', label: 'Scroll' },
      { code: 'Treasurer', label: 'Treasurer' },
      { code: 'Auditor', label: 'Auditor' },
    ],
    pendingMessage:
      'Verified Alumni leadership appointments will appear here when the historical records and database connection are ready.',
  },
  {
    id: 'trustees',
    title: 'Alumni Board of Trustees',
    description:
      'Maintain a distinct historical record of the Alumni Board, its Chairman and Trustee Members.',
    termLabel: 'Board term policy',
    termSummary:
      'Not yet specified. Board term duration and historical requirements will be established only when supporting documentation is available.',
    positions: [
      { code: 'CHAIRMAN', label: 'Chairman' },
      { code: 'MEMBER', label: 'Trustee Member' },
    ],
    pendingMessage:
      'Board of Trustees records will appear here when its documented requirements and historical records are ready.',
  },
] as const;

function AdminLeadershipManagementSection({
  role,
}: AdminLeadershipManagementSectionProps) {
  const [activeArea, setActiveArea] = useState<LeadershipArea>('residents');

  const selectedArea = LEADERSHIP_AREAS.find(
    (area) => area.id === activeArea,
  ) ?? LEADERSHIP_AREAS[0];

  const administratorLabel =
    role === 'ADMIN_1'
      ? 'Admin #1'
      : role === 'ADMIN_2'
        ? 'Admin #2'
        : 'Authorized Administrator';

  return (
    <div className="admin-leadership-section">
      <div className="admin-management-note">
        <p className="directory-copy">
          A dedicated workspace for preserving Residents leadership,
          Alumni leadership and the Alumni Board of Trustees.
        </p>
        <p className="directory-note">
          Authorized workspace · {administratorLabel}
        </p>
      </div>

      <div className="dashboard-modules admin-leadership-area-picker">
        {LEADERSHIP_AREAS.map((area) => (
          <button
            key={area.id}
            type="button"
            className={`dashboard-module-card ${
              activeArea === area.id
                ? '!border-[#083f2b] !bg-[#f3f7f4]'
                : ''
            }`}
            onClick={() => setActiveArea(area.id)}
            aria-pressed={activeArea === area.id}
          >
            <span className="dashboard-module-icon">
              {area.id === 'residents' ? (
                <GraduationCap size={25} strokeWidth={1.5} aria-hidden="true" />
              ) : area.id === 'alumni' ? (
                <UsersRound size={25} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Landmark size={25} strokeWidth={1.5} aria-hidden="true" />
              )}
            </span>

            <span className="dashboard-module-copy">
              <span className="dashboard-module-name">{area.title}</span>
              <span className="dashboard-module-desc">
                {area.description}
              </span>
            </span>

            <BookOpen
              className="dashboard-module-arrow"
              size={18}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>

      <section
        className="admin-leadership-workspace"
        aria-labelledby="admin-leadership-area-title"
      >
        <div className="admin-view-header dashboard-subheader">
          <div>
            <p className="directory-kicker">Leadership Workspace</p>
            <h3
              id="admin-leadership-area-title"
              className="admin-management-title"
            >
              {selectedArea.title}
            </h3>
          </div>
        </div>

        <p className="directory-copy">{selectedArea.description}</p>

        <div className="admin-leadership-policy">
          <div className="admin-leadership-policy-heading">
            <Crown size={17} strokeWidth={1.6} aria-hidden="true" />
            <strong>{selectedArea.termLabel}</strong>
          </div>
          <p>{selectedArea.termSummary}</p>
        </div>

        <div className="admin-leadership-positions">
          <p className="directory-label">Approved positions</p>
          <div className="admin-leadership-position-list">
            {selectedArea.positions.map((position) => (
              <span
                key={position.code}
                className="admin-leadership-position"
              >
                <strong>{position.code}</strong>
                <span>{position.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div
          className="admin-leadership-pending"
          role="status"
          aria-live="polite"
        >
          <BookOpen size={22} strokeWidth={1.5} aria-hidden="true" />
          <h4>Historical records are being prepared.</h4>
          <p>{selectedArea.pendingMessage}</p>
        </div>
      </section>

      <p className="directory-note">
        Planned access: Admin #1 and Admin #2 manage Residents and Alumni
        yearly leadership and Alumni Board records; authenticated active members have view-only access.
        Board term duration remains under review.
      </p>
    </div>
  );
}

export default AdminLeadershipManagementSection;