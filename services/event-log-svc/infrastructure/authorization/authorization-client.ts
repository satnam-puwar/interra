import type { IEventLogAuthorizationClient } from '@domain/interfaces';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '../../service-name';

export class EventLogAuthorizationClient implements IEventLogAuthorizationClient {
  constructor(private readonly authService: IAuthorizationService) {}

  async enforceEventRead(principal: Principal, eventLogId?: string, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const tenantString = targetTenant.attributes.value;

    const resource: Resource = {
      kind: 'event-log',
      id: eventLogId,
      uri: eventLogId !== undefined ? `tenant/${tenantString}/event/${eventLogId}` : `tenant/${tenantString}/event/*`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'fine');
  }

  async enforceEventCreate(principal: Principal, tenantId: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const tenantString = targetTenant.attributes.value;

    const resource: Resource = {
      kind: 'event-log',
      uri: `tenant/${tenantString}/event`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'create', resource, 'fine');
  }

  async enforceEventTypeManagement(
    principal: Principal,
    action: 'create' | 'read' | 'update' | 'delete',
    eventTypeId?: string,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const tenantString = targetTenant.attributes.value;

    const resource: Resource = {
      kind: 'event-type',
      id: action === 'create' ? undefined : eventTypeId,
      uri:
        action === 'create' ? `tenant/${tenantString}/event-type` : `tenant/${tenantString}/event-type/${eventTypeId}`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, action, resource, 'fine');
  }

  async enforceAggregateAccess(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'event-log',
      uri: `tenant/${targetTenant.attributes.value}/event/aggregate`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'fine');
  }

  // Retention Policy Authorization
  async enforceRetentionPolicyRead(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'retention-policy',
      uri: `tenant/${targetTenant.attributes.value}/retention-policy/`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'fine');
  }

  async enforceRetentionPolicyWrite(
    principal: Principal,
    action: 'create' | 'update' | 'delete',
    policyId?: string,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'retention-policy',
      uri:
        action === 'create'
          ? `tenant/${targetTenant.attributes.value}/retention-policy`
          : `tenant/${targetTenant.attributes.value}/retention-policy/${policyId}`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, action, resource, 'fine');
  }

  // PII Access Log Authorization
  async enforcePIIAuditRead(principal: Principal, id?: string, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-audit',
      id: id,
      uri:
        id === undefined
          ? `tenant/${targetTenant.attributes.value}/pii-audit/${id}`
          : `tenant/${targetTenant.attributes.value}/pii-audit/*`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'fine');
  }

  // PII Classification Authorization
  async enforcePIIClassificationRead(principal: Principal, id?: string, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-classification',
      id: id,
      uri:
        id === undefined
          ? `tenant/${targetTenant.attributes.value}/pii-classification`
          : `tenant/${targetTenant.attributes.value}/pii-classification/${id}`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'fine');
  }

  async enforcePIIClassificationClassify(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-classification',
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'classify', resource, 'fine');
  }

  async enforcePIIClassificationWrite(
    principal: Principal,
    action: 'create' | 'update' | 'delete',
    id?: string,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-classification',
      id: action === 'create' ? undefined : id,
      uri:
        action === 'create'
          ? `tenant/${targetTenant.attributes.value}/pii-classification`
          : `tenant/${targetTenant.attributes.value}/pii-classification/${id}`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'action', resource, 'fine');
  }
}
