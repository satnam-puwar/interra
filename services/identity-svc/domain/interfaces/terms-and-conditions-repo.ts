import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ITermsAndConditionsRepository {
  getLatestByTenantId(tenantId: UUID, locale?: string): Promise<TermsAndConditions | null>;
  getById(id: UUID): Promise<TermsAndConditions | null>;
  save(termsAndConditions: TermsAndConditions): Promise<TermsAndConditions>;
}
