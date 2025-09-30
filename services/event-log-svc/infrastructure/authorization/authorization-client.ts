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
}
