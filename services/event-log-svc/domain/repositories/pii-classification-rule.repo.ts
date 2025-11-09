import type { EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  PIIClassificationRule,
  PIIClassificationRuleAttributes,
  PIIClassificationRuleSearchCriteria,
  PaginatedPIIClassificationRuleResult,
} from '../entities/pii-classification.entity';

export interface IPIIClassificationRuleRepository {
  create(attributes: PIIClassificationRuleAttributes, metadata: EntityMetadata): Promise<PIIClassificationRule>;
  findById(id: UUID, tenantId: UUID): Promise<PIIClassificationRule | null>;
  findMany(
    criteria: PIIClassificationRuleSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedPIIClassificationRuleResult>;
  findApplicableRules(tenantId: UUID, service?: string, eventType?: string): Promise<PIIClassificationRule[]>;
  update(
    id: UUID,
    updates: Partial<PIIClassificationRuleAttributes>,
    tenantId: UUID,
    userId: UUID,
  ): Promise<PIIClassificationRule>;
  deactivate(id: UUID, tenantId: UUID, userId: UUID): Promise<void>;
  softDelete(id: UUID, tenantId: UUID, userId: UUID): Promise<void>;
}
