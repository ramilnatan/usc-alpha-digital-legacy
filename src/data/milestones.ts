export const MILESTONE_STATUSES = [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
] as const;

export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

// Keep administrator fields explicit and separate from public fields.
export const PRIVATE_MILESTONE_SELECT = [
  'id',
  'title',
  'year',
  'description',
  'photo_path',
  'publication_status',
  'created_at',
  'updated_at',
].join(',');

// Public visibility is enforced by the database RLS policy.
// Do not include internal publication or timestamp fields here.
export const PUBLIC_MILESTONE_SELECT = [
  'id',
  'title',
  'year',
  'description',
  'photo_path',
].join(',');

export interface MilestoneRecord {
  id: string;
  title: string;
  year: number;
  description: string;
  photo_path: string | null;
}

export interface PrivateMilestone extends MilestoneRecord {
  publication_status: MilestoneStatus;
  created_at: string;
  updated_at: string;
}

export type PublicMilestone = MilestoneRecord;