import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IEventLogAuthorizationClient {
  enforceEventRead(principal: Principal, eventLogId?: string, tenantId?: UUID): Promise<void>;
  enforceEventCreate(principal: Principal, tenantId: UUID): Promise<void>;
  enforceEventTypeManagement(
    principal: Principal,
    action: 'create' | 'read' | 'update' | 'delete',
    eventTypeId?: string,
    tenantId?: UUID,
  ): Promise<void>;
  enforceAggregateAccess(principal: Principal, tenantId?: UUID): Promise<void>;
  enforceRetentionPolicyRead(principal: Principal, tenantId?: UUID): Promise<void>;
  enforceRetentionPolicyWrite(
    principal: Principal,
    action: 'create' | 'update' | 'delete',
    policyId?: string,
    tenantId?: UUID,
  ): Promise<void>;
  enforcePIIAuditRead(principal: Principal, id?: string, tenantId?: UUID): Promise<void>;
  enforcePIIClassificationRead(principal: Principal, id?: string, tenantId?: UUID): Promise<void>;
  enforcePIIClassificationClassify(principal: Principal, tenantId?: UUID): Promise<void>;
  enforcePIIClassificationWrite(
    principal: Principal,
    action: 'create' | 'update' | 'delete',
    id?: string,
    tenantId?: UUID,
  ): Promise<void>;
}
