import { describe, it, beforeEach, expect, vi } from 'vitest';
import { LocationService } from './location';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

// We'll craft a lightweight fake Location entity shape sufficient for transformLocationToDTO
function makeFakeLocation(overrides: any = {}): any {
  const userId = new UUID();
  const id = new UUID();
  const base = {
    id: { attributes: { value: id.attributes.value } },
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: userId,
    updatedBy: userId,
    attributes: {
      userId,
      name: 'Home',
      address: null,
      latitude: 40,
      longitude: null,
      radiusMiles: null,
      isPrimary: true,
      isActive: true,
    },
  };
  return Object.assign(base, overrides);
}

describe('LocationService', () => {
  let repo: any;
  let service: LocationService;
  beforeEach(() => {
    repo = {
      save: vi.fn(),
      getByUserId: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    service = new LocationService(repo);
  });

  describe('save', () => {
    it('persists via repository and returns DTO with transformed fields', async () => {
      const fakeLoc = makeFakeLocation();
      repo.save.mockResolvedValue(fakeLoc);
      const userIdVO = fakeLoc.attributes.userId;

      const dto = await service.save({
        userId: userIdVO,
        name: 'Home',
        address: null,
        latitude: 40,
        longitude: null,
        radiusMiles: null,
        isPrimary: true,
      } as any);

      expect(repo.save).toHaveBeenCalledTimes(1);
      const [[arg]] = repo.save.mock.calls;
      expect(arg.userId.attributes.value).toBe(userIdVO.attributes.value); // UUID wrapped again
      expect(dto).toMatchObject({
        id: fakeLoc.id.attributes.value,
        attributes: {
          userId: userIdVO.attributes.value,
          name: 'Home',
          latitude: 40,
          isPrimary: true,
        },
      });
    });
  });

  describe('getByUserId', () => {
    it('delegates to repo.getByUserId with UUID', async () => {
      const userId = new UUID();
      repo.getByUserId.mockResolvedValue([]);
      await service.getByUserId(userId.attributes.value);
      expect(repo.getByUserId).toHaveBeenCalled();
      const [[passed]] = repo.getByUserId.mock.calls;
      expect(passed).toBeInstanceOf(UUID);
      expect(passed.attributes.value).toBe(userId.attributes.value);
    });
    it('maps non-empty repo results into DTOs', async () => {
      const fake1 = makeFakeLocation();
      const fake2 = makeFakeLocation({ attributes: { name: 'Office' } });
      repo.getByUserId.mockResolvedValue([fake1, fake2]);

      const list = await service.getByUserId(fake1.attributes.userId.attributes.value);
      expect(list).toHaveLength(2);
      expect(list[1].attributes.name).toBe('Office');
    });

    it('propagates errors from repo', async () => {
      repo.getByUserId.mockRejectedValue(new Error('query failed'));
      await expect(service.getByUserId(new UUID().attributes.value)).rejects.toThrow(
        'query failed',
      );
    });
  });

  describe('updateLocation', () => {
    it('wraps id and forwards updates', async () => {
      const stored = makeFakeLocation({
        attributes: { ...makeFakeLocation().attributes, name: 'Office' },
      });
      repo.update.mockResolvedValue(stored);
      const id = new UUID();
      await service.updateLocation(id.attributes.value, { name: 'Office' } as any);
      expect(repo.update).toHaveBeenCalled();
      const [[passedId]] = repo.update.mock.calls;
      expect(passedId).toBeInstanceOf(UUID);
      expect(passedId.attributes.value).toBe(id.attributes.value);
    });
    it('propagates NotFoundError', async () => {
      repo.update.mockRejectedValue(new NotFoundError('not found'));
      await expect(service.updateLocation(new UUID().attributes.value, {})).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });
  });

  describe('deleteLocation', () => {
    it('wraps id and returns repo result', async () => {
      repo.delete.mockResolvedValue(true);
      const id = new UUID();
      const result = await service.deleteLocation(id.attributes.value);
      expect(result).toBe(true);
      const [[passedId]] = repo.delete.mock.calls;
      expect(passedId).toBeInstanceOf(UUID);
      expect(passedId.attributes.value).toBe(id.attributes.value);
    });
    it('returns false if repo returns false', async () => {
      repo.delete.mockResolvedValue(false);
      const result = await service.deleteLocation(new UUID().attributes.value);
      expect(result).toBe(false);
    });

    it('propagates errors from repo', async () => {
      repo.delete.mockRejectedValue(new Error('delete failed'));
      await expect(service.deleteLocation(new UUID().attributes.value)).rejects.toThrow(
        'delete failed',
      );
    });
  });
});
