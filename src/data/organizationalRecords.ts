export type OrganizationalContext = 'RESIDENCE' | 'ALUMNI';

export type ResidenceOfficerPosition =
  | 'GS'
  | 'VGS-TC'
  | 'VGS-Main'
  | 'Scroll'
  | 'Purser'
  | 'Auditor'
  | 'M.I. Alpha'
  | 'M.I. Kappa';
export type AlumniOfficerPosition = 'GS' | 'VGS-Internal' | 'VGS-External' | 'Scroll' | 'Treasurer' | 'Auditor';
export type BoardPosition = 'CHAIRMAN' | 'MEMBER';

export interface OfficerServiceRecord {
  id: string;
  master_member_id: string;
  organizational_context: OrganizationalContext;
  officer_position: string;
  service_year: number;
  sequence_no: number;
  created_at: string;
  updated_at: string;
}

export interface ResidenceOfficerRecord extends OfficerServiceRecord {
  organizational_context: 'RESIDENCE';
  officer_position: ResidenceOfficerPosition;
}

export interface AlumniOfficerRecord extends OfficerServiceRecord {
  organizational_context: 'ALUMNI';
  officer_position: AlumniOfficerPosition;
}

export interface AlumniBoardTrusteeRecord {
  id: string;
  master_member_id: string;
  board_position: BoardPosition;
  service_year: number;
  sequence_no: number;
  created_at: string;
  updated_at: string;
}

export interface OfficerDisplayRecord extends OfficerServiceRecord {
  master_member_name: string;
}

export interface ResidenceOfficerDisplayRecord extends ResidenceOfficerRecord {
  master_member_name: string;
}

export interface AlumniOfficerDisplayRecord extends AlumniOfficerRecord {
  master_member_name: string;
}

export interface AlumniBoardTrusteeDisplayRecord extends AlumniBoardTrusteeRecord {
  master_member_name: string;
}

export const residenceOfficerRecords: readonly ResidenceOfficerDisplayRecord[] = [];
export const alumniOfficerRecords: readonly AlumniOfficerDisplayRecord[] = [];
export const alumniBoardTrusteeRecords: readonly AlumniBoardTrusteeDisplayRecord[] = [];
