export interface YearbookMemberPhoto {
  storage_path: string | null;
  alt_text: string | null;
}

export interface YearbookMember {
  id: string;
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_type: string | null;
  membership_year: number | null;
  membership_month: number | null;
  photo: YearbookMemberPhoto | null;
  biography: string | null;
  personal_reflections: string | null;
  message_to_future_generations: string | null;
}

export const YEARBOOK_MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export function buildYearbookFullName(member: Pick<YearbookMember, 'first_name' | 'middle_name' | 'last_name' | 'suffix'>): string {
  return [member.first_name, member.middle_name, member.last_name, member.suffix]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' ');
}

export function formatYearbookMembershipDate(year: number | null, month: number | null): string | null {
  if (year === null) return null;
  const monthLabel = month !== null && month >= 1 && month <= 12 ? YEARBOOK_MONTH_LABELS[month - 1] : null;
  return monthLabel ? `${monthLabel} ${year}` : String(year);
}

export const yearbookMembers: readonly YearbookMember[] = [];
