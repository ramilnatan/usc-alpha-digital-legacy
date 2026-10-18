import { useState } from 'react';
import { Search, UserPlus, UsersRound } from 'lucide-react';
import MemberEncodingForm from '@/components/MemberEncodingForm';

function MemberDirectorySection() {
  const [isEncodingFormOpen, setIsEncodingFormOpen] = useState(false);

  return (
    <section
      id="member-directory"
      className="directory-section scroll-mt-28"
      aria-labelledby="member-directory-title"
    >
      <div className="directory-card">
        <p className="directory-kicker">Community</p>
        <h2 id="member-directory-title" className="directory-title">Member Directory</h2>
        <p className="directory-copy">
          Preserving the identity and history of USC Alpha members.
        </p>

        <div className="directory-toolbar">
          <div className="directory-field directory-field-grow">
            <label className="directory-label" htmlFor="directory-search">
              Search members
              <span className="directory-label-hint"> &middot; Member ID, first, middle, or last name</span>
            </label>
            <div className="directory-search-shell">
              <Search size={15} className="directory-search-icon" aria-hidden="true" />
              <input
                id="directory-search"
                className="directory-input directory-input-search"
                type="search"
                placeholder="Available when the directory is connected"
                disabled
                aria-disabled="true"
                title="Activates when the directory is connected"
              />
            </div>
          </div>
          <div className="directory-field">
            <label className="directory-label" htmlFor="directory-filter-type">Membership Type</label>
            <select
              id="directory-filter-type"
              className="directory-select"
              disabled
              aria-disabled="true"
              title="Activates when the directory is connected"
            >
              <option value="">All types</option>
              <option value="SURVIVE">SURVIVE</option>
              <option value="WELCOME">WELCOME</option>
            </select>
          </div>
          <div className="directory-field">
            <label className="directory-label" htmlFor="directory-filter-status">Active Status</label>
            <select
              id="directory-filter-status"
              className="directory-select"
              disabled
              aria-disabled="true"
              title="Activates when the directory is connected"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <button
            type="button"
            className="directory-encode-btn"
            aria-expanded={isEncodingFormOpen}
            onClick={() => setIsEncodingFormOpen((open) => !open)}
          >
            <UserPlus size={15} strokeWidth={1.8} aria-hidden="true" />
            Encode New Member
          </button>
        </div>

        <p className="directory-note directory-toolbar-note">
          Search and filters activate automatically once the secure backend connection is approved. No
          member records exist behind these controls yet.
        </p>

        <div className="directory-table-wrap">
          <table className="directory-table">
            <caption className="sr-only">
              USC Alpha master members. The directory is not connected yet, so no records are listed.
            </caption>
            <thead>
              <tr>
                <th scope="col">Member ID</th>
                <th scope="col">Full Name</th>
                <th scope="col">Membership Type</th>
                <th scope="col">Membership Year</th>
                <th scope="col">Original Chapter</th>
                <th scope="col">Active Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={7}>
                  <div className="directory-empty">
                    <UsersRound className="directory-empty-icon" size={28} strokeWidth={1.5} aria-hidden="true" />
                    <p className="directory-empty-title">Member directory is not connected yet.</p>
                    <p className="directory-empty-copy">
                      No member records are displayed because the secure backend connection has not been
                      approved. Verified Master Members will appear here once integration is complete.
                    </p>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {isEncodingFormOpen && (
          <MemberEncodingForm onClose={() => setIsEncodingFormOpen(false)} />
        )}
      </div>
    </section>
  );
}

export default MemberDirectorySection;
