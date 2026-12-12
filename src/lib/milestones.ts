import {
  MILESTONE_STATUSES,
  type MilestoneRecord,
  type MilestoneStatus,
  type PrivateMilestone,
  type PublicMilestone,
} from '@/data/milestones';

interface MilestoneRow {
  id: unknown;
  title: unknown;
  year: unknown;
  description: unknown;
  photo_path: unknown;
}

interface PrivateMilestoneRow extends MilestoneRow {
  publication_status: unknown;
  created_at: unknown;
  updated_at: unknown;
}

type PublicMilestoneRow = MilestoneRow;

export function isMilestoneStatus(value: unknown): value is MilestoneStatus {
  return typeof value === 'string'
    && MILESTONE_STATUSES.some((status) => status === value);
}

function validateMilestoneIdentity(id: unknown, title: unknown): void {
  if (
    typeof id !== 'string'
    || !id.trim()
    || typeof title !== 'string'
    || !title.trim()
  ) {
    throw new Error('A Milestone record is missing its ID or title.');
  }
}

function validateMilestoneYear(value: unknown, id: string): number {
  if (
    typeof value !== 'number'
    || !Number.isInteger(value)
    || value < 1
    || value > 32767
  ) {
    throw new Error(`Milestone ${id} contains an invalid year.`);
  }

  return value;
}

function validateMilestoneDescription(value: unknown, id: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Milestone ${id} is missing its description.`);
  }

  return value;
}

function readMilestonePhotoPath(value: unknown, id: string): string | null {
  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new Error(`Milestone ${id} contains an invalid photo path.`);
  }

  const normalizedPath = value.trim();
  return normalizedPath || null;
}

function validateMilestoneTimestamp(value: unknown, field: string, id: string): string {
  if (
    typeof value !== 'string'
    || !value.trim()
    || !Number.isFinite(Date.parse(value))
  ) {
    throw new Error(`Milestone ${id} contains an invalid ${field} timestamp.`);
  }

  return value;
}

function toMilestoneRecord(row: MilestoneRow): MilestoneRecord {
  validateMilestoneIdentity(row.id, row.title);

  const id = row.id as string;

  return {
    id,
    title: (row.title as string).trim(),
    year: validateMilestoneYear(row.year, id),
    description: validateMilestoneDescription(row.description, id),
    photo_path: readMilestonePhotoPath(row.photo_path, id),
  };
}

export function toPrivateMilestone(row: PrivateMilestoneRow): PrivateMilestone {
  const record = toMilestoneRecord(row);

  if (!isMilestoneStatus(row.publication_status)) {
    throw new Error(`Milestone ${record.id} has an unrecognized publication status.`);
  }

  return {
    ...record,
    publication_status: row.publication_status,
    created_at: validateMilestoneTimestamp(row.created_at, 'creation', record.id),
    updated_at: validateMilestoneTimestamp(row.updated_at, 'update', record.id),
  };
}

export function toPublicMilestone(row: PublicMilestoneRow): PublicMilestone {
  return toMilestoneRecord(row);
}

export function getMilestonesErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred while loading Milestones. Please try again.';
}