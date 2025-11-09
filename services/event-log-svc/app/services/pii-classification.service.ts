import type {
  CreatePIIClassificationRuleRequest,
  PaginatedPIIClassificationRuleResult,
  PIIClassificationRequest,
  PIIClassificationResult,
  PIIClassificationRule,
  PIIClassificationRuleAttributes,
  PIIClassificationRuleSearchCriteria,
  PIIFieldClassification,
  PIIType,
  UpdatePIIClassificationRuleRequest,
} from '@domain/entities/pii-classification.entity';
import type { IEventLogAuthorizationClient, IPIIClassificationService } from '@domain/interfaces';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { Principal } from '@intterra/authz';
import { type EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PIIClassificationService implements IPIIClassificationService {
  constructor(
    private readonly ruleRepository: IPIIClassificationRuleRepository,
    private readonly authClient: IEventLogAuthorizationClient,
  ) {}

  async createRule(
    request: CreatePIIClassificationRuleRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIClassificationRule> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIClassificationWrite(principal, 'create', undefined, resolvedTenantId);

    const attributes: PIIClassificationRuleAttributes = {
      tenantId: resolvedTenantId,
      ruleName: request.ruleName,
      description: request.description ?? null,
      fieldPattern: request.fieldPattern,
      valuePattern: request.valuePattern ?? null,
      piiType: request.piiType,
      sensitivityLevel: request.sensitivityLevel,
      detectionMethod: request.detectionMethod ?? 'regex',
      maskingStrategy: request.maskingStrategy ?? 'redact',
      appliesToServices: request.appliesToServices ?? null,
      appliesToEventTypes: request.appliesToEventTypes ?? null,
      confidenceThreshold: request.confidenceThreshold ?? null,
      isActive: true,
      priority: request.priority ?? 50,
    };

    const metadata: EntityMetadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    };

    return this.ruleRepository.create(attributes, metadata);
  }

  async getRuleById(id: string, principal: Principal, tenantId?: UUID): Promise<PIIClassificationRule | null> {
    const resolvedTenantId = tenantId ?? principal.tenantId;
    const ruleId = new UUID(id);

    await this.authClient.enforcePIIClassificationRead(principal, id, resolvedTenantId);

    return this.ruleRepository.findById(ruleId, resolvedTenantId);
  }

  async getRules(
    criteria: PIIClassificationRuleSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedPIIClassificationRuleResult> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIClassificationRead(principal, undefined, resolvedTenantId);

    return this.ruleRepository.findMany(criteria, resolvedTenantId);
  }

  async updateRule(
    id: string,
    updates: UpdatePIIClassificationRuleRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIClassificationRule> {
    const resolvedTenantId = tenantId ?? principal.tenantId;
    const ruleId = new UUID(id);

    await this.authClient.enforcePIIClassificationWrite(principal, 'update', id, resolvedTenantId);

    const attributes: Partial<PIIClassificationRuleAttributes> = {};

    if (updates.ruleName !== undefined) attributes.ruleName = updates.ruleName;
    if (updates.description !== undefined) attributes.description = updates.description ?? null;
    if (updates.fieldPattern !== undefined) attributes.fieldPattern = updates.fieldPattern;
    if (updates.valuePattern !== undefined) attributes.valuePattern = updates.valuePattern ?? null;
    if (updates.piiType !== undefined) attributes.piiType = updates.piiType;
    if (updates.sensitivityLevel !== undefined) attributes.sensitivityLevel = updates.sensitivityLevel;
    if (updates.detectionMethod !== undefined) attributes.detectionMethod = updates.detectionMethod;
    if (updates.maskingStrategy !== undefined) attributes.maskingStrategy = updates.maskingStrategy;
    if (updates.confidenceThreshold !== undefined) attributes.confidenceThreshold = updates.confidenceThreshold ?? null;
    if (updates.isActive !== undefined) attributes.isActive = updates.isActive;
    if (updates.priority !== undefined) attributes.priority = updates.priority;
    if (updates.appliesToServices !== undefined) attributes.appliesToServices = updates.appliesToServices ?? null;
    if (updates.appliesToEventTypes !== undefined) attributes.appliesToEventTypes = updates.appliesToEventTypes ?? null;

    return this.ruleRepository.update(ruleId, attributes, resolvedTenantId, principal.userId);
  }

  async deleteRule(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const resolvedTenantId = tenantId ?? principal.tenantId;
    const ruleId = new UUID(id);

    await this.authClient.enforcePIIClassificationWrite(principal, 'delete', id, resolvedTenantId);

    await this.ruleRepository.softDelete(ruleId, resolvedTenantId, principal.userId);
  }

  async classifyEventData(request: PIIClassificationRequest, correlationId?: string): Promise<PIIClassificationResult> {
    const tenantId = new UUID(request.tenantId);

    // Get active rules for this tenant, service, and event type
    const rules = await this.ruleRepository.findApplicableRules(tenantId, request.service, request.eventType);

    const classifications: PIIFieldClassification[] = [];
    let highestSensitivityLevel = 0;

    // Process each field in the event data
    if (request.eventData != null) {
      await this.processObjectFields(request.eventData, '', rules, classifications, correlationId);
    }

    // Update highest sensitivity level
    highestSensitivityLevel = classifications.reduce(
      (max, classification) => Math.max(max, classification.sensitivityLevel),
      0,
    );

    return {
      eventLogId: '', // Will be set by caller
      classifications,
      totalPIIFields: classifications.length,
      highestSensitivityLevel,
      complianceFlags: PIIClassificationService.generateComplianceFlags(classifications),
      classifiedAt: new Date(),
    };
  }

  private async processObjectFields(
    obj: Record<string, unknown>,
    basePath: string,
    rules: PIIClassificationRule[],
    classifications: PIIFieldClassification[],
    correlationId?: string,
  ): Promise<void> {
    for (const [key, value] of Object.entries(obj)) {
      const fieldPath = basePath ? `${basePath}.${key}` : key;

      if (value !== null && value !== undefined) {
        if (typeof value === 'object' && !Array.isArray(value)) {
          // Recursively process nested objects
          await this.processObjectFields(
            value as Record<string, unknown>,
            fieldPath,
            rules,
            classifications,
            correlationId,
          );
        } else {
          // Check field against rules
          const classification = await PIIClassificationService.classifyField(
            fieldPath,
            // eslint-disable-next-line @typescript-eslint/no-base-to-string
            typeof value === 'object' ? JSON.stringify(value) : String(value),
            rules,
            correlationId,
          );

          if (classification) {
            classifications.push(classification);
          }
        }
      }
    }
  }

  private static async classifyField(
    fieldPath: string,
    fieldValue: string,
    rules: PIIClassificationRule[],
    _correlationId?: string,
  ): Promise<PIIFieldClassification | null> {
    // Sort rules by priority (lower number = higher priority)
    const sortedRules = rules.sort((a, b) => a.attributes.priority - b.attributes.priority);

    for (const rule of sortedRules) {
      if (PIIClassificationService.ruleMatches(rule, fieldPath, fieldValue)) {
        const maskedValue = PIIClassificationService.applyMasking(fieldValue, rule.attributes.maskingStrategy);

        return Promise.resolve({
          fieldPath,
          fieldValue: fieldValue.substring(0, 100), // Truncate for security
          piiType: rule.attributes.piiType as PIIType,
          sensitivityLevel: rule.attributes.sensitivityLevel,
          confidence: rule.attributes.confidenceThreshold ?? 1.0,
          detectionMethod: rule.attributes.detectionMethod,
          maskingStrategy: rule.attributes.maskingStrategy,
          ruleId: rule.id.attributes.value,
          ruleName: rule.attributes.ruleName,
          maskedValue,
        });
      }
    }

    return Promise.resolve(null);
  }

  private static ruleMatches(rule: PIIClassificationRule, fieldPath: string, fieldValue: string): boolean {
    try {
      // Check field pattern
      // Remove (?i) inline flag if present, since 'i' flag is set in RegExp constructor
      let { fieldPattern } = rule.attributes;
      fieldPattern = PIIClassificationService.normalizeRegexPattern(fieldPattern);
      const fieldRegex = new RegExp(fieldPattern, 'i');
      if (!fieldRegex.test(fieldPath)) {
        return false;
      }

      // Check value pattern if provided
      const { valuePattern } = rule.attributes;
      if (valuePattern !== null && valuePattern !== undefined && valuePattern !== '') {
        const regexPattern = PIIClassificationService.normalizeRegexPattern(valuePattern);
        const valueRegex = new RegExp(regexPattern, 'i');
        if (!valueRegex.test(fieldValue)) {
          return false;
        }
      }

      return true;
    } catch (error) {
      console.warn(`Invalid regex in PII classification rule ${rule.id.attributes.value}:`, error);
      return false;
    }
  }

  /**
   * Removes leading '(?i)' and trailing '/i' from a regex pattern string.
   * Used to normalize patterns from the database for RegExp construction.
   */
  private static normalizeRegexPattern(pattern: string): string {
    let normalized = pattern;
    // Remove leading (?i)
    if (normalized.startsWith('(?i)')) {
      normalized = normalized.slice(4);
    }
    // Remove trailing /i (with or without leading /)
    if (normalized.endsWith('/i')) {
      normalized = normalized.replace(/\/i$/, '');
    }
    // Remove leading and trailing slashes if present (e.g., /pattern/i)
    if (normalized.startsWith('/') && normalized.endsWith('/')) {
      normalized = normalized.slice(1, -1);
    }
    return normalized;
  }

  private static applyMasking(value: string, strategy: string): string {
    switch (strategy) {
      case 'redact':
        return '*'.repeat(Math.min(value.length, 10));
      case 'hash':
        return `hash_${value.length}_chars`;
      case 'tokenize':
        return `token_${Date.now()}`;
      case 'encrypt':
        return `encrypted_${value.length}_chars`;
      default:
        return '*'.repeat(Math.min(value.length, 10));
    }
  }

  private static generateComplianceFlags(classifications: PIIFieldClassification[]): Record<string, unknown> {
    const flags: Record<string, unknown> = {};

    // GDPR flags
    const hasPII = classifications.length > 0;
    const hasHighSensitivity = classifications.some(c => c.sensitivityLevel >= 4);

    flags.gdpr = {
      hasPII,
      hasHighSensitivity,
      articleApplies: hasPII ? ['6', '17', '20'] : [],
      lawfulBasisRequired: hasPII,
    };

    // CCPA flags
    flags.ccpa = {
      hasPersonalInfo: hasPII,
      sellsPersonalInfo: false, // Default, can be configured
      dataSharingDisclosureRequired: hasPII,
    };

    return flags;
  }

  async classifyData(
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
  }> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIClassificationClassify(principal, resolvedTenantId);

    // Get applicable rules
    const rules = await this.ruleRepository.findApplicableRules(
      resolvedTenantId,
      context.source ?? 'unknown',
      context.eventType ?? 'unknown',
    );

    const classifications: PIIFieldClassification[] = [];

    // Process the data
    await this.processObjectFields(data, '', rules, classifications);

    // Transform to expected format
    const piiFields = classifications.map(classification => ({
      fieldPath: classification.fieldPath,
      classificationLevel: PIIClassificationService.getSensitivityLevelName(classification.sensitivityLevel),
      dataCategory: classification.piiType as string,
      confidence: classification.confidence,
      appliedRuleId: classification.ruleId,
      ruleName: classification.ruleName,
    }));

    // Calculate overall risk score
    const overallRisk = PIIClassificationService.calculateOverallRisk(classifications);

    // Generate compliance requirements
    const complianceRequirements = PIIClassificationService.generateComplianceRequirements(classifications);

    const result: {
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
    } = {
      piiFields,
      overallRisk,
      complianceRequirements,
    };

    return result;
  }

  private static getSensitivityLevelName(level: number): string {
    const levels: Record<number, string> = {
      1: 'low',
      2: 'moderate',
      3: 'sensitive',
      4: 'highly_sensitive',
      5: 'critical',
    };
    return levels[level] || 'unknown';
  }

  private static calculateOverallRisk(classifications: PIIFieldClassification[]): number {
    if (classifications.length === 0) return 0;

    const maxSensitivity = Math.max(...classifications.map(c => c.sensitivityLevel));
    const avgConfidence = classifications.reduce((sum, c) => sum + c.confidence, 0) / classifications.length;
    const fieldCount = classifications.length;

    // Risk score calculation (0-100)
    const sensitivityScore = (maxSensitivity / 5) * 40; // Max 40 points
    const confidenceScore = avgConfidence * 30; // Max 30 points
    const volumeScore = Math.min(fieldCount * 5, 30); // Max 30 points

    return Math.round(sensitivityScore + confidenceScore + volumeScore);
  }

  private static generateComplianceRequirements(classifications: PIIFieldClassification[]): string[] {
    const requirements: Set<string> = new Set();

    if (classifications.length === 0) return [];

    const hasHighSensitivity = classifications.some(c => c.sensitivityLevel >= 4);
    const hasHealthData = classifications.some(c => c.piiType === 'health_record');
    const hasFinancialData = classifications.some(c => c.piiType === 'financial_account');

    requirements.add('gdpr_compliance');
    requirements.add('data_retention_policy');
    requirements.add('access_logging');

    if (hasHighSensitivity) {
      requirements.add('enhanced_security');
      requirements.add('encryption_at_rest');
    }

    if (hasHealthData) {
      requirements.add('hipaa_compliance');
    }

    if (hasFinancialData) {
      requirements.add('pci_dss_compliance');
    }

    return Array.from(requirements);
  }
}
