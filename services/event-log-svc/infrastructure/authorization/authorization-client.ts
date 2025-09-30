import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { SERVICE_NAME } from '../../service-name';

export class EventLogAuthorizationClient {
  constructor(private authService: IAuthorizationService) {}

  async enforceEventRead(
    principal: Principal,
    eventId?: string,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'event-log',
      id: eventId,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    const level = eventId ? 'fine' : 'coarse';
    await this.authService.enforceOrThrow(principal, 'read', resource, level);
  }

  async enforceEventTypeManagement(
    principal: Principal,
    action: 'create' | 'read' | 'update' | 'delete',
    eventTypeId?: string,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'event-type',
      id: eventTypeId,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    const level = eventTypeId ? 'fine' : 'coarse';
    await this.authService.enforceOrThrow(principal, action, resource, level);
  }

  async enforceAggregateAccess(
    principal: Principal,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'event-log',
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await this.authService.enforceOrThrow(principal, 'aggregate', resource, 'coarse');
  }
}