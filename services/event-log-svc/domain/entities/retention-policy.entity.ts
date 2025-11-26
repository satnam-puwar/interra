import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface RetentionPolicyAttributes {
  tenantId: UUID;
  policyName: string;
  description?: string | null;
  retentionPeriodDays: number;
  piiRetentionPeriodDays?: number | null;
  legalBasis?: string | null;
  appliesToServices?: string[] | null;
  appliesToEventTypes?: string[] | null;
  autoDeleteEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
}

export class RetentionPolicy extends Entity<RetentionPolicyAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      policyName: string;
      description?: string | null;
      retentionPeriodDays: number;
      piiRetentionPeriodDays?: number | null;
      legalBasis?: string | null;
      appliesToServices?: string[] | null;
      appliesToEventTypes?: string[] | null;
      autoDeleteEnabled?: boolean;
      isDefault?: boolean;
      isActive?: boolean;
    },
    entityMetadata: EntityMetadata,
  ): RetentionPolicy {
    if (attributes.policyName.trim().length === 0) {
      throw new BadValueError('policyName cannot be empty');
    }

    if (attributes.retentionPeriodDays <= 0) {
      throw new BadValueError('retentionPeriodDays must be greater than 0');
    }

    if (attributes.piiRetentionPeriodDays != null && attributes.piiRetentionPeriodDays <= 0) {
      throw new BadValueError('piiRetentionPeriodDays must be greater than 0');
    }

    return new RetentionPolicy(
      {
        ...attributes,
        autoDeleteEnabled: attributes.autoDeleteEnabled ?? false,
        isDefault: attributes.isDefault ?? false,
        isActive: attributes.isActive ?? true,
        description: attributes.description ?? null,
        piiRetentionPeriodDays: attributes.piiRetentionPeriodDays ?? null,
        legalBasis: attributes.legalBasis ?? null,
        appliesToServices: attributes.appliesToServices ?? null,
        appliesToEventTypes: attributes.appliesToEventTypes ?? null,
      },
      entityMetadata,
    );
  }

  updatePolicy(
    updates: {
      policyName?: string;
      description?: string | undefined;
      retentionPeriodDays?: number | undefined;
      piiRetentionPeriodDays?: number | undefined;
      legalBasis?: string | undefined;
      appliesToServices?: string[] | undefined;
      appliesToEventTypes?: string[] | undefined;
      autoDeleteEnabled?: boolean | undefined;
    },
    actorId: UUID,
  ): void {
    if (updates.policyName !== undefined) {
      if (updates.policyName.trim().length === 0) {
        throw new BadValueError('policyName cannot be empty');
      }
      this.attributes.policyName = updates.policyName;
    }

    if (updates.description !== undefined) {
      this.attributes.description = updates.description;
    }

    if (updates.retentionPeriodDays !== undefined) {
      if (updates.retentionPeriodDays <= 0) {
        throw new BadValueError('retentionPeriodDays must be greater than 0');
      }
      this.attributes.retentionPeriodDays = updates.retentionPeriodDays;
    }

    if (updates.piiRetentionPeriodDays !== undefined) {
      if (updates.piiRetentionPeriodDays != null && updates.piiRetentionPeriodDays <= 0) {
        throw new BadValueError('piiRetentionPeriodDays must be greater than 0');
      }
      this.attributes.piiRetentionPeriodDays = updates.piiRetentionPeriodDays;
    }

    if (updates.legalBasis !== undefined) {
      this.attributes.legalBasis = updates.legalBasis;
    }

    if (updates.appliesToServices !== undefined) {
      this.attributes.appliesToServices = updates.appliesToServices;
    }

    if (updates.appliesToEventTypes !== undefined) {
      this.attributes.appliesToEventTypes = updates.appliesToEventTypes;
    }

    if (updates.autoDeleteEnabled !== undefined) {
      this.attributes.autoDeleteEnabled = updates.autoDeleteEnabled;
    }

    this.touch(actorId);
  }

  setAsDefault(actorId: UUID): void {
    this.attributes.isDefault = true;
    this.touch(actorId);
  }

  unsetAsDefault(actorId: UUID): void {
    this.attributes.isDefault = false;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.isActive = false;
    this.touch(actorId);
  }

  activate(actorId: UUID): void {
    this.attributes.isActive = true;
    this.touch(actorId);
  }
}

export interface CreateRetentionPolicyRequest {
  policyName: string;
  description?: string;
  retentionPeriodDays: number;
  piiRetentionPeriodDays?: number;
  legalBasis?: string;
  appliesToServices?: string[];
  appliesToEventTypes?: string[];
  autoDeleteEnabled?: boolean;
  isDefault?: boolean;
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
}

export interface RetentionPolicySearchCriteria {
  policyName?: string | undefined;
  legalBasis?: string | undefined;
  appliesToService?: string | undefined;
  appliesToEventType?: string | undefined;
  isActive?: boolean | undefined;
  isDefault?: boolean | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
  sortOrder?: 'asc' | 'desc' | undefined;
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
