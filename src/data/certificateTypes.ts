export interface CertificateMemberData {
  fullName: string;
  memberId: string;
  certificateId: string;
  membershipType: string;
  membershipMonth: string;
  membershipYear: string;
  issueDate: string;
}

export interface CertificateDocumentProps {
  data?: CertificateMemberData;
  isDesignPreview?: boolean;
  verificationUrl?: string;
}
