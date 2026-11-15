import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  UsersRound,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import CommunityDirectoryMemberModal, {
  type CommunityDirectoryClassification,
  type CommunityDirectoryMember,
} from './CommunityDirectoryMemberModal';

type ClassificationFilter = CommunityDirectoryClassification | 'ALL';

const classificationLabels: Record<CommunityDirectoryClassification, string> = {
  FOUNDER_ORGANIZER: 'Founder / Organizer',
  PIONEER: 'Pioneer',
  SURVIVE: 'SURVIVE',
  WELCOME: 'WELCOME',
  HONORARY: 'HONORARY',
};

function getFullName(member: CommunityDirectoryMember): string {
  return [
    member.first_name,
    member.middle_name,
    member.last_name,
    member.suffix,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => part.trim())
    .join(' ');
}

function matchesSearch(
  member: CommunityDirectoryMember,
  searchTerm: string,
): boolean {
  if (!searchTerm) return true;

  const searchableValues = [
    member.member_id,
    member.first_name,
    member.middle_name,
    member.last_name,
    member.suffix,
  ];

  return searchableValues.some((value) =>
    value?.toLocaleLowerCase().includes(searchTerm),
  );
}

function CommunityDirectorySection() {
  const [members, setMembers] = useState<CommunityDirectoryMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [classificationFilter, setClassificationFilter] =
    useState<ClassificationFilter>('ALL');

  const [openYear, setOpenYear] = useState<number | null>(null);
  const [selectedMember, setSelectedMember] =
    useState<CommunityDirectoryMember | null>(null);

  useEffect(() => {
    let isCurrentRequest = true;

    const loadMembers = async () => {
      setIsLoading(true);
      setLoadError(null);

      const { data, error } = await supabase
        .from('master_members')
        .select(
          'member_id, first_name, middle_name, last_name, suffix, membership_type, membership_month, membership_year, original_chapter',
        )
        .order('membership_year', { ascending: true })
        .order('membership_month', { ascending: true })
        .order('last_name', { ascending: true })
        .order('first_name', { ascending: true });

      if (!isCurrentRequest) return;

      if (error) {
        setMembers([]);
        setLoadError(error.message);
      } else {
        setMembers(
          (data ?? []) as unknown as CommunityDirectoryMember[],
        );
      }

      setIsLoading(false);
    };

    void loadMembers();

    return () => {
      isCurrentRequest = false;
    };
  }, [retryKey]);

  const normalizedSearch = searchInput.trim().toLocaleLowerCase();

  const filteredMembers = useMemo(() => {
    return members.filter((member) => {
      const matchesClassification =
        classificationFilter === 'ALL' ||
        member.membership_type === classificationFilter;

      return (
        matchesClassification &&
        matchesSearch(member, normalizedSearch)
      );
    });
  }, [members, classificationFilter, normalizedSearch]);

  const heritageMembers = useMemo(
    () =>
      filteredMembers.filter(
        (member) =>
          member.membership_type === 'FOUNDER_ORGANIZER' ||
          member.membership_type === 'PIONEER',
      ),
    [filteredMembers],
  );

  const regularMembers = useMemo(
    () =>
      filteredMembers.filter(
        (member) =>
          member.membership_type !== 'FOUNDER_ORGANIZER' &&
          member.membership_type !== 'PIONEER',
      ),
    [filteredMembers],
  );

  const yearGroups = useMemo(() => {
    const groupedMembers = new Map<number, CommunityDirectoryMember[]>();

    regularMembers.forEach((member) => {
      const existingMembers = groupedMembers.get(member.membership_year);

      if (existingMembers) {
        existingMembers.push(member);
      } else {
        groupedMembers.set(member.membership_year, [member]);
      }
    });

    return Array.from(groupedMembers.entries()).sort(
      ([yearA], [yearB]) => yearA - yearB,
    );
  }, [regularMembers]);

  const handleRetry = () => {
    setRetryKey((current) => current + 1);
  };

  const handleYearToggle = (year: number) => {
    setOpenYear((current) => (current === year ? null : year));
  };

  const isSearchActive = normalizedSearch.length > 0;
  const isFiltered =
    classificationFilter !== 'ALL' || isSearchActive;

  return (
    <section
      id="member-directory"
      className="community-directory-section scroll-mt-28"
      aria-labelledby="member-directory-title"
    >
      <div className="community-directory-card">
        <p className="community-directory-kicker">Community</p>

        <h2
          id="member-directory-title"
          className="community-directory-title"
        >
          Member Directory
        </h2>

        <p className="community-directory-copy">
          Preserving the identity and history of USC Alpha members.
        </p>

        <div className="community-directory-toolbar">
          <div className="community-directory-field community-directory-field-grow">
            <label
              className="community-directory-label"
              htmlFor="directory-search"
            >
              Search members
              <span> · Member ID, first, middle, or last name</span>
            </label>

            <div className="community-directory-search-shell">
              <Search
                size={16}
                className="community-directory-search-icon"
                aria-hidden="true"
              />

              <input
                id="directory-search"
                className="community-directory-input"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by Member ID or name"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="community-directory-field">
            <label
              className="community-directory-label"
              htmlFor="directory-filter-classification"
            >
              Member Classification
            </label>

            <select
              id="directory-filter-classification"
              className="community-directory-select"
              value={classificationFilter}
              onChange={(event) =>
                setClassificationFilter(
                  event.target.value as ClassificationFilter,
                )
              }
            >
              <option value="ALL">All classifications</option>
              <option value="FOUNDER_ORGANIZER">Founder / Organizer</option>
              <option value="PIONEER">Pioneer</option>
              <option value="SURVIVE">SURVIVE</option>
              <option value="WELCOME">WELCOME</option>
              <option value="HONORARY">HONORARY</option>
            </select>
          </div>
        </div>

        <div className="community-directory-content" aria-live="polite">
          {isLoading && (
            <div className="community-directory-status" role="status">
              <Loader2
                size={22}
                className="community-directory-spinner"
                aria-hidden="true"
              />
              <span>Loading verified Master Members...</span>
            </div>
          )}

          {!isLoading && loadError && (
            <div
              className="community-directory-error"
              role="alert"
            >
              <UsersRound size={25} aria-hidden="true" />

              <div>
                <h3>Unable to load the Member Directory</h3>
                <p>
                  The member records could not be retrieved. Please try
                  again. Details: {loadError}
                </p>
              </div>

              <button
                type="button"
                className="community-directory-retry"
                onClick={handleRetry}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {!isLoading && !loadError && filteredMembers.length === 0 && (
            <div className="community-directory-empty" role="status">
              <UsersRound
                size={30}
                strokeWidth={1.5}
                aria-hidden="true"
              />

              <h3>
                {isSearchActive
                  ? 'No matching members found'
                  : classificationFilter === 'PIONEER'
                    ? 'No Pioneer members are classified yet'
                    : classificationFilter !== 'ALL'
                      ? `No ${classificationLabels[classificationFilter]} members found`
                      : 'No member records are available yet'}
              </h3>

              <p>
                {isSearchActive
                  ? 'Try another Member ID or name, or adjust the classification filter.'
                  : classificationFilter === 'PIONEER'
                    ? 'Recognized Pioneer records will appear here when their Master Member classification is updated.'
                    : classificationFilter !== 'ALL'
                      ? 'There are currently no records matching this classification.'
                      : 'Verified Master Member records will appear here once available.'}
              </p>

              {isFiltered && (
                <button
                  type="button"
                  className="community-directory-clear-filter"
                  onClick={() => {
                    setSearchInput('');
                    setClassificationFilter('ALL');
                  }}
                >
                  Clear search and filters
                </button>
              )}
            </div>
          )}

          {!isLoading && !loadError && filteredMembers.length > 0 && (
            <>
              {(classificationFilter === 'ALL' ||
                classificationFilter === 'FOUNDER_ORGANIZER' ||
                classificationFilter === 'PIONEER') && (
                <section
                  className="community-directory-heritage"
                  aria-labelledby="community-directory-heritage-title"
                >
                  <div className="community-directory-group-heading">
                    <div>
                      <p className="community-directory-group-kicker">
                        Heritage Recognition
                      </p>

                      <h3 id="community-directory-heritage-title">
                        Founder & Pioneers
                      </h3>

                      <p>
                        Recognizing Founder / Organizer and Pioneer members
                        whose histories helped establish USC Alpha.
                      </p>
                    </div>

                    <span className="community-directory-count">
                      {heritageMembers.length}{' '}
                      {heritageMembers.length === 1 ? 'member' : 'members'}
                    </span>
                  </div>

                  {heritageMembers.length > 0 ? (
                    <ul className="community-directory-member-list">
                      {heritageMembers.map((member) => (
                        <li key={member.member_id}>
                          <button
                            type="button"
                            className="community-directory-member-row community-directory-heritage-row"
                            onClick={() => setSelectedMember(member)}
                            aria-label={`View ${getFullName(member)} profile`}
                          >
                            <span className="community-directory-member-identity">
                              <strong>{getFullName(member)}</strong>
                              <span>Member ID: {member.member_id}</span>
                            </span>

                            <span className="community-directory-member-classification">
                              {classificationLabels[member.membership_type]}
                            </span>

                            <span className="community-directory-member-year">
                              {member.membership_year}
                            </span>

                            <ChevronRight
                              size={18}
                              aria-hidden="true"
                              className="community-directory-member-arrow"
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="community-directory-heritage-empty">
                      {isSearchActive
                        ? 'No Founder / Organizer or Pioneer members match the current search.'
                        : 'No Founder / Organizer or Pioneer members have been classified yet. Their records will appear here when the corresponding Master Member classifications are updated.'}
                    </div>
                  )}
                </section>
              )}

              {classificationFilter !== 'PIONEER' &&
                classificationFilter !== 'FOUNDER_ORGANIZER' &&
                yearGroups.length > 0 && (
                  <section
                    className="community-directory-years"
                    aria-labelledby="community-directory-years-title"
                  >
                    <div className="community-directory-group-heading">
                      <div>
                        <p className="community-directory-group-kicker">
                          Community Records
                        </p>

                        <h3 id="community-directory-years-title">
                          Members by Survival Year
                        </h3>

                        <p>
                          Select a year to explore its member records.
                        </p>
                      </div>
                    </div>

                    <div className="community-directory-year-list">
                      {yearGroups.map(([year, yearMembers]) => {
                        const isOpen = openYear === year;
                        const panelId = `community-directory-year-${year}`;

                        return (
                          <div
                            className={`community-directory-year-group${isOpen ? ' is-open' : ''}`}
                            key={year}
                          >
                            <h4 className="community-directory-year-heading">
                              <button
                                type="button"
                                className="community-directory-year-toggle"
                                aria-expanded={isOpen}
                                aria-controls={panelId}
                                onClick={() => handleYearToggle(year)}
                              >
                                <span className="community-directory-year-label">
                                  {year}
                                </span>

                                <span className="community-directory-count">
                                  {yearMembers.length}{' '}
                                  {yearMembers.length === 1
                                    ? 'member'
                                    : 'members'}
                                </span>

                                <ChevronDown
                                  size={19}
                                  aria-hidden="true"
                                  className="community-directory-year-chevron"
                                />
                              </button>
                            </h4>

                            {isOpen && (
                              <ul
                                id={panelId}
                                className="community-directory-member-list community-directory-year-members"
                              >
                                {yearMembers.map((member) => (
                                  <li key={member.member_id}>
                                    <button
                                      type="button"
                                      className="community-directory-member-row"
                                      onClick={() =>
                                        setSelectedMember(member)
                                      }
                                      aria-label={`View ${getFullName(member)} profile`}
                                    >
                                      <span className="community-directory-member-identity">
                                        <strong>{getFullName(member)}</strong>
                                        <span>
                                          Member ID: {member.member_id}
                                        </span>
                                      </span>

                                      <span className="community-directory-member-classification">
                                        {
                                          classificationLabels[
                                            member.membership_type
                                          ]
                                        }
                                      </span>

                                      <span className="community-directory-member-year">
                                        {member.membership_year}
                                      </span>

                                      <ChevronRight
                                        size={18}
                                        aria-hidden="true"
                                        className="community-directory-member-arrow"
                                      />
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
            </>
          )}
        </div>

        <p className="community-directory-footnote">
          Member encoding is restricted to authorized administrators through
          the Admin Dashboard.
        </p>
      </div>

      <CommunityDirectoryMemberModal
        member={selectedMember}
        onClose={() => setSelectedMember(null)}
      />
    </section>
  );
}

export default CommunityDirectorySection;