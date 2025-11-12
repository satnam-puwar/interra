import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { CreateStationUseCase } from './create-station.use-case';
import { makeCreateStationUseCase, type Deps } from './create-station.use-case';
import { createMockStation, createMockStationRepository, tenant1Id, user1Id } from '../../../tests/fixtures';
import type { Ctx } from '@intterra/mediator';

describe('CreateStationUseCase', () => {
  let deps: Deps;
  let repo: ReturnType<typeof createMockStationRepository>;
  let useCase: CreateStationUseCase;
  let ctx: Ctx;

  beforeEach(() => {
    repo = createMockStationRepository();
    deps = { stationRepository: repo } as unknown as Deps;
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
    expect(result).toBe(station);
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
      jurisdictionLevel1Id: new UUID(),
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
      state: new UUID().attributes.value,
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
      state: new UUID().attributes.value,
      country: new UUID().attributes.value,
    } as any;

    const result = await useCase.handle(ctx, request);
    expect(result).toBe(station);
    expect(repo.save).toHaveBeenCalled();
  });
});
