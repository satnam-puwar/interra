import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  PIIClassificationRule,
  CreatePIIClassificationRuleRequest,
  UpdatePIIClassificationRuleRequest,
  PIIClassificationRuleSearchCriteria,
  PaginatedPIIClassificationRuleResult,
} from '../entities/pii-classification.entity';

export interface IPIIClassificationRuleRepository {
  create(request: CreatePIIClassificationRuleRequest): Promise<PIIClassificationRule>;
  findById(id: string, tenantId: UUID): Promise<PIIClassificationRule | null>;
  findMany(
    criteria: PIIClassificationRuleSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedPIIClassificationRuleResult>;
  findApplicableRules(
    tenantId: UUID,
    service?: string,
    eventType?: string,
  ): Promise<PIIClassificationRule[]>;
  update(
    id: string,
    updates: UpdatePIIClassificationRuleRequest,
    tenantId: UUID,
  ): Promise<PIIClassificationRule>;
  deactivate(id: string, tenantId: UUID, updatedBy: string): Promise<void>;
  softDelete(id: string, tenantId: UUID, updatedBy: string): Promise<void>;
}
