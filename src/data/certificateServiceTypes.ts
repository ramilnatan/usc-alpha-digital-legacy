export type CertificateRequestStatus =
  | 'PENDING'
  | 'REJECTED'
  | 'ISSUED';

export type OfficialCertificateStatus =
  | 'ISSUED'
  | 'REVOKED';

export type CertificateVerificationStatus =
  | 'VALID'
  | 'REVOKED'
  | 'NOT_FOUND';

/**
 * Row returned by get_my_certificate_overview().
 * Nullable properties represent the absence of a request or certificate.
 */
export interface MyCertificateOverviewRow {
  member_id: string;
  member_name: string;
  membership_type: string;
  membership_month: number;
  membership_year: number;
  latest_request_id: string | null;
  latest_request_status: CertificateRequestStatus | null;
  latest_request_at: string | null;
  rejection_reason: string | null;
  certificate_id: string | null;
  certificate_status: OfficialCertificateStatus | null;
  issued_at: string | null;
  revoked_at: string | null;
  certificate_member_id: string | null;
  certificate_member_name: string | null;
  certificate_membership_type: string | null;
  certificate_membership_month: number | null;
  certificate_membership_year: number | null;
}

/** Row returned by request_my_certificate(). */
export interface CertificateRequestResultRow {
  request_id: string;
  request_status: 'PENDING';
  requested_at: string;
}

/** Row returned by get_certificate_requests_admin(). */
export interface AdminCertificateRequestRow {
  request_id: string;
  member_id: string;
  member_name: string;
  membership_type: string;
  membership_month: number;
  membership_year: number;
  member_active: boolean;
  request_status: CertificateRequestStatus;
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by_name: string | null;
  rejection_reason: string | null;
  certificate_id: string | null;
  certificate_status: OfficialCertificateStatus | null;
}

/** Row returned by issue_certificate_request(). */
export interface CertificateIssueResultRow {
  request_id: string;
  certificate_id: string;
  issued_at: string;
  member_id: string;
  member_name: string;
  membership_type: string;
  membership_month: number;
  membership_year: number;
}

/** Row returned by reject_certificate_request(). */
export interface CertificateRejectResultRow {
  request_id: string;
  request_status: 'REJECTED';
  reviewed_at: string;
}

/** Row returned by revoke_certificate(). */
export interface CertificateRevokeResultRow {
  certificate_id: string;
  certificate_status: 'REVOKED';
  issued_at: string;
  revoked_at: string;
}

/** Row returned by verify_certificate(). */
export interface PublicCertificateVerificationRow {
  certificate_found: boolean;
  verification_status: CertificateVerificationStatus;
  certificate_id: string | null;
  member_id: string | null;
  member_name: string | null;
  membership_type: string | null;
  chapter: string | null;
  issued_at: string | null;
}


/** Row returned by reinstate_certificate(). */
export interface CertificateReinstateResultRow {
  certificate_id: string;
  certificate_status: 'ISSUED';
  issued_at: string;
  reinstated_at: string;
  current_document_revision: number;
}

/** Row returned by correct_certificate_document(). */
export interface CertificateCorrectionResultRow {
  certificate_id: string;
  document_revision: number;
  corrected_at: string;
  member_name: string;
  membership_type: string;
  membership_month: number;
  membership_year: number;
}

/** Row returned by get_certificate_lifecycle_admin_v2(). */
export interface CertificateLifecycleHistoryRow {
  certificate_id: string;
  certificate_status: 'ISSUED' | 'REVOKED';
  issued_at: string;
  current_document_revision: number;
  issued_by_member_id: string;
  issued_by_name: string;
  member_id_snapshot: string;
  member_name_snapshot: string;
  membership_type_snapshot: string;
  membership_month_snapshot: number;
  membership_year_snapshot: number;
  event_id: string;
  event_number: number;
  event_type: 'ISSUED' | 'REVOKED' | 'REINSTATED' | 'CORRECTED';
  occurred_at: string;
  actor_member_id: string;
  actor_name: string;
  reason: string | null;
  document_revision: number | null;
  revision_member_name: string | null;
  revision_membership_type: string | null;
  revision_membership_month: number | null;
  revision_membership_year: number | null;
}
