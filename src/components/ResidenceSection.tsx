import { ArrowUpRight, BookOpen, Crown, FileText } from 'lucide-react';
import { SHOW_PRIVATE_GRAND_SKEPTRON } from '@/lib/featureFlags';
import { residenceOfficerRecords, type ResidenceOfficerDisplayRecord } from '@/data/organizationalRecords';
import { scrollToPrivateGrandSkeptron } from '@/lib/scrollToPrivateGrandSkeptron';

interface ResidenceSectionProps {
  records?: readonly ResidenceOfficerDisplayRecord[];
}

function groupByServiceYear(records: readonly ResidenceOfficerDisplayRecord[]): Map<number, ResidenceOfficerDisplayRecord[]> {
  return records.reduce((groups, record) => {
    const yearRecords = groups.get(record.service_year) ?? [];
    yearRecords.push(record);
    groups.set(record.service_year, yearRecords);
    return groups;
  }, new Map<number, ResidenceOfficerDisplayRecord[]>());
}

function ResidenceSection({ records = residenceOfficerRecords }: ResidenceSectionProps) {
  const yearGroups = [...groupByServiceYear(records).entries()].sort(([yearA], [yearB]) => yearB - yearA);

  return (
    <section id="usc-alpha-residence" className="organization-section residence-section" aria-labelledby="residence-title">
      <div className="organization-inner">
        <header className="organization-heading">
          <p className="organization-kicker">USC Alpha Organization</p>
          <h2 id="residence-title">USC Alpha Residents</h2>
          <p>Honoring the history, leadership and brotherhood of the USC Alpha Residents.</p>
        </header>

        <div className="organization-intro-row">
          <div>
            <p className="organization-section-label">Residence Leadership Archive</p>
            <h3 className="organization-subheading">Leadership recorded through service.</h3>
          </div>
          {SHOW_PRIVATE_GRAND_SKEPTRON && (
            <button type="button" className="organization-link" onClick={scrollToPrivateGrandSkeptron}>
              Explore Grand Skeptron history <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {yearGroups.length > 0 ? (
          <div className="organization-year-list">
            {yearGroups.map(([year, yearRecords]) => (
              <article key={year} className="organization-year-group">
                <div className="organization-year-marker"><span>{year}</span></div>
                <div className="organization-record-grid">
                  {yearRecords.sort((a, b) => a.sequence_no - b.sequence_no).map((record) => (
                    <div className="organization-record-card" key={record.id}>
                      <div className="organization-record-icon"><Crown size={16} strokeWidth={1.6} aria-hidden="true" /></div>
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
          <div className="organization-empty">
            <FileText size={23} strokeWidth={1.4} aria-hidden="true" />
            <h3>Residence leadership history is being preserved.</h3>
            <p>Residence leadership history will appear here as verified records are connected.</p>
          </div>
        )}

        <div className="organization-note"><BookOpen size={15} aria-hidden="true" /> Historical service years and positions are shown only when supplied through the authorized records workflow.</div>
      </div>
    </section>
  );
}

export default ResidenceSection;
