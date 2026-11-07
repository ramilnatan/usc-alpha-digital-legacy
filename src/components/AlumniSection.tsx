import { Award, Crown, FileText, UsersRound } from 'lucide-react';
import {
  alumniBoardTrusteeRecords,
  alumniOfficerRecords,
  type AlumniBoardTrusteeDisplayRecord,
  type AlumniOfficerDisplayRecord,
} from '@/data/organizationalRecords';

interface AlumniSectionProps {
  officerRecords?: readonly AlumniOfficerDisplayRecord[];
  boardRecords?: readonly AlumniBoardTrusteeDisplayRecord[];
}

function groupOfficersByYear(records: readonly AlumniOfficerDisplayRecord[]): Map<number, AlumniOfficerDisplayRecord[]> {
  return records.reduce((groups, record) => {
    const yearRecords = groups.get(record.service_year) ?? [];
    yearRecords.push(record);
    groups.set(record.service_year, yearRecords);
    return groups;
  }, new Map<number, AlumniOfficerDisplayRecord[]>());
}

function AlumniSection({ officerRecords = alumniOfficerRecords, boardRecords = alumniBoardTrusteeRecords }: AlumniSectionProps) {
  const officerYears = [...groupOfficersByYear(officerRecords).entries()].sort(([yearA], [yearB]) => yearB - yearA);
  const chairmanRecords = boardRecords.filter((record) => record.board_position === 'CHAIRMAN');
  const trusteeRecords = boardRecords
    .filter((record) => record.board_position === 'MEMBER')
    .sort((recordA, recordB) => recordA.sequence_no - recordB.sequence_no);
  const boardYears = [...new Set(boardRecords.map((record) => record.service_year))].sort((yearA, yearB) => yearB - yearA);

  return (
    <section id="usc-alpha-alumni" className="organization-section alumni-section" aria-labelledby="alumni-title">
      <div className="organization-inner">
        <header className="organization-heading alumni-heading">
          <p className="organization-kicker">Across Generations</p>
          <h2 id="alumni-title">USC Alpha Alumni</h2>
          <p>Continuing our brotherhood, preserving our history and strengthening our legacy across generations.</p>
        </header>

        <div className="organization-intro-row">
          <div>
            <p className="organization-section-label">Alumni Leadership Archive</p>
            <h3 className="organization-subheading">A record of service, carried forward.</h3>
          </div>
        </div>

        {officerYears.length > 0 ? (
          <div className="organization-year-list alumni-officer-list">
            {officerYears.map(([year, yearRecords]) => (
              <article key={year} className="organization-year-group">
                <div className="organization-year-marker"><span>{year}</span></div>
                <div className="organization-record-grid">
                  {yearRecords.sort((a, b) => a.sequence_no - b.sequence_no).map((record) => (
                    <div className="organization-record-card" key={record.id}>
                      <div className="organization-record-icon"><Award size={16} strokeWidth={1.6} aria-hidden="true" /></div>
                      <div>
                        <p className="organization-record-position">{record.officer_position}</p>
                        <h4>{record.master_member_name}</h4>
                        <p className="organization-record-meta">Verified Master Member · {record.service_year}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="organization-empty alumni-empty">
            <FileText size={23} strokeWidth={1.4} aria-hidden="true" />
            <h3>Alumni service is being preserved.</h3>
            <p>Honoring the members whose documented service continues our Alumni legacy.</p>
          </div>
        )}

        <section className="trustees-section" aria-labelledby="trustees-title">
          <div className="trustees-heading">
            <div>
              <p className="organization-section-label">A Distinguished Stewardship</p>
              <h3 id="trustees-title" className="organization-subheading">Alumni Board of Trustees</h3>
              <p>Leadership, stewardship and continuity.</p>
            </div>
            <div className="trustees-heading-mark"><Crown size={22} strokeWidth={1.4} aria-hidden="true" /></div>
          </div>

          {boardRecords.length > 0 ? (
            <>
              <div className="trustees-feature-grid">
                {chairmanRecords.map((record) => (
                  <article className="trustee-chairman-card" key={record.id}>
                    <Crown size={19} strokeWidth={1.5} aria-hidden="true" />
                    <p>Chairman</p>
                    <h4>{record.master_member_name}</h4>
                    <span>Documented service year · {record.service_year}</span>
                  </article>
                ))}
                <div className="trustee-members-card">
                  <div className="trustee-members-title"><UsersRound size={17} aria-hidden="true" /><span>Trustee Members</span></div>
                  {trusteeRecords.map((record) => (
                    <div className="trustee-member-row" key={record.id}>
                      <span>{record.master_member_name}</span>
                      <small>{record.service_year}</small>
                    </div>
                  ))}
                </div>
              </div>
              <div className="trustees-archive">
                <p className="organization-section-label">Historical Board Archive</p>
                {boardYears.map((year) => <span key={year}>{year}</span>)}
              </div>
            </>
          ) : (
            <div className="organization-empty trustees-empty">
              <UsersRound size={23} strokeWidth={1.4} aria-hidden="true" />
              <h4>Board stewardship awaits verified records.</h4>
              <p>Verified Board of Trustees records will appear here when available.</p>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

export default AlumniSection;
