import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  PIIClassificationRule,
  CreatePIIClassificationRuleRequest,
  UpdatePIIClassificationRuleRequest,
  PIIClassificationRuleSearchCriteria,
  PaginatedPIIClassificationRuleResult,
  PIIClassificationRequest,
  PIIClassificationResult,
} from '../entities/pii-classification.entity';

export interface IPIIClassificationService {
  createRule(
    request: CreatePIIClassificationRuleRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIClassificationRule>;

  getRuleById(
    id: string,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIClassificationRule | null>;

  getRules(
    criteria: PIIClassificationRuleSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedPIIClassificationRuleResult>;

  updateRule(
    id: string,
    updates: UpdatePIIClassificationRuleRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIClassificationRule>;

  deleteRule(id: string, principal: Principal, tenantId?: UUID): Promise<void>;

  classifyEventData(
    request: PIIClassificationRequest,
    correlationId?: string,
  ): Promise<PIIClassificationResult>;

  classifyData(
    data: Record<string, unknown>,
    context: {
      eventType?: string;
      source?: string;
      tenantId: string;
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<{
    piiFields: Array<{
      fieldPath: string;
      classificationLevel: string;
      dataCategory: string;
      confidence: number;
      appliedRuleId: string;
      ruleName: string;
    }>;
    overallRisk: number;
    recommendedRetentionPolicyId?: string;
    complianceRequirements: string[];
  }>;
}
