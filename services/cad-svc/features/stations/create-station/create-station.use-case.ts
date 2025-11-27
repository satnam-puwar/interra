import type { Ctx as MediatorCtx, Handler, KeyedUseCase } from '@intterra/mediator';
import type { IStationRepository } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';
import type { StationStatus } from '@domain/entities/station.entity';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Coordinate } from '@intterra/shared-domain/value-objects';
import type { Address } from '@intterra/shared-domain/value-objects/address';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import type { IAgencyRepository } from '@domain/repositories/agency.repo.interface';
import type { IJurisdictionRepository } from '@src/domain/repositories/jurisdiction.repo.interface';
import type { IStateRepository } from '@domain/repositories/state.repo.interface';
import { NotFoundError } from '@intterra/errors';

export const key = 'station.create' as const;

// Re-export the concrete context type used by this use case so feature
// aggregators can reference a single source of truth for `Ctx`.
export type Ctx = MediatorCtx;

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
  address?: Address;
  jurisdictions?: UUID[];
  status?: StationStatus;
  startDate?: Date;
  endDate?: Date;
  coordinate?: Coordinate;
};

export type Response = { station: Station; jurisdictionDetails: { id: UUID; parentId: UUID | null }[] };

export class CreateStationUseCase implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { stationRepository, jurisdictionRepository } = this.deps;
    const { principal, resolvedTenantId } = ctx;

    // Build entity metadata with the creating actor
    const metadata: EntityMetadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    };

    // Validate related resources exist
    await this.validateRelatedResources(request, resolvedTenantId);

    // Prepare jurisdiction IDs array
    const jurisdictionIds: UUID[] = request.jurisdictions ?? [];

    // Format state ID if provided
    let formattedState: UUID | null = null;
    if (request.address?.attributes.state) {
      formattedState = request.address.attributes.state;
    }

    const stationEntity = Station.create(
      {
        title: request.title,
        ...(request.description !== undefined && { description: request.description }),
        identifier: request.identifier,
        agencyId: request.agencyId,
        tenantId: resolvedTenantId,
        jurisdictions: jurisdictionIds,
        ...(request.address?.attributes.address1 !== undefined && {
          address1: request.address.attributes.address1,
        }),
        ...(request.address?.attributes.address2 !== undefined && {
          address2: request.address.attributes.address2,
        }),
        ...(request.address?.attributes.city !== undefined && { city: request.address.attributes.city }),
        ...(formattedState !== null && { state: formattedState }),
        ...(request.address?.attributes.postalCode !== undefined && {
          postalCode: request.address.attributes.postalCode,
        }),
        ...(request.address?.attributes.country !== undefined && {
          country: request.address.attributes.country,
        }),
        ...(request.coordinate !== undefined && {
          latitude: request.coordinate.lat,
          longitude: request.coordinate.lon,
        }),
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
    const jurisdictionEntities = await jurisdictionRepository.getJurisdictionByIds(jurisdictionIds, resolvedTenantId);
    const jurisdictionDetails = jurisdictionEntities.map(j => ({ id: j.id, parentId: j.attributes.parentId ?? null }));
    return { station: saved, jurisdictionDetails };
  };

  private async validateRelatedResources(request: Request, tenantId: UUID): Promise<void> {
    const { agencyRepository, stateRepository, jurisdictionRepository } = this.deps;
    type Validation = { name: string; id: UUID; check: () => Promise<boolean> };
    const validations: Validation[] = [
      {
        name: 'Agency',
        id: request.agencyId,
        check: async () => await agencyRepository.agencyExists(request.agencyId, tenantId),
      },
    ];

    const stateId = request.address?.attributes.state;
    if (stateId) {
      validations.push({
        name: 'State',
        id: stateId,
        check: async () => await stateRepository.stateExists(stateId),
      });
    }

    if ((request.jurisdictions?.length ?? 0) > 0) {
      for (const jurisdictionId of request.jurisdictions!) {
        validations.push({
          name: 'Jurisdiction',
          id: jurisdictionId,
          check: async () => await jurisdictionRepository.jurisdictionExists(jurisdictionId, tenantId),
        });
      }
    }

    const results = await Promise.allSettled(validations.map(async v => await v.check()));
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      const validation = validations[i];
      if (result.status === 'rejected') throw result.reason;
      if (!result.value) {
        throw new NotFoundError(`${validation.name} with id ${validation.id.attributes.value} not found`);
      }
    }
  }
}

export const makeCreateStationUseCase = (deps: Deps): CreateStationUseCase => new CreateStationUseCase(deps);
