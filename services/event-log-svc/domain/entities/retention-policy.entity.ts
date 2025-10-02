export interface RetentionPolicy {
  id: string;
  tenantId: string;
  policyName: string;
  description?: string;
  retentionPeriodDays: number;
  piiRetentionPeriodDays?: number;
  legalBasis?: string; // GDPR legal basis
  appliesToServices?: string[]; // null means all services
  appliesToEventTypes?: string[]; // null means all event types
  autoDeleteEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  isDeleted: boolean;
}

export interface CreateRetentionPolicyRequest {
  tenantId: string;
  policyName: string;
  description?: string;
  retentionPeriodDays: number;
  piiRetentionPeriodDays?: number;
  legalBasis?: string;
  appliesToServices?: string[];
  appliesToEventTypes?: string[];
  autoDeleteEnabled?: boolean;
  isDefault?: boolean;
  createdBy: string;
}

export interface UpdateRetentionPolicyRequest {
  policyName?: string;
  description?: string;
  retentionPeriodDays?: number;
  piiRetentionPeriodDays?: number;
  legalBasis?: string;
  appliesToServices?: string[];
  appliesToEventTypes?: string[];
  autoDeleteEnabled?: boolean;
  isDefault?: boolean;
  updatedBy: string;
}

export interface RetentionPolicySearchCriteria {
  policyName?: string;
  legalBasis?: string;
  appliesToService?: string;
  appliesToEventType?: string;
  isActive?: boolean;
  isDefault?: boolean;
  limit?: number;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedRetentionPolicyResult {
  items: RetentionPolicy[];
  totalCount: number;
  hasNextPage: boolean;
  nextCursor?: string;
}

export type LegalBasis =
  | 'consent'
  | 'contract'
  | 'legal_obligation'
  | 'vital_interests'
  | 'public_task'
  | 'legitimate_interests';

export const LEGAL_BASIS_VALUES: LegalBasis[] = [
  'consent',
  'contract',
  'legal_obligation',
  'vital_interests',
  'public_task',
  'legitimate_interests',
];
