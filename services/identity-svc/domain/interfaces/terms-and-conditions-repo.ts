import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import type { TenantTncSettings } from '@domain/entities/tenant-tnc-settings';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ITermsAndConditionsRepository {
  getLatestByTenantId(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null>;
  getById(id: UUID): Promise<TermsAndConditions | null>;
  getByTenantId(tenantId?: UUID): Promise<TermsAndConditions[]>;
  save(termsAndConditions: TermsAndConditions): Promise<TermsAndConditions>;
  delete(id: UUID): Promise<void>;
  getTenantSettings(tenantId: UUID): Promise<TenantTncSettings | null>;
  saveTenantSettings(settings: TenantTncSettings): Promise<TenantTncSettings>;
}
