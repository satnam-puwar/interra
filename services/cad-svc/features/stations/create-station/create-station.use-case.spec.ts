import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { CreateStationUseCase } from './create-station.use-case';
import { makeCreateStationUseCase, type Deps } from './create-station.use-case';
import { createMockStation, createMockStationRepository, tenant1Id, user1Id } from '../../../tests/fixtures';
import { Address } from '@intterra/shared-domain/value-objects/address';
import type { Ctx } from '@intterra/mediator';

describe('CreateStationUseCase', () => {
  let deps: Deps;
  let repo: ReturnType<typeof createMockStationRepository>;
  let useCase: CreateStationUseCase;
  let ctx: Ctx;

  beforeEach(() => {
    repo = createMockStationRepository();
    // repo implements the simple mocked methods (agencyExists, regionExists, stateExists, save)
    // map those to the Deps expected by the use case
    // add a jurisdictionExists alias so tests can use regionExists mock
    // (fixtures provide regionExists; the use case expects jurisdictionRepository.jurisdictionExists)
    // @ts-ignore - test wiring
    repo.jurisdictionExists = repo.regionExists;

    deps = {
      stationRepository: repo,
      agencyRepository: repo as any,
      jurisdictionRepository: repo as any,
      stateRepository: repo as any,
    } as unknown as Deps;
    useCase = makeCreateStationUseCase(deps) as CreateStationUseCase;

    ctx = {
      principal: { userId: user1Id, tenantId: tenant1Id, authenticated: true } as any,
      resolvedTenantId: tenant1Id,
      log: console as any,
      eventLog: { add: vi.fn() } as any,
    } as unknown as Ctx;
  });

  it('saves a station when all referenced ids exist', async () => {
    const station = createMockStation({ identifier: 'T-1' });
    // repository.save should resolve with the station entity
    repo.save.mockResolvedValue(station);

    const request = {
      title: 'My Station',
      agencyId: station.attributes.agencyId,
      identifier: 'T-1',
      version: 1,
    } as any;

    const result = await useCase.handle(ctx, request);

    expect(repo.agencyExists).toHaveBeenCalledWith(request.agencyId, tenant1Id);
    expect(repo.save).toHaveBeenCalled();
    // use-case now returns { station, jurisdictionDetails }
    expect((result as any).station).toBe(station);
  });

  it('throws NotFoundError when agency does not exist', async () => {
    repo.agencyExists.mockResolvedValue(false);
    const request = {
      title: 'My Station',
      agencyId: new UUID(),
      identifier: 'T-2',
      version: 1,
    } as any;

    await expect(useCase.handle(ctx, request)).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('throws NotFoundError when a jurisdiction region does not exist', async () => {
    // first agency exists
    repo.agencyExists.mockResolvedValue(true);
    // simulate missing region
    repo.regionExists.mockResolvedValueOnce(false);

    const request = {
      title: 'My Station',
      agencyId: new UUID(),
      identifier: 'T-3',
      version: 1,
      jurisdictions: [new UUID()],
    } as any;

    await expect(useCase.handle(ctx, request)).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('throws NotFoundError when state lookup does not exist', async () => {
    repo.agencyExists.mockResolvedValue(true);
    repo.regionExists.mockResolvedValue(true);
    repo.stateExists.mockResolvedValue(false);

    const request = {
      title: 'My Station',
      agencyId: new UUID(),
      identifier: 'T-4',
      version: 1,
      address: new Address({ state: new UUID() }),
    } as any;

    await expect(useCase.handle(ctx, request)).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('succeeds when state and country are provided and exist', async () => {
    repo.agencyExists.mockResolvedValue(true);
    repo.regionExists.mockResolvedValue(true);
    repo.stateExists.mockResolvedValue(true);

    const station = createMockStation({ identifier: 'T-STATE-1' });
    repo.save.mockResolvedValue(station);

    const request = {
      title: 'My Station',
      agencyId: station.attributes.agencyId,
      identifier: 'T-STATE-1',
      version: 1,
      address: new Address({ state: new UUID(), country: new UUID() }),
    } as any;

    const result = await useCase.handle(ctx, request);
    expect((result as any).station).toBe(station);
    expect(repo.save).toHaveBeenCalled();
  });

  it('bubbles up repository errors (rejects when a check throws)', async () => {
    // simulate repository throwing an error during existence check
    repo.agencyExists.mockRejectedValueOnce(new Error('db failure'));

    const request = {
      title: 'My Station',
      agencyId: new UUID(),
      identifier: 'T-ERR',
      version: 1,
    } as any;

    await expect(useCase.handle(ctx, request)).rejects.toThrow('db failure');
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('accepts agencyId as a plain string and proceeds', async () => {
    const station = createMockStation({ identifier: 'T-STR' });
    repo.save.mockResolvedValue(station);

    const agencyIdStr = station.attributes.agencyId.attributes.value;
    const request = {
      title: 'My Station',
      agencyId: agencyIdStr,
      identifier: 'T-STR',
      version: 1,
    } as any;

    const result = await useCase.handle(ctx, request);
    // use-case returns wrapper
    expect((result as any).station).toBe(station);
    expect(repo.agencyExists).toHaveBeenCalledWith(request.agencyId, tenant1Id);
    expect(repo.save).toHaveBeenCalled();
  });

  it('accepts mixed jurisdiction id types (UUID objects and string ids)', async () => {
    const station = createMockStation({ identifier: 'T-JMIX' });
    repo.save.mockResolvedValue(station);

    const j1 = new UUID();
    const j2 = new UUID();

    const request = {
      title: 'My Station',
      agencyId: station.attributes.agencyId,
      identifier: 'T-JMIX',
      version: 1,
      jurisdictions: [j1, j2.attributes.value],
    } as any;

    // ensure jurisdictionExists resolves true for both
    repo.regionExists.mockResolvedValue(true);

    const result = await useCase.handle(ctx, request);
    expect((result as any).station).toBe(station);
    // jurisdiction repository should have been invoked for both entries
    expect(repo.regionExists).toHaveBeenCalledTimes(2);
    expect(repo.save).toHaveBeenCalled();
  });

  it('bubbles up when a jurisdiction existence check throws', async () => {
    // simulate a repository error during jurisdictionExists
    repo.agencyExists.mockResolvedValue(true);
    repo.regionExists.mockRejectedValueOnce(new Error('jurisdiction-db-fail'));

    const request = {
      title: 'My Station',
      agencyId: new UUID(),
      identifier: 'T-JERR',
      version: 1,
      jurisdictions: [new UUID()],
    } as any;

    await expect(useCase.handle(ctx, request)).rejects.toThrow('jurisdiction-db-fail');
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('bubbles up when state existence check throws', async () => {
    repo.agencyExists.mockResolvedValue(true);
    repo.regionExists.mockResolvedValue(true);
    // simulate state check throwing
    repo.stateExists.mockRejectedValueOnce(new Error('state-db-fail'));

    const request = {
      title: 'My Station',
      agencyId: new UUID(),
      identifier: 'T-SERR',
      version: 1,
      address: new Address({ state: new UUID() }),
    } as any;

    await expect(useCase.handle(ctx, request)).rejects.toThrow('state-db-fail');
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('includes the missing id in NotFoundError messages', async () => {
    repo.agencyExists.mockResolvedValue(true);
    // make the first jurisdiction check return false
    const missing = new UUID();
    repo.regionExists.mockResolvedValueOnce(false);

    const request = {
      title: 'My Station',
      agencyId: new UUID(),
      identifier: 'T-MSG',
      version: 1,
      jurisdictions: [missing],
    } as any;

    await expect(useCase.handle(ctx, request)).rejects.toThrow(new RegExp(missing.attributes.value));
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('saves station when all optional fields are provided (address, coords, dates, country, jurisdictions)', async () => {
    // prepare repository to report all referenced ids exist
    repo.agencyExists.mockResolvedValue(true);
    repo.regionExists.mockResolvedValue(true);
    repo.stateExists.mockResolvedValue(true);

    const station = createMockStation({
      identifier: 'T-ALL',
      address1: '100 Test Blvd',
      address2: 'Suite 10',
      city: 'Testville',
      postalCode: '12345',
      country: new UUID(),
      latitude: 12.34,
      longitude: 56.78,
      startDate: new Date('2020-01-01T00:00:00Z'),
      endDate: new Date('2020-12-31T23:59:59Z'),
    });

    repo.save.mockResolvedValue(station);

    const j1 = new UUID();
    const j2 = new UUID();

    const request = {
      title: 'Full Station',
      description: 'Full payload',
      agencyId: station.attributes.agencyId,
      identifier: 'T-ALL',
      version: 1,
      address: new Address({
        address1: '100 Test Blvd',
        address2: 'Suite 10',
        city: 'Testville',
        state: new UUID(),
        postalCode: '12345',
        country: new UUID(),
      }),
      jurisdictions: [j1, j2.attributes.value],
      coordinate: { wkid: 4326 as const, coordinate: { lat: 12.34, lon: 56.78 } },
      startDate: new Date('2020-01-01T00:00:00Z'),
      endDate: new Date('2020-12-31T23:59:59Z'),
    } as any;

    const result = await useCase.handle(ctx, request);

    expect(repo.agencyExists).toHaveBeenCalledWith(request.agencyId, ctx.resolvedTenantId);
    // jurisdiction checks should be invoked for both j1 and j2
    expect(repo.regionExists).toHaveBeenCalledTimes(2);
    // stateExists should be called with a UUID instance
    expect(repo.stateExists).toHaveBeenCalled();
    expect(repo.save).toHaveBeenCalled();
    expect((result as any).station).toBe(station);
  });
});
