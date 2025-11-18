import type { Ctx, Handler, KeyedUseCase } from '@intterra/mediator';
import type { IStationRepository } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import { NotFoundError } from '@intterra/errors';

export const key = 'station.create' as const;

export type Deps = {
  stationRepository: IStationRepository;
};

export type Request = {
  title: string;
  description?: string;
  identifier?: string;
  agencyId: UUID;
  version: number;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  jurisdictionLevel1Id?: UUID;
  jurisdictionLevel2Id?: UUID;
  jurisdictionLevel3Id?: UUID;
  jurisdictionLevel4Id?: UUID;
  status?: string;
  startDate?: Date;
  endDate?: Date;
  latitude?: number;
  longitude?: number;
};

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
    };

    // Create domain entity from request DTO
    // Validate referenced ids before creating entity
    const { jurisdictionLevel1Id, jurisdictionLevel2Id, jurisdictionLevel3Id, jurisdictionLevel4Id } = request;

    const recordsExistsChecks = [];
    recordsExistsChecks.push(stationRepository.agencyExists(request.agencyId, resolvedTenantId));
    const jurisdictions = [jurisdictionLevel1Id, jurisdictionLevel2Id, jurisdictionLevel3Id, jurisdictionLevel4Id];
    for (const rid of jurisdictions) {
      if (rid != null) {
        recordsExistsChecks.push(stationRepository.regionExists(rid, resolvedTenantId));
      }
    }
    recordsExistsChecks.push(stationRepository.stateExists(formattedState));

    const results = await Promise.allSettled(recordsExistsChecks);

    if (results[0].status !== 'fulfilled' || results[0].value === null)
      throw new NotFoundError(`Agency not found: ${request.agencyId.attributes.value}`);

    if (jurisdictionLevel1Id !== undefined && (results[1].status !== 'fulfilled' || results[1].value === null))
      throw new NotFoundError(`Region not found: ${jurisdictionLevel1Id.attributes.value}`);
    if (jurisdictionLevel2Id !== undefined && (results[2].status !== 'fulfilled' || results[2].value === null))
      throw new NotFoundError(`Region not found: ${jurisdictionLevel2Id.attributes.value}`);
    if (jurisdictionLevel3Id !== undefined && (results[3].status !== 'fulfilled' || results[3].value === null))
      throw new NotFoundError(`Region not found: ${jurisdictionLevel3Id.attributes.value}`);
    if (jurisdictionLevel4Id !== undefined && (results[4].status !== 'fulfilled' || results[4].value === null))
      throw new NotFoundError(`Region not found: ${jurisdictionLevel4Id.attributes.value}`);

    // validate state and country lookups if provided (request.state/country are strings)
    const formattedState =
      typeof request.state === 'string' && request.state.trim() !== '' ? new UUID(request.state) : null;
    if (formattedState != null) {
      if (
        results[recordsExistsChecks.length - 1].status !== 'fulfilled' ||
        results[recordsExistsChecks.length - 1].value === null
      )
        throw new NotFoundError(`State not found: ${formattedState.attributes.value}`);
    }

    const stationEntity = Station.create(
      {
        title: request.title,
        description: request.description ?? null,
        identifier: request.identifier ?? null,
        agencyId: request.agencyId,
        tenantId: resolvedTenantId,
        jurisdictionLevel1Id: request.jurisdictionLevel1Id ?? null,
        jurisdictionLevel2Id: request.jurisdictionLevel2Id ?? null,
        jurisdictionLevel3Id: request.jurisdictionLevel3Id ?? null,
        jurisdictionLevel4Id: request.jurisdictionLevel4Id ?? null,
        address1: request.address1 ?? null,
        address2: request.address2 ?? null,
        city: request.city ?? null,
        state: formattedState,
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

    const saved = await stationRepository.save(stationEntity, regionIds);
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
