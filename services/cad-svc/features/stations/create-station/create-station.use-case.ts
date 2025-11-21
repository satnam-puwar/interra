import type { Ctx, Handler, KeyedUseCase } from '@intterra/mediator';
import type { IStationRepository } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';
import type { StationStatus } from '@domain/entities/station.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import type { IAgencyRepository } from '@domain/repositories/agency.repo.interface';
import type { IJurisdictionRepository } from '@src/domain/repositories/jurisdiction.repo.interface';
import type { IStateRepository } from '@domain/repositories/state.repo.interface';
import { NotFoundError } from '@intterra/errors';

export const key = 'station.create' as const;

export type Deps = {
  stationRepository: IStationRepository;
  agencyRepository: IAgencyRepository;
  jurisdictionRepository: IJurisdictionRepository;
  stateRepository: IStateRepository;
};

export type Request = {
  title: string;
  description?: string;
  identifier: string;
  agencyId: UUID;
  version: number;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  jurisdictions?: UUID[];
  status?: string;
  startDate?: Date;
  endDate?: Date;
  latitude?: number;
  longitude?: number;
};

export type Response = { station: Station; jurisdictionDetails: { id: UUID; parentId: UUID | null }[] };

export class CreateStationUseCase implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { stationRepository, agencyRepository, jurisdictionRepository, stateRepository } = this.deps;
    const { principal, resolvedTenantId } = ctx;

    // Build entity metadata with the creating actor
    const metadata: EntityMetadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    };

    // Run existence checks in parallel but keep labels so we can report which
    // related record was not found. Treat `false` or `null` as missing.
    const checks: Array<{ label: string; id: string | undefined; promise: Promise<boolean> }> = [];

    const extractId = (val: unknown): string | undefined => {
      if (val == null) return undefined;
      if (typeof val === 'string') return val;
      const asObj = val as { attributes?: { value?: string } };
      if (asObj.attributes && typeof asObj.attributes.value === 'string') return asObj.attributes.value;
      return undefined;
    };

    checks.push({
      label: 'Agency',
      id: extractId(request.agencyId),
      promise: agencyRepository.agencyExists(request.agencyId, resolvedTenantId),
    });

    const jurisdictionIds = request.jurisdictions ?? [];
    for (const rid of jurisdictionIds) {
      checks.push({
        label: 'Jurisdiction',
        id: extractId(rid),
        promise: jurisdictionRepository.jurisdictionExists(rid, resolvedTenantId),
      });
    }

    let formattedState: UUID | null = null;
    if (request.state !== undefined && request.state !== null) {
      formattedState = new UUID(request.state);
      checks.push({
        label: 'State',
        id: formattedState.attributes.value,
        promise: stateRepository.stateExists(formattedState),
      });
    }

    const promises: Promise<boolean>[] = [];
    for (const c of checks) {
      promises.push(c.promise);
    }
    const settled = await Promise.allSettled(promises);

    for (let i = 0; i < settled.length; i++) {
      const res = settled[i];
      const meta = checks[i];
      if (res.status === 'rejected') {
        // Bubble up repository errors
        throw res.reason;
      }

      const value = res.status === 'fulfilled' ? res.value : null;
      // Consider false or null as missing resource
      if (value === null || value === false) {
        const idPart = meta.id !== undefined && meta.id !== null ? ` with id ${meta.id}` : '';
        throw new NotFoundError(`${meta.label}${idPart} not found`);
      }
    }

    const stationEntity = Station.create(
      {
        title: request.title,
        ...(request.description !== undefined && { description: request.description }),
        identifier: request.identifier,
        agencyId: request.agencyId,
        tenantId: resolvedTenantId,
        jurisdictions: jurisdictionIds,
        ...(request.address1 !== undefined && { address1: request.address1 }),
        ...(request.address2 !== undefined && { address2: request.address2 }),
        ...(request.city !== undefined && { city: request.city }),
        ...(formattedState !== null && { state: formattedState }),
        ...(request.postalCode !== undefined && { postalCode: request.postalCode }),
        ...(request.country !== undefined && { country: new UUID(request.country) }),
        ...(request.latitude !== undefined && { latitude: request.latitude }),
        ...(request.longitude !== undefined && { longitude: request.longitude }),
        ...(request.startDate !== undefined && { startDate: request.startDate }),
        ...(request.endDate !== undefined && { endDate: request.endDate }),
        version: request.version ?? 1,
        active: true,
        status: (request.status ?? 'Operational') as StationStatus,
      },
      metadata,
    );

    const saved = await stationRepository.save(stationEntity);
    // Construct the jurisdiction details
    const jurisdictionDetails = await jurisdictionRepository.getJurisdictionByIds(jurisdictionIds, resolvedTenantId);
    return { station: saved, jurisdictionDetails };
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
