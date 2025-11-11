import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type {
  PIIClassificationRule,
  PIIClassificationRuleSearchCriteria,
  PaginatedPIIClassificationRuleResult,
} from '../entities/pii-classification.entity';

export interface IPIIClassificationRuleRepository {
  save(entity: PIIClassificationRule, principal: Principal): Promise<PIIClassificationRule>;
  findById(id: UUID, tenantId: UUID): Promise<PIIClassificationRule | null>;
  findMany(
    criteria: PIIClassificationRuleSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedPIIClassificationRuleResult>;
  findApplicableRules(tenantId: UUID, service?: string, eventType?: string): Promise<PIIClassificationRule[]>;
}
