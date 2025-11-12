import type { Ctx, Handler, KeyedUseCase } from '@intterra/mediator';
import type { IStationRepository, CreateStationData } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import { NotFoundError } from '@intterra/errors';

export const key = 'station.create' as const;

export type Deps = {
  stationRepository: IStationRepository;
};

export type Request = CreateStationData;

export type Response = Station;

export class CreateStationUseCase implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { stationRepository } = this.deps;
    const { principal, resolvedTenantId } = ctx;

    // Build entity metadata with the creating actor
    const metadata: EntityMetadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    } as EntityMetadata;

    // Create domain entity from request DTO
    // Validate referenced ids before creating entity
    const { jurisdictionLevel1Id, jurisdictionLevel2Id, jurisdictionLevel3Id, jurisdictionLevel4Id } = request;

    // agency must exist
    const isAgencyExists = await stationRepository.agencyExists(request.agencyId, resolvedTenantId);
    if (!isAgencyExists) throw new NotFoundError(`Agency not found: ${request.agencyId.attributes.value}`);

    // validate jurisdictions if provided
    const jurisdictions = [jurisdictionLevel1Id, jurisdictionLevel2Id, jurisdictionLevel3Id, jurisdictionLevel4Id];
    for (const rid of jurisdictions) {
      if (rid != null) {
        const isRegionExists = await stationRepository.regionExists(rid, resolvedTenantId);
        if (!isRegionExists) throw new NotFoundError(`Region not found: ${rid.attributes.value}`);
      }
    }

    // validate state and country lookups if provided (request.state/country are strings)
    const formattedState =
      typeof request.state === 'string' && request.state.trim() !== '' ? new UUID(request.state) : null;
    if (formattedState != null) {
      const isStateExists = await stationRepository.stateExists(formattedState);
      if (!isStateExists) throw new NotFoundError(`State not found: ${formattedState.attributes.value}`);
    }

    const stationEntity = Station.create(
      {
        title: request.title,
        description: request.description ?? null,
        identifier: request.identifier ?? null,
        agencyId: request.agencyId,
        jurisdictionLevel1Id: request.jurisdictionLevel1Id ?? null,
        jurisdictionLevel2Id: request.jurisdictionLevel2Id ?? null,
        jurisdictionLevel3Id: request.jurisdictionLevel3Id ?? null,
        jurisdictionLevel4Id: request.jurisdictionLevel4Id ?? null,
        address1: request.address1 ?? null,
        address2: request.address2 ?? null,
        city: request.city ?? null,
        state: typeof request.state === 'string' && request.state.trim() !== '' ? new UUID(request.state) : null,
        postalCode: request.postalCode ?? null,
        country:
          typeof request.country === 'string' && request.country.trim() !== '' ? new UUID(request.country) : null,
        latitude: request.latitude ?? null,
        longitude: request.longitude ?? null,
        staffingLevel: null,
        version: request.version ?? 1,
        active: true,
        status: request.status ?? 'Operational',
        startDate: request.startDate ?? null,
        endDate: request.endDate ?? null,
      },
      metadata,
    );

    // collect jurisdiction region ids (may be undefined/null)
    const regionIds = [
      request.jurisdictionLevel1Id ?? null,
      request.jurisdictionLevel2Id ?? null,
      request.jurisdictionLevel3Id ?? null,
      request.jurisdictionLevel4Id ?? null,
    ];

    const saved = await stationRepository.save(stationEntity, resolvedTenantId, regionIds);
    return saved;
  };
}

export const makeCreateStationUseCase = (deps: Deps): CreateStationUseCase => new CreateStationUseCase(deps);

// Runtime exporter for this feature (tuple form to preserve literal keys)
export type BuiltUseCases = readonly [ReturnType<typeof makeCreateStationUseCase>];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeCreateStationUseCase(deps)] as const;
}

export function runtimeUseCases(deps: Deps): ReadonlyArray<BuiltUseCases[number]> {
  return buildUseCases(deps);
}
