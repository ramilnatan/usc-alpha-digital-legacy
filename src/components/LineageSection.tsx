import { useCallback, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  Minus,
  Plus,
} from 'lucide-react';

import {
  getLineageChildren,
  getLineageChapterById,
  getLineageDirectBranches,
  LINEAGE_ORIGIN_ID,
  type LineageChapter,
  type LineageRegion,
} from '@/data/lineage';

import LineageChapterModal from '@/components/LineageChapterModal';

const directBranches = getLineageDirectBranches();

const leftBranches = directBranches.filter(
  (_, index) => index % 2 === 0,
);

const rightBranches = directBranches.filter(
  (_, index) => index % 2 !== 0,
);

const branchesWithChildren = directBranches.filter(
  (chapter) => getLineageChildren(chapter.id).length > 0,
);

function getRegionLabel(region: LineageRegion): string {
  switch (region) {
    case 'CEBU':
      return 'Cebu';
    case 'SOUTHERN_LEYTE':
      return 'Southern Leyte';
    default:
      return '';
  }
}

function LineageSection() {
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);

  const [expandedChapterIds, setExpandedChapterIds] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const selectedChapter = selectedChapterId
    ? getLineageChapterById(selectedChapterId) ?? null
    : null;

  const allExpandableBranchesOpen = branchesWithChildren.every(
    (chapter) => expandedChapterIds.has(chapter.id),
  );

  function toggleChapterExpansion(chapterId: string): void {
    setExpandedChapterIds((current) => {
      const next = new Set(current);

      if (next.has(chapterId)) {
        next.delete(chapterId);
      } else {
        next.add(chapterId);
      }

      return next;
    });
  }

  function toggleAllBranches(): void {
    setExpandedChapterIds(
      allExpandableBranchesOpen
        ? new Set()
        : new Set(branchesWithChildren.map((chapter) => chapter.id)),
    );
  }

  const closeChapterModal = useCallback(() => {
    setSelectedChapterId(null);
  }, []);

  function renderChapterNode(chapter: LineageChapter) {
    const children = getLineageChildren(chapter.id);
    const isSelected = selectedChapterId === chapter.id;
    const isExpanded = expandedChapterIds.has(chapter.id);
    const regionLabel = getRegionLabel(chapter.region);

    return (
      <article className="lineage-node-group" key={chapter.id}>
        <button
          type="button"
          className={`lineage-node-button${isSelected ? ' lineage-node-selected' : ''}`}
          aria-pressed={isSelected}
          onClick={() => setSelectedChapterId(chapter.id)}
        >
          <span className="lineage-node-indicator" aria-hidden="true">
            <span />
          </span>

          <span className="lineage-node-copy">
            <span className="lineage-node-title">
              {chapter.name}
            </span>

            {chapter.organizerCredits.length > 0 ? (
              <span className="lineage-node-organizers">
                {chapter.organizerCredits
                  .map((credit) => credit.name)
                  .join(' and ')}
              </span>
            ) : (
              <span className="lineage-node-organizers">
                {regionLabel || 'Confirmed direct branch'}
              </span>
            )}
          </span>

          {children.length > 0 ? (
            <span
              className="lineage-node-child-count"
              aria-label={`${children.length} descendant chapter`}
            >
              {children.length}
            </span>
          ) : null}
        </button>

        {children.length > 0 ? (
          <div className="lineage-descendant-control">
            <button
              type="button"
              className="lineage-expand-button"
              aria-expanded={isExpanded}
              onClick={() => toggleChapterExpansion(chapter.id)}
            >
              {isExpanded ? (
                <ChevronDown size={15} aria-hidden="true" />
              ) : (
                <ChevronRight size={15} aria-hidden="true" />
              )}

              {isExpanded ? 'Hide descendant' : 'Show descendant'}
            </button>

            {isExpanded ? (
              <div className="lineage-child-nodes">
                {children.map((child) => (
                  <button
                    type="button"
                    className={`lineage-child-node${selectedChapterId === child.id ? ' lineage-child-node-selected' : ''}`}
                    key={child.id}
                    aria-pressed={selectedChapterId === child.id}
                    onClick={() => setSelectedChapterId(child.id)}
                  >
                    <GitBranch size={15} aria-hidden="true" />
                    <span>{child.name}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <section
      id="lineage"
      className="lineage-section"
      aria-labelledby="lineage-page-title"
    >
      <div className="lineage-container">
        <header className="lineage-hero">
          <p className="lineage-kicker">
            USC ALPHA HERITAGE TREE
          </p>

          <h2 id="lineage-page-title">
            THE LINEAGE
          </h2>

          <p className="lineage-hero-subtitle">
            One Root. Many Branches. One Enduring Legacy.
          </p>

          <span className="lineage-hero-rule" aria-hidden="true" />

          <p className="lineage-hero-description">
            Discover the chapters whose organizational heritage
            connects to the USC Alpha origin, and recognize the
            brothers whose efforts helped establish and grow them.
          </p>
        </header>

        <div className="lineage-introduction">
          <p className="lineage-eyebrow">
            ONE ORIGIN, AN EXPANDING HERITAGE
          </p>

          <h3>
            Every branch carries a story.
          </h3>

          <p>
            Founded on September 12, 1990 at USC Talamban,
            USC Alpha stands as the origin chapter of the
            organizational lineage presented here.
          </p>

          <p>
            The connections in this tree represent chapter
            relationships. Organizer acknowledgements separately
            recognize the brothers who helped establish or recruit
            for each chapter.
          </p>
        </div>

        <section
          className="lineage-tree-section"
          aria-labelledby="lineage-tree-heading"
        >
          <div className="lineage-tree-heading">
            <div>
              <p className="lineage-eyebrow">
                EXPLORE THE CHAPTER CONNECTIONS
              </p>

              <h3 id="lineage-tree-heading">
                The USC Alpha Heritage Tree
              </h3>

              <p>
                Select a chapter to view its historical details.
                Expand a branch to discover its descendants.
              </p>
            </div>

            <button
              type="button"
              className="lineage-expand-all"
              onClick={toggleAllBranches}
              disabled={branchesWithChildren.length === 0}
            >
              {allExpandableBranchesOpen ? (
                <Minus size={16} aria-hidden="true" />
              ) : (
                <Plus size={16} aria-hidden="true" />
              )}

              {allExpandableBranchesOpen
                ? 'Collapse branches'
                : 'Expand branches'}
            </button>
          </div>

          <div className="lineage-tree-legend">
            <span>
              <span className="lineage-legend-origin" aria-hidden="true" />
              Origin chapter
            </span>

            <span>
              <span className="lineage-legend-branch" aria-hidden="true" />
              Direct chapter branch
            </span>

            <span>
              <span className="lineage-legend-descendant" aria-hidden="true" />
              Descendant chapter
            </span>
          </div>

          <div className="lineage-tree-canvas">
            <svg
              className="lineage-tree-art"
              viewBox="0 0 1200 1200"
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <path
                className="lineage-tree-trunk"
                d="M600 1140 C510 1050 690 950 600 850 C510 750 690 660 590 555 C505 455 680 355 600 205"
              />

              {leftBranches.map((chapter, index) => {
                const nodeY = 90 + index * 125;
                const trunkY = Math.min(1080, nodeY + 225);

                return (
                  <g key={chapter.id}>
                    <path
                      className="lineage-tree-branch"
                      d={`M600 ${trunkY} C545 ${trunkY - 24} 535 ${nodeY + 46} 470 ${nodeY + 46}`}
                    />
                    <circle
                      className="lineage-tree-junction"
                      cx="600"
                      cy={trunkY}
                      r="5"
                    />
                  </g>
                );
              })}

              {rightBranches.map((chapter, index) => {
                const nodeY = 90 + index * 125;
                const trunkY = Math.min(1080, nodeY + 225);

                return (
                  <g key={chapter.id}>
                    <path
                      className="lineage-tree-branch"
                      d={`M600 ${trunkY} C655 ${trunkY - 24} 665 ${nodeY + 46} 730 ${nodeY + 46}`}
                    />
                    <circle
                      className="lineage-tree-junction"
                      cx="600"
                      cy={trunkY}
                      r="5"
                    />
                  </g>
                );
              })}

              <path
                className="lineage-tree-root"
                d="M600 1080 C535 1115 500 1140 465 1172 M600 1080 C665 1115 700 1140 735 1172"
              />

              <ellipse
                className="lineage-tree-leaf"
                cx="545"
                cy="410"
                rx="18"
                ry="8"
                transform="rotate(-35 545 410)"
              />
              <ellipse
                className="lineage-tree-leaf"
                cx="650"
                cy="520"
                rx="18"
                ry="8"
                transform="rotate(35 650 520)"
              />
              <ellipse
                className="lineage-tree-leaf"
                cx="550"
                cy="690"
                rx="17"
                ry="7"
                transform="rotate(-35 550 690)"
              />
              <ellipse
                className="lineage-tree-leaf"
                cx="650"
                cy="800"
                rx="17"
                ry="7"
                transform="rotate(35 650 800)"
              />
            </svg>

            <div className="lineage-tree-column lineage-tree-column-left">
              {leftBranches.map(renderChapterNode)}
            </div>

            <div className="lineage-tree-column lineage-tree-column-right">
              {rightBranches.map(renderChapterNode)}
            </div>

            <button
              type="button"
              className={`lineage-origin-node${selectedChapterId === LINEAGE_ORIGIN_ID ? ' lineage-origin-node-selected' : ''}`}
              aria-pressed={selectedChapterId === LINEAGE_ORIGIN_ID}
              onClick={() => setSelectedChapterId(LINEAGE_ORIGIN_ID)}
            >
              <span className="lineage-origin-kicker">
                ORIGIN CHAPTER
              </span>

              <strong>USC ALPHA</strong>

              <span className="lineage-origin-date">
                September 12, 1990
              </span>

              <span className="lineage-origin-location">
                Talamban, Cebu
              </span>
            </button>
          </div>
        </section>

        {selectedChapter ? (
          <LineageChapterModal
            chapter={selectedChapter}
            onClose={closeChapterModal}
          />
        ) : null}
        <footer className="lineage-page-footer">
          <p className="lineage-eyebrow">
            PRESERVING OUR ORGANIZATIONAL HERITAGE
          </p>

          <p>
            This initial presentation is a foundation for
            preserving and understanding the USC Alpha lineage.
            As additional historical records become available,
            the tree may be expanded, refined, and further
            documented.
          </p>

          <p className="lineage-history-note">
            Chapter connections represent organizational
            lineage. Organizer credits recognize individual
            contributions and do not imply parent-chapter
            relationships.
          </p>
        </footer>
      </div>
    </section>
  );
}

export default LineageSection;
