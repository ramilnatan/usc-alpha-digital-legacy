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

const TREE_VIEWBOX_WIDTH = 1400;
const TREE_VIEWBOX_HEIGHT = 1500;

interface TreeNodePosition {
  readonly x: number;
  readonly y: number;
  readonly side: 'left' | 'right';
}

const directBranches = getLineageDirectBranches();
const branchesWithChildren = directBranches.filter(
  (chapter) => getLineageChildren(chapter.id).length > 0,
);

/**
 * Stable artwork anchors for the currently documented branches.
 * The fallback keeps newly added records visible until an administrator-managed
 * position field is introduced with the future lineage data source.
 */
const TREE_NODE_POSITIONS: Readonly<Record<string, TreeNodePosition>> = {
  'alpha-minglanilla': { x: 195, y: 250, side: 'left' },
  'alpha-compre': { x: 375, y: 365, side: 'left' },
  'alpha-kamagong': { x: 180, y: 495, side: 'left' },
  'alpha-jakosalem': { x: 365, y: 625, side: 'left' },
  'alpha-consolacion': { x: 190, y: 755, side: 'left' },
  'alpha-nasipit': { x: 380, y: 885, side: 'left' },
  'rho-kappa-bakilid': { x: 230, y: 1020, side: 'left' },
  mambaling: { x: 1205, y: 260, side: 'right' },
  'bato-carbon': { x: 1025, y: 390, side: 'right' },
  mirasol: { x: 1220, y: 520, side: 'right' },
  taboan: { x: 1025, y: 650, side: 'right' },
  'camp-bethel': { x: 1200, y: 780, side: 'right' },
  malitbog: { x: 1015, y: 910, side: 'right' },
  'tomas-opus': { x: 1195, y: 1040, side: 'right' },
  hinunangan: { x: 1000, y: 1170, side: 'right' },
};

const TREE_PARTICLES = [
  { left: '8%', top: '14%', delay: '-2s', duration: '13s', size: 3 },
  { left: '17%', top: '36%', delay: '-7s', duration: '16s', size: 2 },
  { left: '24%', top: '18%', delay: '-4s', duration: '14s', size: 2 },
  { left: '31%', top: '57%', delay: '-9s', duration: '17s', size: 3 },
  { left: '38%', top: '27%', delay: '-5s', duration: '15s', size: 2 },
  { left: '46%', top: '12%', delay: '-11s', duration: '18s', size: 2 },
  { left: '54%', top: '41%', delay: '-3s', duration: '14s', size: 3 },
  { left: '61%', top: '20%', delay: '-8s', duration: '17s', size: 2 },
  { left: '69%', top: '53%', delay: '-6s', duration: '16s', size: 2 },
  { left: '76%', top: '15%', delay: '-12s', duration: '19s', size: 3 },
  { left: '84%', top: '39%', delay: '-1s', duration: '15s', size: 2 },
  { left: '92%', top: '22%', delay: '-10s', duration: '18s', size: 2 },
  { left: '12%', top: '72%', delay: '-13s', duration: '20s', size: 2 },
  { left: '28%', top: '83%', delay: '-6s', duration: '17s', size: 2 },
  { left: '73%', top: '78%', delay: '-3s', duration: '16s', size: 3 },
  { left: '89%', top: '68%', delay: '-9s', duration: '19s', size: 2 },
];

const CANOPY_BACKFILL_CLUSTERS = [
  { x: 125, y: 330, rotation: -18, scale: 1.18 },
  { x: 110, y: 475, rotation: 14, scale: 1.22 },
  { x: 135, y: 620, rotation: -12, scale: 1.18 },
  { x: 175, y: 765, rotation: 18, scale: 1.18 },
  { x: 235, y: 900, rotation: -15, scale: 1.14 },
  { x: 315, y: 1025, rotation: 12, scale: 1.08 },
  { x: 315, y: 255, rotation: -24, scale: 1.05 },
  { x: 390, y: 390, rotation: 16, scale: 1.02 },
  { x: 420, y: 535, rotation: -16, scale: 1.05 },
  { x: 435, y: 690, rotation: 15, scale: 1.04 },
  { x: 450, y: 845, rotation: -14, scale: 1.00 },
  { x: 465, y: 975, rotation: 18, scale: 0.96 },
  { x: 1275, y: 330, rotation: 18, scale: 1.18 },
  { x: 1290, y: 475, rotation: -14, scale: 1.22 },
  { x: 1265, y: 620, rotation: 12, scale: 1.18 },
  { x: 1225, y: 765, rotation: -18, scale: 1.18 },
  { x: 1165, y: 900, rotation: 15, scale: 1.14 },
  { x: 1085, y: 1025, rotation: -12, scale: 1.08 },
  { x: 1085, y: 255, rotation: 24, scale: 1.05 },
  { x: 1010, y: 390, rotation: -16, scale: 1.02 },
  { x: 980, y: 535, rotation: 16, scale: 1.05 },
  { x: 965, y: 690, rotation: -15, scale: 1.04 },
  { x: 950, y: 845, rotation: 14, scale: 1.00 },
  { x: 935, y: 975, rotation: -18, scale: 0.96 },
  { x: 82, y: 260, rotation: -15, scale: 1.10 },
  { x: 112, y: 350, rotation: 18, scale: 1.12 },
  { x: 90, y: 445, rotation: -12, scale: 1.18 },
  { x: 118, y: 535, rotation: 15, scale: 1.12 },
  { x: 145, y: 630, rotation: -17, scale: 1.14 },
  { x: 165, y: 730, rotation: 16, scale: 1.12 },
  { x: 205, y: 830, rotation: -14, scale: 1.10 },
  { x: 255, y: 930, rotation: 16, scale: 1.05 },
  { x: 235, y: 225, rotation: 18, scale: 0.98 },
  { x: 285, y: 305, rotation: -20, scale: 1.08 },
  { x: 330, y: 400, rotation: 14, scale: 1.08 },
  { x: 355, y: 500, rotation: -16, scale: 1.12 },
  { x: 370, y: 610, rotation: 17, scale: 1.08 },
  { x: 390, y: 720, rotation: -13, scale: 1.08 },
  { x: 420, y: 820, rotation: 15, scale: 1.05 },
  { x: 455, y: 920, rotation: -17, scale: 1.00 },
  { x: 495, y: 240, rotation: -18, scale: 1.00 },
  { x: 520, y: 330, rotation: 15, scale: 1.04 },
  { x: 500, y: 450, rotation: -15, scale: 1.08 },
  { x: 525, y: 570, rotation: 18, scale: 1.08 },
  { x: 510, y: 690, rotation: -16, scale: 1.06 },
  { x: 535, y: 810, rotation: 16, scale: 1.04 },
  { x: 555, y: 910, rotation: -14, scale: 1.00 },
  { x: 580, y: 1010, rotation: 17, scale: 0.94 },

  { x: 1318, y: 260, rotation: 15, scale: 1.10 },
  { x: 1288, y: 350, rotation: -18, scale: 1.12 },
  { x: 1310, y: 445, rotation: 12, scale: 1.18 },
  { x: 1282, y: 535, rotation: -15, scale: 1.12 },
  { x: 1255, y: 630, rotation: 17, scale: 1.14 },
  { x: 1235, y: 730, rotation: -16, scale: 1.12 },
  { x: 1195, y: 830, rotation: 14, scale: 1.10 },
  { x: 1145, y: 930, rotation: -16, scale: 1.05 },
  { x: 1165, y: 225, rotation: -18, scale: 0.98 },
  { x: 1115, y: 305, rotation: 20, scale: 1.08 },
  { x: 1070, y: 400, rotation: -14, scale: 1.08 },
  { x: 1045, y: 500, rotation: 16, scale: 1.12 },
  { x: 1030, y: 610, rotation: -17, scale: 1.08 },
  { x: 1010, y: 720, rotation: 13, scale: 1.08 },
  { x: 980, y: 820, rotation: -15, scale: 1.05 },
  { x: 945, y: 920, rotation: 17, scale: 1.00 },
  { x: 905, y: 240, rotation: 18, scale: 1.00 },
  { x: 880, y: 330, rotation: -15, scale: 1.04 },
  { x: 900, y: 450, rotation: 15, scale: 1.08 },
  { x: 875, y: 570, rotation: -18, scale: 1.08 },
  { x: 890, y: 690, rotation: 16, scale: 1.06 },
  { x: 865, y: 810, rotation: -16, scale: 1.04 },
  { x: 845, y: 910, rotation: 14, scale: 1.00 },
  { x: 820, y: 1010, rotation: -17, scale: 0.94 },
  { x: 210, y: 185, rotation: -14, scale: 0.94 },
  { x: 295, y: 105, rotation: 18, scale: 1.02 },
  { x: 380, y: 175, rotation: -20, scale: 0.98 },
  { x: 470, y: 95, rotation: 14, scale: 1.02 },
  { x: 560, y: 160, rotation: -16, scale: 1.04 },
  { x: 650, y: 95, rotation: 18, scale: 1.06 },
  { x: 750, y: 160, rotation: -18, scale: 1.04 },
  { x: 840, y: 95, rotation: 16, scale: 1.02 },
  { x: 930, y: 175, rotation: -14, scale: 0.98 },
  { x: 1020, y: 105, rotation: 19, scale: 1.02 },
  { x: 1105, y: 185, rotation: -17, scale: 0.96 },
  { x: 1190, y: 150, rotation: 15, scale: 0.94 },

  { x: 70, y: 330, rotation: -20, scale: 1.08 },
  { x: 60, y: 470, rotation: 16, scale: 1.12 },
  { x: 75, y: 610, rotation: -16, scale: 1.10 },
  { x: 100, y: 750, rotation: 18, scale: 1.08 },
  { x: 150, y: 890, rotation: -15, scale: 1.04 },
  { x: 225, y: 1015, rotation: 16, scale: 0.98 },

  { x: 1330, y: 330, rotation: 20, scale: 1.08 },
  { x: 1340, y: 470, rotation: -16, scale: 1.12 },
  { x: 1325, y: 610, rotation: 16, scale: 1.10 },
  { x: 1300, y: 750, rotation: -18, scale: 1.08 },
  { x: 1250, y: 890, rotation: 15, scale: 1.04 },
  { x: 1175, y: 1015, rotation: -16, scale: 0.98 },

  { x: 270, y: 270, rotation: -18, scale: 0.96 },
  { x: 340, y: 345, rotation: 16, scale: 0.98 },
  { x: 300, y: 475, rotation: -14, scale: 1.02 },
  { x: 390, y: 585, rotation: 17, scale: 1.02 },
  { x: 330, y: 710, rotation: -16, scale: 0.98 },
  { x: 445, y: 835, rotation: 15, scale: 0.94 },

  { x: 1130, y: 270, rotation: 18, scale: 0.96 },
  { x: 1060, y: 345, rotation: -16, scale: 0.98 },
  { x: 1100, y: 475, rotation: 14, scale: 1.02 },
  { x: 1010, y: 585, rotation: -17, scale: 1.02 },
  { x: 1070, y: 710, rotation: 16, scale: 0.98 },
  { x: 955, y: 835, rotation: -15, scale: 0.94 },
  // USC ALPHA TOP CANOPY EXPANSION V1
  { x: 145, y: 185, rotation: -12, scale: 0.98 },
  { x: 230, y: 75, rotation: 16, scale: 1.02 },
  { x: 320, y: 135, rotation: -18, scale: 0.96 },
  { x: 405, y: 55, rotation: 14, scale: 1.02 },
  { x: 490, y: 125, rotation: -15, scale: 1.04 },
  { x: 575, y: 55, rotation: 18, scale: 1.02 },
  { x: 665, y: 125, rotation: -17, scale: 1.04 },
  { x: 745, y: 48, rotation: 15, scale: 1.06 },
  { x: 835, y: 125, rotation: -16, scale: 1.04 },
  { x: 920, y: 55, rotation: 17, scale: 1.02 },
  { x: 1005, y: 130, rotation: -14, scale: 1.04 },
  { x: 1090, y: 55, rotation: 16, scale: 1.02 },
  { x: 1175, y: 135, rotation: -18, scale: 0.98 },
  { x: 1260, y: 75, rotation: 14, scale: 1.00 },
  { x: 350, y: 205, rotation: 13, scale: 0.94 },
  { x: 560, y: 205, rotation: -16, scale: 0.96 },
  { x: 840, y: 205, rotation: 17, scale: 0.96 },
  { x: 1300, y: 185, rotation: -13, scale: 0.94 },
] as const;

const CANOPY_BACKFILL_LEAF_PATH =
  "M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z " +
  "M18 -15 C25 -28 39 -29 48 -19 C40 -9 27 -7 18 -15 Z " +
  "M32 3 C40 -8 54 -8 61 2 C51 10 39 11 32 3 Z " +
  "M-12 -17 C-6 -30 7 -32 16 -23 C8 -13 -3 -10 -12 -17 Z";

const CANOPY_BACKFILL_VEIN_PATH =
  "M1 0 Q16 -3 30 -4 " +
  "M19 -15 Q33 -20 47 -19 " +
  "M33 3 Q47 -2 60 2 " +
  "M-11 -17 Q2 -22 15 -23";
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

function getTreeNodePosition(
  chapter: LineageChapter,
  index: number,
): TreeNodePosition {
  const knownPosition = TREE_NODE_POSITIONS[chapter.id];
  if (knownPosition) return knownPosition;

  const row = Math.floor(index / 2);
  const side = index % 2 === 0 ? 'left' : 'right';
  const x = side === 'left'
    ? (row % 2 === 0 ? 190 : 370)
    : (row % 2 === 0 ? 1210 : 1030);

  return {
    x,
    y: Math.min(1240, 260 + row * 112),
    side,
  };
}

function getBranchPath(position: TreeNodePosition): string {
  const direction = position.side === 'left' ? -1 : 1;
  const anchorY = Math.min(1320, position.y + 145);
  const verticalSpan = anchorY - position.y;
  const reach = Math.abs(700 - position.x);
  const shoulderX = 700 + direction * Math.min(132, reach * 0.48);
  const middleY = anchorY - verticalSpan * 0.44;
  const outerControlX = position.x - direction * Math.min(72, reach * 0.26);

  return `M700 ${anchorY} C${700 + direction * 62} ${anchorY - 24} ${shoulderX} ${anchorY - 38} ${shoulderX} ${middleY} C${shoulderX + direction * 18} ${middleY - 34} ${outerControlX} ${position.y + 58} ${position.x} ${position.y}`;
}

function getDescendantPosition(
  parentPosition: TreeNodePosition,
  index: number,
): TreeNodePosition {
  const direction = parentPosition.side === 'left' ? -1 : 1;
  return {
    x: Math.max(95, Math.min(1305, parentPosition.x + direction * (105 + index * 34))),
    y: Math.min(1330, parentPosition.y + 145 + index * 62),
    side: parentPosition.side,
  };
}

function getDescendantPath(
  parentPosition: TreeNodePosition,
  childPosition: TreeNodePosition,
): string {
  const middleX = (parentPosition.x + childPosition.x) / 2;
  const middleY = (parentPosition.y + childPosition.y) / 2;
  return `M${parentPosition.x} ${parentPosition.y} C${middleX} ${middleY - 28} ${middleX} ${middleY + 20} ${childPosition.x} ${childPosition.y}`;
}

function LineageSection() {
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [expandedChapterIds, setExpandedChapterIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const selectedChapter = selectedChapterId
    ? getLineageChapterById(selectedChapterId) ?? null
    : null;

  const allExpandableBranchesOpen = branchesWithChildren.length > 0
    && branchesWithChildren.every((chapter) => expandedChapterIds.has(chapter.id));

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

  const expandedDescendants = directBranches.flatMap((parent, parentIndex) => {
    if (!expandedChapterIds.has(parent.id)) return [];

    const parentPosition = getTreeNodePosition(parent, parentIndex);
    return getLineageChildren(parent.id).map((child, childIndex) => ({
      child,
      parent,
      parentPosition,
      childPosition: getDescendantPosition(parentPosition, childIndex),
    }));
  });

  return (
    <section
      id="lineage"
      className="lineage-section"
      aria-labelledby="lineage-page-title"
    >
      <div className="lineage-container">
        <header className="lineage-hero">
          <p className="lineage-kicker">USC ALPHA HERITAGE TREE</p>
          <h2 id="lineage-page-title">THE LINEAGE</h2>
          <p className="lineage-hero-subtitle">
            One Root. Many Branches. One Enduring Legacy.
          </p>
          <span className="lineage-hero-rule" aria-hidden="true" />
          <p className="lineage-hero-description">
            Discover the chapters whose organizational heritage connects to the
            USC Alpha origin, and recognize the brothers whose efforts helped
            establish and grow them.
          </p>
        </header>


        <section
          className="lineage-tree-section"
          aria-labelledby="lineage-tree-heading"
        >
          <div className="lineage-tree-heading">
            <div>
              <p className="lineage-eyebrow">EXPLORE THE CHAPTER CONNECTIONS</p>
              <h3 id="lineage-tree-heading">The USC Alpha Heritage Tree</h3>
              <p>
                Select a glowing chapter light to explore its history. Expand a
                branch to reveal documented descendants.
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
              {allExpandableBranchesOpen ? 'Collapse branches' : 'Expand branches'}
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

          <p className="lineage-tree-scroll-hint">
            On a smaller screen, swipe sideways to explore the full tree.
          </p>

          <div className="lineage-tree-scroll" aria-label="Scrollable USC Alpha heritage tree">
            <div className="lineage-tree-canvas">
              <svg
                className="lineage-tree-art"
                viewBox={`0 0 ${TREE_VIEWBOX_WIDTH} ${TREE_VIEWBOX_HEIGHT}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <linearGradient id="heritage-bark" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#382416" />
                    <stop offset="0.22" stopColor="#80532b" />
                    <stop offset="0.46" stopColor="#d2a45a" />
                    <stop offset="0.62" stopColor="#95602f" />
                    <stop offset="0.82" stopColor="#56351e" />
                    <stop offset="1" stopColor="#281b13" />
                  </linearGradient>
                  <linearGradient id="heritage-branch-wood" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#2b1a12" />
                    <stop offset="0.22" stopColor="#4b2d1b" />
                    <stop offset="0.48" stopColor="#80502f" />
                    <stop offset="0.72" stopColor="#5b3822" />
                    <stop offset="1" stopColor="#2b1a12" />
                  </linearGradient>
                  <linearGradient id="heritage-gold-light" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fff1ae" />
                    <stop offset="0.48" stopColor="#ffd500" />
                    <stop offset="1" stopColor="#a56a22" />
                  </linearGradient>
                  <radialGradient id="heritage-leaf-gold">
                    <stop offset="0" stopColor="#f9e6a0" />
                    <stop offset="0.62" stopColor="#b88b3c" />
                    <stop offset="1" stopColor="#4d5630" />
                  </radialGradient>
                  <linearGradient id="heritage-leaf-green" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#d7c27a" />
                    <stop offset="0.38" stopColor="#819451" />
                    <stop offset="1" stopColor="#29432c" />
                  </linearGradient>
                  <filter id="heritage-soft-glow" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <filter id="heritage-bark-grain" x="-15%" y="-15%" width="130%" height="130%">
                    <feTurbulence
                      type="fractalNoise"
                      baseFrequency="0.035 0.16"
                      numOctaves="2"
                      seed="11"
                      result="grain"
                    />
                    <feColorMatrix in="grain" type="saturate" values="0" result="monoGrain" />
                    <feComposite in="monoGrain" in2="SourceAlpha" operator="in" result="clippedGrain" />
                    <feBlend in="SourceGraphic" in2="clippedGrain" mode="soft-light" />
                  </filter>
                </defs>

                <g className="heritage-roots">
                  <path className="heritage-root-outline" d="M700 1295 C665 1327 676 1355 648 1388 C619 1420 628 1447 586 1468" />
                  <path className="heritage-root-main" d="M700 1295 C665 1327 676 1355 648 1388 C619 1420 628 1447 586 1468" />
                  <path className="heritage-root-outline" d="M700 1308 C714 1342 691 1374 703 1408 C713 1434 704 1454 699 1472" />
                  <path className="heritage-root-main" d="M700 1308 C714 1342 691 1374 703 1408 C713 1434 704 1454 699 1472" />
                  <path className="heritage-root-outline" d="M710 1297 C746 1327 727 1360 760 1394 C791 1425 779 1452 822 1468" />
                  <path className="heritage-root-main" d="M710 1297 C746 1327 727 1360 760 1394 C791 1425 779 1452 822 1468" />
                  <path className="heritage-root-outline" d="M650 1385 C620 1384 597 1404 580 1435 C566 1457 548 1468 524 1477" />
                  <path className="heritage-root-main" d="M650 1385 C620 1384 597 1404 580 1435 C566 1457 548 1468 524 1477" />
                  <path className="heritage-root-outline" d="M758 1392 C787 1385 811 1405 830 1437 C845 1458 867 1470 891 1478" />
                  <path className="heritage-root-main" d="M758 1392 C787 1385 811 1405 830 1437 C845 1458 867 1470 891 1478" />
                  {/* USC ALPHA NATURAL ROOT EXPANSION PHASE 5 */}
                  <path className="heritage-root-outline" d="M670 1330 C625 1345 598 1378 548 1398 C500 1420 452 1408 410 1435 C370 1460 335 1473 290 1478" />
                  <path className="heritage-root-main" d="M670 1330 C625 1345 598 1378 548 1398 C500 1420 452 1408 410 1435 C370 1460 335 1473 290 1478" />

                  <path className="heritage-root-outline" d="M730 1330 C775 1345 802 1378 852 1398 C900 1420 948 1408 990 1435 C1030 1460 1065 1473 1110 1478" />
                  <path className="heritage-root-main" d="M730 1330 C775 1345 802 1378 852 1398 C900 1420 948 1408 990 1435 C1030 1460 1065 1473 1110 1478" />

                  <path className="heritage-root-outline" d="M650 1360 C620 1385 600 1415 575 1445 C552 1470 520 1483 480 1490" />
                  <path className="heritage-root-main" d="M650 1360 C620 1385 600 1415 575 1445 C552 1470 520 1483 480 1490" />

                  <path className="heritage-root-outline" d="M750 1360 C780 1385 800 1415 825 1445 C848 1470 880 1483 920 1490" />
                  <path className="heritage-root-main" d="M750 1360 C780 1385 800 1415 825 1445 C848 1470 880 1483 920 1490" />                  <path className="heritage-root-fine" d="M586 1468 C570 1480 553 1485 533 1488 M524 1477 C505 1465 489 1461 470 1458 M699 1472 C682 1482 666 1486 648 1488 M822 1468 C839 1480 856 1485 876 1488 M891 1478 C910 1466 927 1461 947 1458 M580 1435 C570 1444 563 1452 558 1463 M830 1437 C840 1447 847 1454 853 1465" />
                  <path className="heritage-root-fine" d="M290 1478 C267 1482 248 1488 225 1490 M290 1478 C270 1464 250 1457 226 1455 M410 1435 C388 1443 372 1455 354 1474 M480 1490 C460 1493 442 1494 422 1493 M1110 1478 C1133 1482 1152 1488 1175 1490 M1110 1478 C1130 1464 1150 1457 1174 1455 M990 1435 C1012 1443 1028 1455 1046 1474 M920 1490 C940 1493 958 1494 978 1493 M395 1417 C378 1411 363 1405 348 1393 M1005 1417 C1022 1411 1037 1405 1052 1393" />
                </g>

                <g className="heritage-canopy-backfill" aria-hidden="true" opacity="0.9">
                  {CANOPY_BACKFILL_CLUSTERS.map((cluster, index) => (
                    <g
                      className="heritage-leaf-cluster"
                      key={`canopy-backfill-${index}`}
                      transform={`translate(${cluster.x} ${cluster.y}) rotate(${cluster.rotation}) scale(${cluster.scale})`}
                    >
                      <path
                        className="heritage-leaf-blade"
                        d={CANOPY_BACKFILL_LEAF_PATH}
                      />
                      <path
                        className="heritage-leaf-vein"
                        d={CANOPY_BACKFILL_VEIN_PATH}
                      />
                    </g>
                  ))}
                </g>
                <g className="heritage-branch-system">
                  {directBranches.map((chapter, index) => {
                    const position = getTreeNodePosition(chapter, index);
                    const path = getBranchPath(position);
                    const limbWidth = 18 + (position.y / TREE_VIEWBOX_HEIGHT) * 11;
                    return (
                      <g key={`branch-${chapter.id}`}>
                        <path className="heritage-branch-outline" d={path} style={{ strokeWidth: limbWidth + 10 }} />
                        <path className="heritage-branch-main" d={path} style={{ strokeWidth: limbWidth }} />
                        <path className="heritage-branch-light" d={path} />
                      </g>
                    );
                  })}
                  {expandedDescendants.map(({ child, parentPosition, childPosition }) => {
                    const path = getDescendantPath(parentPosition, childPosition);
                    return (
                      <g key={`descendant-branch-${child.id}`}>
                        <path className="heritage-branch-outline heritage-descendant-limb" d={path} />
                        <path className="heritage-branch-main heritage-descendant-limb" d={path} />
                        <path className="heritage-branch-light" d={path} />
                      </g>
                    );
                  })}
                  <g className="heritage-secondary-branches">
                    <path className="heritage-secondary-outline" d="M686 455 C650 438 625 405 600 375 C577 348 555 344 535 350 M714 470 C750 448 775 416 800 385 C823 355 845 350 865 360 M682 635 C638 618 608 588 580 558 C555 533 535 530 515 541 M718 655 C760 632 790 603 818 573 C843 547 865 545 885 557 M682 825 C640 808 610 780 585 752 C560 726 540 726 520 739 M718 845 C760 825 790 795 818 765 C840 740 860 738 880 750 M685 1045 C645 1028 615 1000 588 972 C564 948 545 945 525 958 M715 1065 C755 1047 785 1018 812 990 C837 965 855 962 875 974" />
                    <path className="heritage-secondary-main" d="M686 455 C650 438 625 405 600 375 C577 348 555 344 535 350 M714 470 C750 448 775 416 800 385 C823 355 845 350 865 360 M682 635 C638 618 608 588 580 558 C555 533 535 530 515 541 M718 655 C760 632 790 603 818 573 C843 547 865 545 885 557 M682 825 C640 808 610 780 585 752 C560 726 540 726 520 739 M718 845 C760 825 790 795 818 765 C840 740 860 738 880 750 M685 1045 C645 1028 615 1000 588 972 C564 948 545 945 525 958 M715 1065 C755 1047 785 1018 812 990 C837 965 855 962 875 974" />
                    <path className="heritage-secondary-highlight" d="M600 375 C577 348 555 344 535 350 M800 385 C823 355 845 350 865 360 M580 558 C555 533 535 530 515 541 M818 573 C843 547 865 545 885 557 M585 752 C560 726 540 726 520 739 M818 765 C840 740 860 738 880 750 M588 972 C564 948 545 945 525 958 M812 990 C837 965 855 962 875 974" />
                    <path className="heritage-twig" d="M600 375 C585 348 590 330 610 310 M580 558 C560 532 566 510 585 490 M585 752 C560 724 570 700 592 682 M588 972 C565 946 570 925 590 907 M800 385 C815 355 810 334 790 315 M818 573 C840 548 835 525 815 506 M818 765 C840 738 830 716 810 696 M812 990 C835 965 830 943 808 923 M535 350 C510 330 490 327 470 336 M865 360 C890 338 910 337 930 347 M515 541 C490 520 470 520 452 532 M885 557 C910 535 930 535 948 547" />
                  </g>
                  <path className="heritage-upper-limb" d="M700 330 C620 290 560 230 485 180 C420 138 335 150 300 220" />
                  <path className="heritage-upper-limb" d="M700 330 C780 285 850 220 925 178 C1000 138 1070 158 1100 230" />
                  <path className="heritage-fine-branch" d="M485 180 C452 130 430 112 392 98 M430 155 C398 170 382 192 370 220 M925 178 C955 128 985 108 1025 100 M995 160 C1035 175 1050 198 1060 225 M560 245 C520 205 500 185 480 145 M840 240 C875 205 895 185 910 145" />
                </g>

                <g className="heritage-trunk">
                  <path className="heritage-trunk-outline" d="M700 1360 C700 1320 700 1280 700 1240 C735 1200 730 1150 682 1115 C615 1035 765 950 690 865 C620 785 760 690 690 605 C620 520 760 425 700 335 C675 290 670 252 700 205" />
                  <path className="heritage-trunk-main" d="M700 1360 C700 1320 700 1280 700 1240 C735 1200 730 1150 682 1115 C615 1035 765 950 690 865 C620 785 760 690 690 605 C620 520 760 425 700 335 C675 290 670 252 700 205" />
                  <path className="heritage-trunk-inner" d="M700 1340 C700 1305 700 1262 700 1220 C725 1180 715 1140 670 1120 C630 1040 735 965 675 865 C630 785 725 700 675 610 C635 530 725 430 685 340 C670 292 685 250 700 218" />
                  <path className="heritage-trunk-highlight" d="M700 1305 C700 1260 710 1195 670 1110 C620 1040 700 980 650 880 C615 800 700 705 655 615 C620 530 700 440 665 350" />
                  <path className="heritage-bark-groove" d="M725 1300 C690 1240 750 1190 712 1130 C685 1080 742 1010 715 955 M720 895 C680 835 735 770 712 720 M715 650 C680 590 735 520 710 470 M705 405 C680 350 715 300 710 265" />
                  <path className="heritage-bark-groove" d="M640 1190 C665 1150 650 1105 635 1080 M650 960 C680 920 650 890 640 860 M650 740 C680 700 650 670 640 640 M670 510 C690 485 670 455 660 435" />
                  {/* USC ALPHA BARK FIBER REFINEMENT V1 */}
                  <g className="heritage-bark-fibers">
                    <path className="heritage-bark-fiber" d="M674 1338 C670 1318 675 1298 671 1278 C668 1262 673 1245 669 1228 M714 1330 C710 1310 716 1290 711 1270 M652 1160 C640 1142 646 1125 650 1108 M690 1085 C684 1068 691 1051 698 1034 M738 978 C730 959 737 940 730 922 M680 890 C673 873 679 856 675 840 M650 795 C644 779 650 762 647 745 M725 706 C718 688 725 670 719 652 M650 588 C644 570 651 552 647 534 M716 474 C710 456 717 438 710 420 M680 320 C674 302 680 282 678 263" />
                    <path className="heritage-bark-ridge" d="M690 1345 C687 1322 691 1304 688 1287 M726 1315 C722 1295 727 1278 723 1260 M665 1153 C659 1137 664 1122 668 1108 M724 1070 C718 1054 726 1038 730 1020 M755 957 C748 940 754 923 748 907 M700 878 C695 861 700 844 696 827 M665 790 C660 773 666 756 662 739 M752 690 C746 674 752 656 746 640 M670 570 C665 554 671 537 668 520 M736 453 C730 436 736 420 732 403 M702 300 C697 282 703 266 700 248" />
                  </g>
                </g>

                <g className="heritage-canopy">
                  <path className="heritage-canopy-leaf" d="M288 220 C310 145 384 112 450 153 C492 91 575 113 590 190 C650 143 705 150 726 210 C790 135 885 133 934 190 C1000 140 1084 170 1104 245 C1160 270 1145 330 1090 350 C1030 390 962 365 920 340 C860 395 790 370 755 330 C700 382 630 360 600 325 C540 370 470 340 445 300 C385 342 320 305 288 220 Z" />
                  <g className="heritage-leaf-sprays">
                    <ellipse cx="345" cy="198" rx="38" ry="15" transform="rotate(-28 345 198)" />
                    <ellipse cx="390" cy="158" rx="34" ry="13" transform="rotate(18 390 158)" />
                    <ellipse cx="450" cy="190" rx="42" ry="15" transform="rotate(-12 450 190)" />
                    <ellipse cx="515" cy="153" rx="35" ry="13" transform="rotate(26 515 153)" />
                    <ellipse cx="570" cy="208" rx="39" ry="14" transform="rotate(-22 570 208)" />
                    <ellipse cx="635" cy="174" rx="36" ry="13" transform="rotate(14 635 174)" />
                    <ellipse cx="700" cy="205" rx="43" ry="16" transform="rotate(-8 700 205)" />
                    <ellipse cx="770" cy="169" rx="36" ry="13" transform="rotate(23 770 169)" />
                    <ellipse cx="835" cy="204" rx="42" ry="15" transform="rotate(-20 835 204)" />
                    <ellipse cx="900" cy="162" rx="36" ry="13" transform="rotate(18 900 162)" />
                    <ellipse cx="965" cy="205" rx="42" ry="15" transform="rotate(-12 965 205)" />
                    <ellipse cx="1035" cy="190" rx="36" ry="13" transform="rotate(24 1035 190)" />
                    <ellipse cx="1080" cy="250" rx="36" ry="13" transform="rotate(-18 1080 250)" />
                    <ellipse cx="305" cy="270" rx="30" ry="12" transform="rotate(22 305 270)" />
                    <ellipse cx="415" cy="270" rx="38" ry="14" transform="rotate(-18 415 270)" />
                    <ellipse cx="535" cy="270" rx="34" ry="13" transform="rotate(16 535 270)" />
                    <ellipse cx="865" cy="275" rx="35" ry="13" transform="rotate(-16 865 275)" />
                    <ellipse cx="990" cy="285" rx="39" ry="14" transform="rotate(18 990 285)" />
                  </g>
                  <g className="heritage-scattered-leaves">
                    <g className="heritage-leaf-cluster" transform="translate(545 345) rotate(-18)">
                      <g transform="rotate(-24)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(13 -12) rotate(30) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(24 5) rotate(-42) scale(.88)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-10 -14) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(850 350) rotate(22)">
                      <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-14 -12) rotate(-34) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-28 7) rotate(42) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(12 -17) rotate(70) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(565 465) rotate(-12)">
                      <g transform="rotate(-12) scale(1.05)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(18 -13) rotate(34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(31 7) rotate(-38) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-13 -16) rotate(-70) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(830 475) rotate(18)">
                      <g transform="rotate(12)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-18 -13) rotate(-36) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-32 7) rotate(38) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(12 -18) rotate(68) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(540 585) rotate(-24)">
                      <g transform="rotate(-18)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(16 -12) rotate(32) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(31 8) rotate(-40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-12 -17) rotate(-72) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(855 600) rotate(25)">
                      <g transform="rotate(20)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-17 -12) rotate(-32) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-31 8) rotate(42) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(13 -18) rotate(70) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(555 700) rotate(-16)">
                      <g transform="rotate(-20)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(17 -13) rotate(34) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(32 7) rotate(-38) scale(.88)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-12 -16) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(840 715) rotate(20)">
                      <g transform="rotate(16)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-17 -13) rotate(-34) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-32 7) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(12 -17) rotate(68) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(540 825) rotate(-20)">
                      <g transform="rotate(-16)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(16 -12) rotate(32) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(31 8) rotate(-38) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-12 -16) rotate(-70) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(855 840) rotate(24)">
                      <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-17 -12) rotate(-34) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-31 8) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(13 -17) rotate(70) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(560 940) rotate(-14)">
                      <g transform="rotate(-20)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(17 -12) rotate(33) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(32 8) rotate(-40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-12 -16) rotate(-70) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(835 955) rotate(17)">
                      <g transform="rotate(16)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-18 -13) rotate(-34) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-32 7) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(12 -17) rotate(68) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(545 1060) rotate(-22)">
                      <g transform="rotate(-18)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(16 -12) rotate(32) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(31 8) rotate(-40) scale(.88)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-12 -16) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(850 1075) rotate(22)">
                      <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-17 -12) rotate(-34) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-31 8) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(13 -17) rotate(70) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(600 1170) rotate(-12)">
                      <g transform="rotate(-20) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(16 -10) rotate(34) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(27 6) rotate(-38) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(800 1180) rotate(14)">
                      <g transform="rotate(20) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-16 -10) rotate(-34) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                      <g transform="translate(-27 6) rotate(38) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -11 20 -13 30 -4 C22 5 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q15 -3 29 -4" /></g>
                    </g>

                    <g className="heritage-leaf-cluster" transform="translate(475 390) rotate(-27)">
                      <g transform="rotate(-18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(15 -13) rotate(34) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(29 7) rotate(-42) scale(.88)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-11 -17) rotate(-66) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(925 410) rotate(23)">
                      <g transform="rotate(16)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-16 -13) rotate(-35) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-30 7) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(12 -17) rotate(68) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(470 545) rotate(-19)">
                      <g transform="rotate(-21)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(16 -13) rotate(33) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(30 8) rotate(-39) scale(.88)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-12 -16) rotate(-70) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(940 570) rotate(25)">
                      <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-17 -13) rotate(-33) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-31 8) rotate(42) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(13 -18) rotate(70) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(475 690) rotate(-23)">
                      <g transform="rotate(-17)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(16 -12) rotate(36) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(31 8) rotate(-42) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-12 -16) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(930 725) rotate(20)">
                      <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-16 -13) rotate(-35) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-30 7) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(12 -17) rotate(68) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(470 845) rotate(-18)">
                      <g transform="rotate(-20)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(15 -13) rotate(34) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(29 7) rotate(-40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-11 -16) rotate(-69) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(930 885) rotate(22)">
                      <g transform="rotate(17)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-16 -12) rotate(-34) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-30 8) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(13 -17) rotate(69) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(490 1010) rotate(-21)">
                      <g transform="rotate(-19)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(16 -12) rotate(34) scale(.8)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(30 7) rotate(-41) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-12 -16) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(915 1045) rotate(19)">
                      <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-17 -13) rotate(-34) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-30 7) rotate(40) scale(.9)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(12 -17) rotate(70) scale(.72)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(540 1150) rotate(-14)">
                      <g transform="rotate(-18) scale(.92)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(15 -11) rotate(35) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(28 6) rotate(-40) scale(.84)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-10 -15) rotate(-68) scale(.68)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                    <g className="heritage-leaf-cluster" transform="translate(860 1160) rotate(15)">
                      <g transform="rotate(19) scale(.92)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-15 -11) rotate(-35) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(-28 6) rotate(40) scale(.84)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                      <g transform="translate(10 -15) rotate(68) scale(.68)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    </g>
                  {/* USC ALPHA UPPER CANOPY EXPANSION V1 */}
                  <g className="heritage-leaf-cluster" transform="translate(390 176) rotate(-24) scale(.82)">
                    <g transform="rotate(-22)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(14 -12) rotate(34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(27 5) rotate(-40) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.68)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(435 128) rotate(22) scale(.75)">
                    <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(-34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(42) scale(.88)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-11 -15) rotate(-65) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(480 165) rotate(-14) scale(.92)">
                    <g transform="rotate(-18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(35) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(29 6) rotate(-40) scale(.84)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-11 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(525 118) rotate(28) scale(.8)">
                    <g transform="rotate(20)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(-36) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(40) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(570 160) rotate(-20) scale(.86)">
                    <g transform="rotate(-20)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(14 -12) rotate(34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(27 6) rotate(-42) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -14) rotate(-66) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(615 115) rotate(14) scale(.9)">
                    <g transform="rotate(16)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(-34) scale(.78)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(42) scale(.88)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(660 155) rotate(-8) scale(1)">
                    <g transform="rotate(-18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(29 6) rotate(-40) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(710 116) rotate(24) scale(.82)">
                    <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(-35) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(42) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-11 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(760 157) rotate(-17) scale(.9)">
                    <g transform="rotate(-20)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(35) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(-40) scale(.84)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(810 120) rotate(19) scale(.78)">
                    <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(-34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(40) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(855 160) rotate(-24) scale(.9)">
                    <g transform="rotate(-20)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(-42) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(900 125) rotate(18) scale(.85)">
                    <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(-35) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(42) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(950 165) rotate(-12) scale(.88)">
                    <g transform="rotate(-18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(-40) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>
                  <g className="heritage-leaf-cluster" transform="translate(1000 193) rotate(21) scale(.75)">
                    <g transform="rotate(18)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(15 -12) rotate(-34) scale(.76)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(28 6) rotate(40) scale(.86)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                    <g transform="translate(-10 -15) rotate(-68) scale(.7)"><path className="heritage-leaf-blade" d="M0 0 C7 -12 21 -14 31 -4 C23 6 9 7 0 0 Z" /><path className="heritage-leaf-vein" d="M1 0 Q16 -3 30 -4" /></g>
                  </g>

                </g>
                              </g>
</svg>

              <div className="heritage-particles" aria-hidden="true">
                {TREE_PARTICLES.map((particle, index) => (
                  <span
                    className="heritage-particle"
                    key={`particle-${index}`}
                    style={{
                      left: particle.left,
                      top: particle.top,
                      animationDelay: particle.delay,
                      animationDuration: particle.duration,
                      width: `${particle.size}px`,
                      height: `${particle.size}px`,
                    }}
                  />
                ))}
              </div>

              <div className="heritage-node-layer">
                {directBranches.map((chapter, index) => {
                  const position = getTreeNodePosition(chapter, index);
                  const children = getLineageChildren(chapter.id);
                  const isSelected = selectedChapterId === chapter.id;
                  const isExpanded = expandedChapterIds.has(chapter.id);
                  const organizerNames = chapter.organizerCredits
                    .map((credit) => credit.name)
                    .join('  /  ');
                  const secondaryLabel = organizerNames
                    || getRegionLabel(chapter.region)
                    || 'Chapter heritage';

                  return (
                    <div
                      className={`heritage-node-position heritage-node-${position.side}`}
                      key={chapter.id}
                      style={{
                        left: `${(position.x / TREE_VIEWBOX_WIDTH) * 100}%`,
                        top: `${(position.y / TREE_VIEWBOX_HEIGHT) * 100}%`,
                      }}
                    >
                      <div className="heritage-node-entry">
                        <button
                          type="button"
                          className={`heritage-node-trigger${isSelected ? ' heritage-node-selected' : ''}`}
                          aria-pressed={isSelected}
                          aria-label={`Open historical profile for ${chapter.name}`}
                          onClick={() => setSelectedChapterId(chapter.id)}
                        >
                          <span className="heritage-node-orb" aria-hidden="true">
                            <span />
                          </span>
                          <span className="heritage-node-copy">
                            <strong>{chapter.name}</strong>
                            <small>{secondaryLabel}</small>
                          </span>
                        </button>
                        {children.length > 0 ? (
                          <button
                            type="button"
                            className="heritage-node-expand"
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Hide' : 'Show'} descendants of ${chapter.name}`}
                            onClick={() => toggleChapterExpansion(chapter.id)}
                          >
                            {isExpanded ? (
                              <ChevronDown size={13} aria-hidden="true" />
                            ) : (
                              <ChevronRight size={13} aria-hidden="true" />
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}

                {expandedDescendants.map(({ child, childPosition }) => (
                  <div
                    className={`heritage-descendant-position heritage-node-${childPosition.side}`}
                    key={`descendant-${child.id}`}
                    style={{
                      left: `${(childPosition.x / TREE_VIEWBOX_WIDTH) * 100}%`,
                      top: `${(childPosition.y / TREE_VIEWBOX_HEIGHT) * 100}%`,
                    }}
                  >
                    <button
                      type="button"
                      className={`heritage-descendant-trigger${selectedChapterId === child.id ? ' heritage-node-selected' : ''}`}
                      aria-pressed={selectedChapterId === child.id}
                      onClick={() => setSelectedChapterId(child.id)}
                    >
                      <span className="heritage-descendant-orb" aria-hidden="true">
                        <GitBranch size={13} />
                      </span>
                      <span>{child.name}</span>
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                className={`heritage-origin-node${selectedChapterId === LINEAGE_ORIGIN_ID ? ' heritage-origin-selected' : ''}`}
                aria-pressed={selectedChapterId === LINEAGE_ORIGIN_ID}
                aria-label="Open USC Alpha origin chapter historical profile"
                onClick={() => setSelectedChapterId(LINEAGE_ORIGIN_ID)}
              >
                <span className="heritage-origin-ring" aria-hidden="true" />
                <span className="heritage-origin-kicker">ORIGIN CHAPTER</span>
                <strong>USC ALPHA</strong>
                <span className="heritage-origin-date">SEPTEMBER 12, 1990</span>
                <span className="heritage-origin-location">TALAMBAN  /  CEBU</span>
              </button>
            </div>
          </div>
        </section>

        {selectedChapter ? (
          <LineageChapterModal
            chapter={selectedChapter}
            onClose={closeChapterModal}
          />
        ) : null}

        <footer className="lineage-page-footer">
          <p className="lineage-eyebrow">PRESERVING OUR ORGANIZATIONAL HERITAGE</p>
          <p>
            This initial presentation is a foundation for preserving and
            understanding the USC Alpha lineage. As additional historical
            records become available, the tree may be expanded, refined, and
            further documented.
          </p>
          <p className="lineage-history-note">
            Chapter connections represent organizational lineage. Organizer
            credits recognize individual contributions and do not imply
            parent-chapter relationships.
          </p>
        </footer>
      </div>
    </section>
  );
}

export default LineageSection;
