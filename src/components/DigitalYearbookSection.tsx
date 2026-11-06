import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenText, CalendarDays, ImageOff, Search, UserRound, X } from 'lucide-react';
import {
  buildYearbookFullName,
  formatYearbookMembershipDate,
  YEARBOOK_MONTH_LABELS,
  yearbookMembers,
  type YearbookMember,
} from '@/data/yearbookRecords';

interface DigitalYearbookSectionProps {
  members?: readonly YearbookMember[];
}

function sortChronologically(members: readonly YearbookMember[]): YearbookMember[] {
  return [...members].sort((memberA, memberB) => {
    const yearDelta = (memberA.membership_year ?? Number.POSITIVE_INFINITY) - (memberB.membership_year ?? Number.POSITIVE_INFINITY);
    if (yearDelta !== 0) return yearDelta;
    return (memberA.membership_month ?? Number.POSITIVE_INFINITY) - (memberB.membership_month ?? Number.POSITIVE_INFINITY);
  });
}

function DigitalYearbookSection({ members = yearbookMembers }: DigitalYearbookSectionProps) {
  const sortedMembers = useMemo(() => sortChronologically(members), [members]);

  const availableYears = useMemo(
    () => [...new Set(sortedMembers.map((member) => member.membership_year).filter((year): year is number => year !== null))].sort((yearA, yearB) => yearA - yearB),
    [sortedMembers],
  );

  const availableMonths = useMemo(
    () => [...new Set(sortedMembers.map((member) => member.membership_month).filter((month): month is number => month !== null && month >= 1 && month <= 12))].sort((monthA, monthB) => monthA - monthB),
    [sortedMembers],
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');
  const [activeMember, setActiveMember] = useState<YearbookMember | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const filteredMembers = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return sortedMembers.filter((member) => {
      if (selectedYear !== 'all' && member.membership_year !== selectedYear) return false;
      if (selectedMonth !== 'all' && member.membership_month !== selectedMonth) return false;
      if (normalizedSearch.length === 0) return true;
      return buildYearbookFullName(member).toLowerCase().includes(normalizedSearch);
    });
  }, [sortedMembers, searchTerm, selectedYear, selectedMonth]);

  useEffect(() => {
    if (!activeMember) return;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveMember(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeMember]);

  return (
    <section id="digital-yearbook" className="yearbook-section" aria-labelledby="yearbook-title">
      <div className="yearbook-inner">
        <header className="yearbook-heading">
          <p className="yearbook-kicker">A Living Archive</p>
          <h2 id="yearbook-title">Digital Yearbook</h2>
          <p>Every Brother. Every Story. One Legacy.</p>
        </header>

        {sortedMembers.length > 0 ? (
          <>
            <div className="yearbook-toolbar" role="region" aria-label="Yearbook filters">
              <div className="yearbook-search-shell">
                <Search size={16} strokeWidth={1.8} className="yearbook-search-icon" aria-hidden="true" />
                <input
                  type="search"
                  className="yearbook-search-input"
                  placeholder="Search brothers by name"
                  aria-label="Search brothers by name"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </div>
              <div className="yearbook-filter-group">
                <label className="yearbook-filter-label" htmlFor="yearbook-year-filter">Year</label>
                <select
                  id="yearbook-year-filter"
                  className="yearbook-filter-select"
                  value={String(selectedYear)}
                  onChange={(event) => setSelectedYear(event.target.value === 'all' ? 'all' : Number(event.target.value))}
                >
                  <option value="all">All years</option>
                  {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </div>
              <div className="yearbook-filter-group">
                <label className="yearbook-filter-label" htmlFor="yearbook-month-filter">Month</label>
                <select
                  id="yearbook-month-filter"
                  className="yearbook-filter-select"
                  value={String(selectedMonth)}
                  onChange={(event) => setSelectedMonth(event.target.value === 'all' ? 'all' : Number(event.target.value))}
                  disabled={availableMonths.length === 0}
                >
                  <option value="all">All months</option>
                  {availableMonths.map((month) => <option key={month} value={month}>{YEARBOOK_MONTH_LABELS[month - 1]}</option>)}
                </select>
              </div>
            </div>

            {filteredMembers.length > 0 ? (
              <div className="yearbook-grid">
                {filteredMembers.map((member) => {
                  const fullName = buildYearbookFullName(member);
                  const membershipDate = formatYearbookMembershipDate(member.membership_year, member.membership_month);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      className="yearbook-card"
                      onClick={() => setActiveMember(member)}
                      aria-label={`Open the yearbook spread for ${fullName}`}
                    >
                      <div className="yearbook-card-portrait">
                        {member.photo?.storage_path ? (
                          <img src={member.photo.storage_path} alt={member.photo.alt_text ?? `Portrait of ${fullName}`} loading="lazy" />
                        ) : (
                          <span className="yearbook-card-portrait-empty" aria-hidden="true">
                            <UserRound size={30} strokeWidth={1.2} />
                          </span>
                        )}
                      </div>
                      <div className="yearbook-card-copy">
                        <h3>{fullName}</h3>
                        {membershipDate && <p><CalendarDays size={12} strokeWidth={1.6} aria-hidden="true" /> {membershipDate}</p>}
                        {member.membership_type && <span>{member.membership_type}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="yearbook-filter-empty">
                <Search size={22} strokeWidth={1.3} aria-hidden="true" />
                <h3>No brothers match these filters.</h3>
                <p>Adjust the search or date filters to see more of the yearbook.</p>
                <button
                  type="button"
                  className="yearbook-filter-reset"
                  onClick={() => { setSearchTerm(''); setSelectedYear('all'); setSelectedMonth('all'); }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="yearbook-empty">
            <div className="yearbook-empty-icon" aria-hidden="true"><BookOpenText size={26} strokeWidth={1.3} /></div>
            <h3>Our yearbook is waiting to be written.</h3>
            <p>
              Verified USC Alpha member records will appear here as brothers are connected to the digital archive.
              Each brother will have his own page in this living yearbook.
            </p>
            <span>Every Brother. Every Story. One Legacy.</span>
          </div>
        )}
      </div>

      {activeMember && (
        <YearbookSpread member={activeMember} onClose={() => setActiveMember(null)} closeButtonRef={closeButtonRef} />
      )}
    </section>
  );
}

interface YearbookSpreadProps {
  member: YearbookMember;
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement>;
}

function YearbookSpread({ member, onClose, closeButtonRef }: YearbookSpreadProps) {
  const fullName = buildYearbookFullName(member);
  const membershipDate = formatYearbookMembershipDate(member.membership_year, member.membership_month);
  const hasAuthoredMessage = Boolean(
    member.biography?.trim() || member.personal_reflections?.trim() || member.message_to_future_generations?.trim(),
  );
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsAnimating(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className={`yearbook-spread-overlay ${isAnimating ? 'yearbook-spread-overlay-open' : ''}`}
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="yearbook-spread" role="dialog" aria-modal="true" aria-labelledby="yearbook-spread-title">
        <button
          ref={closeButtonRef}
          type="button"
          className="yearbook-spread-close"
          aria-label="Close yearbook spread"
          onClick={onClose}
        >
          <X size={19} />
        </button>

        <div className={`yearbook-spread-page yearbook-spread-left ${isAnimating ? 'yearbook-page-turned' : ''}`}>
          <div className="yearbook-spread-portrait">
            {member.photo?.storage_path ? (
              <img src={member.photo.storage_path} alt={member.photo.alt_text ?? `Portrait of ${fullName}`} />
            ) : (
              <span className="yearbook-spread-portrait-empty" aria-hidden="true">
                <ImageOff size={28} strokeWidth={1.2} />
                <small>Awaiting approved photograph</small>
              </span>
            )}
          </div>
          <p className="yearbook-spread-kicker">Brother</p>
          <h3 id="yearbook-spread-title">{fullName}</h3>
          <dl className="yearbook-spread-details">
            {membershipDate && (
              <div><dt>Membership</dt><dd>{membershipDate}</dd></div>
            )}
            {member.membership_type && (
              <div><dt>Type</dt><dd>{member.membership_type}</dd></div>
            )}
          </dl>
        </div>

        <div className={`yearbook-spread-page yearbook-spread-right ${isAnimating ? 'yearbook-page-turned' : ''}`}>
          <p className="yearbook-spread-section-label">In My Own Words</p>
          <h4>Reflections and Legacy</h4>
          {hasAuthoredMessage ? (
            <div className="yearbook-spread-message">
              {member.biography?.trim() && <section><h5>Biography</h5><p>{member.biography}</p></section>}
              {member.personal_reflections?.trim() && <section><h5>Personal Reflections</h5><p>{member.personal_reflections}</p></section>}
              {member.message_to_future_generations?.trim() && <section><h5>Message to Future Generations</h5><p>{member.message_to_future_generations}</p></section>}
            </div>
          ) : (
            <div className="yearbook-spread-message-placeholder">
              <BookOpenText size={24} strokeWidth={1.3} aria-hidden="true" />
              <p>
                This brother&rsquo;s personal reflections and message to future generations will appear here once
                they are shared through the approved member-authoring workflow.
              </p>
              <span>In My Own Words is reserved for the brother&rsquo;s own voice.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default DigitalYearbookSection;
