import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenText, CalendarDays, ImageOff, Search, UserRound, X } from 'lucide-react';
import { useMemberPhotoUrl } from '@/hooks/useMemberPhotoUrl';
import { usePrivateYearbook } from '@/hooks/usePrivateYearbook';
import {
  buildYearbookFullName,
  formatYearbookMembershipDate,
  YEARBOOK_MONTH_LABELS,
  type YearbookMember,
} from '@/data/yearbookRecords';

interface DigitalYearbookSectionProps {
  members?: readonly YearbookMember[];
}

function sortChronologically(members: readonly YearbookMember[]): YearbookMember[] {
  return [...members].sort((memberA, memberB) => {
    const yearA = memberA.membership_year ?? Number.POSITIVE_INFINITY;
    const yearB = memberB.membership_year ?? Number.POSITIVE_INFINITY;
    if (yearA !== yearB) return yearA - yearB;

    const monthA = memberA.membership_month ?? Number.POSITIVE_INFINITY;
    const monthB = memberB.membership_month ?? Number.POSITIVE_INFINITY;
    if (monthA !== monthB) return monthA - monthB;

    const lastNameOrder = memberA.last_name.trim().localeCompare(
      memberB.last_name.trim(),
      undefined,
      { sensitivity: 'base' },
    );
    if (lastNameOrder !== 0) return lastNameOrder;

    const firstNameOrder = memberA.first_name.trim().localeCompare(
      memberB.first_name.trim(),
      undefined,
      { sensitivity: 'base' },
    );
    if (firstNameOrder !== 0) return firstNameOrder;

    return memberA.member_id.localeCompare(
      memberB.member_id,
      undefined,
      { numeric: true, sensitivity: 'base' },
    );
  });
}

function DigitalYearbookSection({ members: suppliedMembers }: DigitalYearbookSectionProps) {
  const {
    members: loadedMembers,
    isLoading,
    loadError,
    refresh,
  } = usePrivateYearbook(suppliedMembers === undefined);

  const members = suppliedMembers ?? loadedMembers;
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
  const [regularPage, setRegularPage] = useState(1);
  const [honoraryPage, setHonoraryPage] = useState(1);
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
  const regularMembers = useMemo(
    () => filteredMembers.filter((member) => member.membership_type?.trim().toUpperCase() !== 'HONORARY'),
    [filteredMembers],
  );

  const honoraryMembers = useMemo(
    () => filteredMembers.filter((member) => member.membership_type?.trim().toUpperCase() === 'HONORARY'),
    [filteredMembers],
  );

  const activeMemberIndex = activeMember
    ? filteredMembers.findIndex((item) => item.id === activeMember.id)
    : -1;
  useEffect(() => {
    setRegularPage(1);
    setHonoraryPage(1);
  }, [searchTerm, selectedYear, selectedMonth]);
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

        {isLoading ? (
          <div className="yearbook-empty" role="status" aria-live="polite">
            <div className="yearbook-empty-icon" aria-hidden="true">
              <BookOpenText size={26} strokeWidth={1.3} />
            </div>
            <h3>Opening our Yearbook...</h3>
            <p>Gathering our active brothers and their stories.</p>
          </div>
        ) : loadError ? (
          <div className="yearbook-empty" role="alert">
            <div className="yearbook-empty-icon" aria-hidden="true">
              <BookOpenText size={26} strokeWidth={1.3} />
            </div>
            <h3>Our Yearbook could not be loaded.</h3>
            <p>{loadError}</p>
            <button
              type="button"
              className="yearbook-filter-reset"
              onClick={() => void refresh()}
            >
              Try again
            </button>
          </div>
        ) : sortedMembers.length > 0 ? (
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

            {regularMembers.length > 0 || honoraryMembers.length > 0 ? (
              <div className="yearbook-collections">
                <YearbookMemberCollection
                  title="Our Brothers"
                  members={regularMembers}
                  currentPage={regularPage}
                  onPageChange={setRegularPage}
                  onSelect={setActiveMember}
                />
                <YearbookMemberCollection
                  title="Honorary Brothers"
                  members={honoraryMembers}
                  currentPage={honoraryPage}
                  onPageChange={setHonoraryPage}
                  onSelect={setActiveMember}
                />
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
                <YearbookSpread member={activeMember} members={filteredMembers} activeIndex={Math.max(activeMemberIndex, 0)} totalMembers={filteredMembers.length} onNavigate={(index) => setActiveMember(filteredMembers[index] ?? null)} onClose={() => setActiveMember(null)} closeButtonRef={closeButtonRef} />
      )}
    </section>
  );
}

function formatYearbookMembershipType(membershipType: string | null): string | null {
  const normalizedType = membershipType?.trim().toUpperCase();
  if (!normalizedType) return null;

  switch (normalizedType) {
    case 'FOUNDER_ORGANIZER': return 'Founder / Organizer';
    case 'PIONEER': return 'Pioneer';
    case 'SURVIVE': return 'Survive';
    case 'WELCOME': return 'Welcome';
    case 'HONORARY': return 'Honorary Brother';
    default: return normalizedType.replace(/_/g, " ");
  }
}

const YEARBOOK_PAGE_SIZE = 12;

type YearbookPageItem = number | 'ellipsis';

function getYearbookPageItems(currentPage: number, totalPages: number): YearbookPageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const candidates = [...new Set([
    1,
    currentPage - 1,
    currentPage,
    currentPage + 1,
    totalPages,
  ])]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);

  const items: YearbookPageItem[] = [];
  let previousPage = 0;

  for (const page of candidates) {
    if (previousPage > 0 && page - previousPage > 1) {
      items.push('ellipsis');
    }
    items.push(page);
    previousPage = page;
  }

  return items;
}

interface YearbookMemberCollectionProps {
  title: string;
  members: readonly YearbookMember[];
  onSelect: (member: YearbookMember) => void;
  currentPage: number;
  onPageChange: (page: number) => void;
}

interface YearbookMemberCardProps {
  member: YearbookMember;
  onSelect: (member: YearbookMember) => void;
}

function YearbookMemberCard({ member, onSelect }: YearbookMemberCardProps) {
  const { photoUrl } = useMemberPhotoUrl(member.photo?.storage_path ?? null);
  const fullName = buildYearbookFullName(member);
  const membershipDate = formatYearbookMembershipDate(member.membership_year, member.membership_month);
  const membershipTypeLabel = formatYearbookMembershipType(member.membership_type);

  return (
    <button
      type="button"
      className="yearbook-card"
      onClick={() => onSelect(member)}
      aria-label={`Open the yearbook spread for ${fullName}`}
    >
      <div className="yearbook-card-portrait">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={member.photo?.alt_text?.trim() || fullName}
          />
        ) : (
          <span className="yearbook-card-portrait-empty" aria-hidden="true">
            <UserRound size={30} strokeWidth={1.2} />
          </span>
        )}
      </div>
      <div className="yearbook-card-copy">
        <h3>{fullName}</h3>
        {membershipDate && <p><CalendarDays size={12} strokeWidth={1.6} aria-hidden="true" /> {membershipDate}</p>}
        {membershipTypeLabel && <span>{membershipTypeLabel}</span>}
      </div>
    </button>
  );
}

function YearbookMemberCollection({
  title,
  members,
  onSelect,
  currentPage,
  onPageChange,
}: YearbookMemberCollectionProps) {
  if (members.length === 0) return null;

  const totalPages = Math.ceil(members.length / YEARBOOK_PAGE_SIZE);
  const safeCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);
  const firstItemIndex = (safeCurrentPage - 1) * YEARBOOK_PAGE_SIZE;
  const lastItemIndex = Math.min(firstItemIndex + YEARBOOK_PAGE_SIZE, members.length);
  const visibleMembers = members.slice(firstItemIndex, lastItemIndex);
  const pageItems = getYearbookPageItems(safeCurrentPage, totalPages);

  return (
    <section className="yearbook-collection" aria-label={title}>
      <h3 className="yearbook-collection-heading">{title}</h3>

      <div className="yearbook-pagination">
        <p className="yearbook-pagination-summary" aria-live="polite">
          Showing {firstItemIndex + 1}–{lastItemIndex} of {members.length} members
        </p>

        {totalPages > 1 && (
          <nav className="yearbook-pagination-controls" aria-label={`${title} pagination`}>
            <button
              type="button"
              className="yearbook-pagination-button"
              disabled={safeCurrentPage === 1}
              aria-label="Previous page"
              onClick={() => onPageChange(safeCurrentPage - 1)}
            >
              ‹ Previous
            </button>

            {pageItems.map((item, index) => (
              item === 'ellipsis' ? (
                <span key={`ellipsis-${index}`} className="yearbook-pagination-ellipsis" aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`yearbook-pagination-button${item === safeCurrentPage ? ' is-current' : ''}`}
                  aria-label={`Go to page ${item}`}
                  aria-current={item === safeCurrentPage ? 'page' : undefined}
                  onClick={() => onPageChange(item)}
                >
                  {item}
                </button>
              )
            ))}

            <button
              type="button"
              className="yearbook-pagination-button"
              disabled={safeCurrentPage === totalPages}
              aria-label="Next page"
              onClick={() => onPageChange(safeCurrentPage + 1)}
            >
              Next ›
            </button>
          </nav>
        )}
      </div>

      <div className="yearbook-grid">
        {visibleMembers.map((member) => (
          <YearbookMemberCard
            key={member.id}
            member={member}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}
interface YearbookSpreadProps {
  member: YearbookMember;
  members: readonly YearbookMember[];
  activeIndex: number;
  totalMembers: number;
  onNavigate: (index: number) => void;
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement>;
}

function YearbookSpread({ member, members, activeIndex, totalMembers, onNavigate, onClose, closeButtonRef }: YearbookSpreadProps) {
  const { photoUrl } = useMemberPhotoUrl(member.photo?.storage_path ?? null);
  const previousMember = activeIndex > 0 ? members[activeIndex - 1] ?? null : null;
  const nextMember = activeIndex < members.length - 1 ? members[activeIndex + 1] ?? null : null;
  const fullName = buildYearbookFullName(member);
  const membershipDate = formatYearbookMembershipDate(member.membership_year, member.membership_month);
  const membershipTypeLabel = formatYearbookMembershipType(member.membership_type);
  const [isAnimating, setIsAnimating] = useState(false);
  const [turnDirection, setTurnDirection] = useState<'next' | 'previous' | null>(null);
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const turnLockRef = useRef(false);
  const isTurning = turnDirection !== null;
  const incomingMember = pendingIndex === null ? null : members[pendingIndex] ?? null;

  const beginPageTurn = (direction: 'next' | 'previous') => {
    if (turnLockRef.current || !isAnimating) return;
    const targetIndex = activeIndex + (direction === 'next' ? 1 : -1);
    if (targetIndex < 0 || targetIndex >= members.length) return;
    turnLockRef.current = true;
    setPendingIndex(targetIndex);
    setTurnDirection(direction);
  };

  const handlePageTurnAnimationEnd = (event: React.AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (pendingIndex !== null) onNavigate(pendingIndex);
    setPendingIndex(null);
    setTurnDirection(null);
    turnLockRef.current = false;
  };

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
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={member.photo?.alt_text?.trim() || fullName}
              />
            ) : (
              <span className="yearbook-spread-portrait-empty" aria-hidden="true">
                <ImageOff size={28} strokeWidth={1.2} />
                <small>Portrait not available yet</small>
              </span>
            )}
          </div>
          <h3 id="yearbook-spread-title">{fullName}</h3>
          <dl className="yearbook-spread-details">
            {membershipDate && (
              <div><dt>Membership</dt><dd>{membershipDate}</dd></div>
            )}
            {membershipTypeLabel && (
  <div><dt>Type</dt><dd>{membershipTypeLabel}</dd></div>
)}
          </dl>
        </div>

        <div className={`yearbook-spread-page yearbook-spread-right ${isAnimating ? 'yearbook-page-turned' : ''}`}>
          <p className="yearbook-spread-section-label">In My Own Words</p>
          <h4>Reflections and Legacy</h4>
          <div className="yearbook-spread-message">
            <section>
              <h5>Biography</h5>
              {member.biography?.trim() ? (
                <p>{member.biography}</p>
              ) : (
                <p className="yearbook-story-empty">A brother&rsquo;s journey, background, and important milestones will be shared here.</p>
              )}
            </section>

            <section>
              <h5>Personal Reflections</h5>
              {member.personal_reflections?.trim() ? (
                <p>{member.personal_reflections}</p>
              ) : (
                <p className="yearbook-story-empty">Memories, experiences, friendships, and lessons from brotherhood will be shared here.</p>
              )}
            </section>

            <section>
              <h5>Message to Future Generations</h5>
              {member.message_to_future_generations?.trim() ? (
                <p>{member.message_to_future_generations}</p>
              ) : (
                <p className="yearbook-story-empty">Words of wisdom and encouragement for the brothers who follow will be shared here.</p>
              )}
            </section>
          </div>
        </div>

        {isTurning && incomingMember && (
          <div
            className={`yearbook-turn-sheet yearbook-turn-sheet-${turnDirection}`}
            aria-hidden="true"
            onAnimationEnd={handlePageTurnAnimationEnd}
          >
            <div className="yearbook-turn-sheet-face yearbook-turn-sheet-front">
              <span className="yearbook-turn-sheet-mark">USC ALPHA</span>
              <span className="yearbook-turn-sheet-rule" />
              <span className="yearbook-turn-sheet-word">Our Legacy</span>
            </div>
            <div className="yearbook-turn-sheet-face yearbook-turn-sheet-back">
              <span className="yearbook-turn-sheet-kicker">
                {turnDirection === 'next' ? 'UP NEXT IN OUR LEGACY' : 'RETURNING TO OUR LEGACY'}
              </span>
              <strong>{buildYearbookFullName(incomingMember)}</strong>
              <small>
                {formatYearbookMembershipDate(incomingMember.membership_year, incomingMember.membership_month) ?? 'USC Alpha Brother'}
              </small>
              <small>
                {formatYearbookMembershipType(incomingMember.membership_type) ?? 'Brotherhood and Legacy'}
              </small>
            </div>
          </div>
        )}
        <nav className="yearbook-spread-navigation" aria-label="Yearbook brother navigation">
          <button
            type="button"
            className="yearbook-spread-nav-button"
            disabled={!previousMember || isTurning || !isAnimating}
            aria-label={previousMember ? `Previous brother: ${buildYearbookFullName(previousMember)}` : "No previous brother available"}
            onClick={() => beginPageTurn('previous')}
          >
            <span aria-hidden="true">‹</span>
            Previous
          </button>
          <p className="yearbook-spread-position" aria-live="polite">
            Brother {String(activeIndex + 1).padStart(2, '0')} of {String(totalMembers).padStart(2, '0')}
          </p>
          <button
            type="button"
            className="yearbook-spread-nav-button"
            disabled={!nextMember || isTurning || !isAnimating}
            aria-label={nextMember ? `Next brother: ${buildYearbookFullName(nextMember)}` : "No next brother available"}
            onClick={() => beginPageTurn('next')}
          >
            Next
            <span aria-hidden="true">›</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

export default DigitalYearbookSection;
