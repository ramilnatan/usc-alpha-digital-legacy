/**
 * USC Alpha Historical Chapter Lineage
 *
 * Parent relationships represent organizational lineage.
 * Organizer credits separately recognize the brothers who
 * organized or helped establish each chapter.
 *
 * Initial implementation: hardcoded historical records.
 * Future implementations may provide the same records
 * through an administrator-managed data source.
 *
 * This file does not modify the existing leadership records.
 */

export type LineageRegion =
  | 'CEBU'
  | 'SOUTHERN_LEYTE'
  | 'UNSPECIFIED';

export type LineageNodeKind = 'ORIGIN' | 'CHAPTER';

export interface LineageOrganizerCredit {
  readonly name: string;
  readonly role: 'ORGANIZER';
}

export interface LineageChapter {
  readonly id: string;
  readonly name: string;
  readonly kind: LineageNodeKind;
  readonly parentChapterId: string | null;
  readonly region: LineageRegion;
  readonly organizerCredits: readonly LineageOrganizerCredit[];
  readonly foundedOn?: string;
}

export const LINEAGE_ORIGIN_ID = 'usc-alpha';

export const lineageChapters: readonly LineageChapter[] = [
  // USC Alpha — single origin chapter.
  {
    id: LINEAGE_ORIGIN_ID,
    name: 'USC Alpha',
    kind: 'ORIGIN',
    parentChapterId: null,
    region: 'CEBU',
    organizerCredits: [],
    foundedOn: '1990-09-12',
  },

  // Seven direct branches personally organized with
  // the participation of the USC Alpha founder.
  {
    id: 'alpha-minglanilla',
    name: 'Alpha Minglanilla Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'UNSPECIFIED',
    organizerCredits: [
      { name: 'Brod Dominic', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'alpha-compre',
    name: 'Alpha Compre Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'UNSPECIFIED',
    organizerCredits: [
      { name: 'Brod Raffy', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'alpha-kamagong',
    name: 'Alpha Kamagong Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'UNSPECIFIED',
    // Organizer recognition will be added after further research.
    organizerCredits: [],
  },
  {
    id: 'alpha-jakosalem',
    name: 'Alpha Jakosalem Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'UNSPECIFIED',
    organizerCredits: [
      { name: 'Brod Justice', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'alpha-consolacion',
    name: 'Alpha Consolacion Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'UNSPECIFIED',
    organizerCredits: [
      { name: 'Brod Marssus', role: 'ORGANIZER' },
      { name: 'Brod Lex', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'alpha-nasipit',
    name: 'Alpha Nasipit Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'UNSPECIFIED',
    organizerCredits: [
      { name: 'Brod Manoy', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'rho-kappa-bakilid',
    name: 'Rho Kappa - Bakilid Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'UNSPECIFIED',
    organizerCredits: [
      { name: 'Brod Ray', role: 'ORGANIZER' },
      { name: 'Brod Jurry', role: 'ORGANIZER' },
    ],
  },

  // Direct Cebu branches organized by Brod EWA.
  {
    id: 'mambaling',
    name: 'Mambaling Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'CEBU',
    organizerCredits: [
      { name: 'Brod EWA', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'bato-carbon',
    name: 'Bato Carbon Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'CEBU',
    organizerCredits: [
      { name: 'Brod EWA', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'mirasol',
    name: 'Mirasol Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'CEBU',
    organizerCredits: [
      { name: 'Brod EWA', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'taboan',
    name: 'Taboan Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'CEBU',
    organizerCredits: [
      { name: 'Brod EWA', role: 'ORGANIZER' },
    ],
  },

  // Direct Southern Leyte branches organized by Brod EWA.
  {
    id: 'camp-bethel',
    name: 'Camp Bethel Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'SOUTHERN_LEYTE',
    organizerCredits: [
      { name: 'Brod EWA', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'malitbog',
    name: 'Malitbog Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'SOUTHERN_LEYTE',
    organizerCredits: [
      { name: 'Brod EWA', role: 'ORGANIZER' },
    ],
  },
  {
    id: 'tomas-opus',
    name: 'Tomas Opus Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'SOUTHERN_LEYTE',
    organizerCredits: [
      { name: 'Brod EWA', role: 'ORGANIZER' },
    ],
  },

  // Direct Southern Leyte branch organized by Brod Johndie Pelin.
  {
    id: 'hinunangan',
    name: 'Hinunangan Chapter',
    kind: 'CHAPTER',
    parentChapterId: LINEAGE_ORIGIN_ID,
    region: 'SOUTHERN_LEYTE',
    organizerCredits: [
      { name: 'Brod Johndie Pelin', role: 'ORGANIZER' },
    ],
  },

  // Second-generation branch.
  // Rho Kappa - Gizzo descends from Rho Kappa - Bakilid.
  {
    id: 'rho-kappa-gizzo',
    name: 'Rho Kappa - Gizzo Chapter',
    kind: 'CHAPTER',
    parentChapterId: 'rho-kappa-bakilid',
    region: 'UNSPECIFIED',
    organizerCredits: [],
  },
];

/**
 * Retrieve a chapter using its stable identifier.
 */
export function getLineageChapterById(
  chapterId: string,
): LineageChapter | undefined {
  return lineageChapters.find(
    (chapter) => chapter.id === chapterId,
  );
}

/**
 * Retrieve the direct descendants of a chapter.
 */
export function getLineageChildren(
  parentChapterId: string,
): readonly LineageChapter[] {
  return lineageChapters.filter(
    (chapter) => chapter.parentChapterId === parentChapterId,
  );
}

/**
 * Retrieve the direct branches of the USC Alpha origin.
 */
export function getLineageDirectBranches(): readonly LineageChapter[] {
  return getLineageChildren(LINEAGE_ORIGIN_ID);
}
