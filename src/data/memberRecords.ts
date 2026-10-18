import type { MemberDirectoryProfile } from '@/components/MemberDetailModal';

export type MemberActiveStatus = 'ACTIVE' | 'INACTIVE';

export type MemberRecord = MemberDirectoryProfile & {
  activeStatus: MemberActiveStatus;
  encodedAt: string;
};

function formatMembershipDate(month: number | null, year: number | null): string {
  if (year === null) return '—';
  const monthLabel = month !== null && month >= 1 && month <= 12
    ? MONTH_LABELS[month - 1]
    : null;
  return monthLabel ? `${monthLabel} ${year}` : String(year);
}

export const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export function memberSortKey(record: MemberRecord): string {
  return `${record.lastName} ${record.firstName}`.toLowerCase();
}

export function formatMembershipLabel(record: MemberRecord): string {
  return formatMembershipDate(record.membershipMonth, record.membershipYear);
}

export function originalChapterLabel(record: MemberRecord): string {
  if (record.membershipType === 'SURVIVE') return 'Not applicable';
  const chapter = record.originalChapter?.trim();
  return chapter && chapter.length > 0 ? chapter : 'Pending verification';
}

/**
 * Mock directory for the UI-only phase. Renders the real encoding and
 * permission flows end to end; it is replaced by the approved database
 * integration when that lands. No fabricated profile is shown to ordinary
 * members — the member-facing directory keeps its honest empty state.
 */
const MOCK_ADMIN_TABLE: MemberRecord[] = [
  {
    memberId: 'USC-ALPHA-0001',
    photoUrl: null,
    firstName: 'Maria Isabel',
    middleName: null,
    lastName: 'Santos',
    suffix: null,
    dateOfBirth: '1995-03-14',
    membershipType: 'SURVIVE',
    membershipMonth: 8,
    membershipYear: 2015,
    originalChapter: null,
    mobileNumber: '+63 917 123 4567',
    contactEmail: 'maria.santos@example.com',
    primaryCommunicationChannel: 'MOBILE',
    currentAddress: { street: '12 Salinas Dr', city: 'Cebu City', province: 'Cebu', postalCode: '6000' },
    permanentAddress: { street: '22 Rizal St', city: 'Tagbilaran', province: 'Bohol', postalCode: '6300' },
    isOwnProfile: false,
    activeStatus: 'ACTIVE',
    encodedAt: '2015-08-20',
  },
  {
    memberId: 'USC-ALPHA-0002',
    photoUrl: null,
    firstName: 'Juan Miguel',
    middleName: 'Reyes',
    lastName: 'Dela Cruz',
    suffix: 'Jr.',
    dateOfBirth: '1994-11-02',
    membershipType: 'WELCOME',
    membershipMonth: 2,
    membershipYear: 2021,
    originalChapter: 'Alpha Chapter - Visayas',
    mobileNumber: null,
    contactEmail: 'juan.delacruz@example.com',
    primaryCommunicationChannel: 'EMAIL',
    currentAddress: { street: null, city: 'Mandaue', province: 'Cebu', postalCode: '6014' },
    permanentAddress: null,
    isOwnProfile: false,
    activeStatus: 'INACTIVE',
    encodedAt: '2021-02-11',
  },
];

export function getMockMemberTable(): MemberRecord[] {
  return MOCK_ADMIN_TABLE;
}
