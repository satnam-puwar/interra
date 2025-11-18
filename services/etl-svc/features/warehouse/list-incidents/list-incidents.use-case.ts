import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IIncidentWarehouseRepository } from '@domain/repositories/incident-warehouse.repo.interface';

export const key = 'warehouse.incidents.list' as const;

export type Request = {
  tenantId: UUID;
  externalSource?: string | undefined;
  synced?: boolean | undefined;
  since?: Date | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};

export type Response = {
  incidents: Array<{
    id: string;
    tenantId: string;
    externalId: string;
    externalSource: string;
    incidentNumber: string;
    description: string | null;
    status: string;
    locationAddress: string | null;
    locationLatitude: number | null;
    locationLongitude: number | null;
    occurredAt: string;
    syncedToIncidentSvc: boolean;
    syncedAt: string | null;
    createdAt: string;
  }>;
  total: number;
  limit: number;
  offset: number;
};

export type Deps = {
  incidentWarehouseRepository: IIncidentWarehouseRepository;
};

export class ListWarehouseIncidents implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (_ctx, request) => {
    const { incidentWarehouseRepository } = this.deps;

    const result = await incidentWarehouseRepository.findMany(
      {
        externalSource: request.externalSource,
        synced: request.synced,
        since: request.since,
        limit: request.limit ?? 100,
        offset: request.offset ?? 0,
      },
      request.tenantId,
    );

    return {
      incidents: result.incidents.map((incident) => ({
        id: incident.id.attributes.value,
        tenantId: incident.attributes.tenantId.attributes.value,
        externalId: incident.attributes.externalId,
        externalSource: incident.attributes.externalSource,
        incidentNumber: incident.attributes.incidentNumber,
        description: incident.attributes.description,
        status: incident.attributes.status,
        locationAddress: incident.attributes.locationAddress,
        locationLatitude: incident.attributes.locationLatitude,
        locationLongitude: incident.attributes.locationLongitude,
        occurredAt: incident.attributes.occurredAt.toISOString(),
        syncedToIncidentSvc: incident.attributes.syncedToIncidentSvc,
        syncedAt: incident.attributes.syncedAt?.toISOString() ?? null,
        createdAt: incident.createdAt.toISOString(),
      })),
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    };
  };
}

export const makeListWarehouseIncidents = (deps: Deps): ListWarehouseIncidents =>
  new ListWarehouseIncidents(deps);
