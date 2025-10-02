import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '../../service-name';

export class EventLogAuthorizationClient {
  constructor(private readonly authService: IAuthorizationService) {}

  async enforceEventRead(principal: Principal, eventId?: string, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const tenantString = targetTenant.attributes.value;

    const resource: Resource = {
      kind: 'event-log',
      id: `tenant/${tenantString}/event/${eventId}}`,
      tenant: tenantString,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'fine');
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
      id:
        action === 'create'
          ? `tenant/${tenantString}/event-type`
          : `tenant/${tenantString}/event-type/${eventTypeId}`,
      tenant: tenantString,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, action, resource, 'fine');
  }

  async enforceAggregateAccess(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'event-log',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'aggregate', resource, 'fine');
  }

  // Retention Policy Authorization
  async enforceRetentionPolicyRead(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'retention-policy',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'coarse');
  }

  async enforceRetentionPolicyWrite(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'retention-policy',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'write', resource, 'coarse');
  }

  // PII Access Log Authorization
  async enforcePIIAuditRead(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-audit',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'coarse');
  }

  // PII Classification Authorization
  async enforcePIIClassificationRead(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-classification',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'coarse');
  }

  async enforcePIIClassificationWrite(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-classification',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'write', resource, 'coarse');
  }

  // PII Data Management Authorization (high privilege)
  async enforcePIIDataManagement(
    principal: Principal,
    action: 'export' | 'erasure' | 'decrypt',
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-data',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, action, resource, 'fine');
  }

  // Message Processing Authorization
  async enforceMessageProcessingRead(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'message-processing',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'read', resource, 'coarse');
  }

  async enforceMessageProcessingWrite(principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'message-processing',
      tenant: targetTenant.attributes.value,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'write', resource, 'coarse');
  }
}
