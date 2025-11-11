import type { Ctx, Handler, KeyedUseCase } from '@intterra/shared-domain/mediator';
import type { IStationRepository, CreateStationData, StationData } from '@domain/repositories/station.repo.interface';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export const key = 'station.create' as const;

export type Deps = {
  stationRepository: IStationRepository;
};

export type Request = CreateStationData;

export type Response = StationData;

export class CreateStationUseCase implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { stationRepository } = this.deps;
    const { principal, resolvedTenantId } = ctx as unknown as { principal: Principal; resolvedTenantId: UUID };
    console.log('body', request);

    const created = await stationRepository.createStation(request, resolvedTenantId, principal.userId);
    return created;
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
