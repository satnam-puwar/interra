import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PIIClassificationRule, PIIClassificationRuleSearchCriteria, PaginatedResult } from '@domain/entities';

export interface IPIIClassificationRuleRepository {
  save(entity: PIIClassificationRule): Promise<PIIClassificationRule>;
  findById(id: UUID, tenantId: UUID): Promise<PIIClassificationRule | null>;
  findMany(
    criteria: PIIClassificationRuleSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedResult<PIIClassificationRule>>;
  findApplicableRules(tenantId: UUID, service?: string, eventType?: string): Promise<PIIClassificationRule[]>;
}
