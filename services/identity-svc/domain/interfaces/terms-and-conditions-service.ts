import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import type { TenantTncSettings } from '@domain/entities/tenant-tnc-settings';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ITermsAndConditionsService {
  getLatestTerms(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null>;
  getTermsById(id: UUID): Promise<TermsAndConditions | null>;
  getAllTerms(tenantId?: UUID): Promise<TermsAndConditions[]>;
  getTenantSettings(tenantId: UUID): Promise<TenantTncSettings | null>;
}
