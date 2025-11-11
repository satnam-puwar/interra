import type { Ctx, Handler, KeyedUseCase } from '@intterra/mediator';
import type { IStationRepository, CreateStationData } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';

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
    const stationEntity = Station.create(
      {
        title: request.title,
        description: request.description ?? null,
        identifier: request.identifier ?? null,
        agencyId: request.agencyId,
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

    const saved = await stationRepository.save(stationEntity, resolvedTenantId);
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
