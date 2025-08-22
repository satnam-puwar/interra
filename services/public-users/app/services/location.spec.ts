import { describe, it, beforeEach, expect, vi } from 'vitest';
import { LocationService } from './location';
import { UUID } from '@intterra/shared-domain/value-objects';

// We'll craft a lightweight fake Location entity shape sufficient for transformLocationToDTO
function makeFakeLocation(overrides: any = {}) {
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
      const arg = repo.save.mock.calls[0][0];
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
      const passed = repo.getByUserId.mock.calls[0][0];
      expect(passed).toBeInstanceOf(UUID);
      expect(passed.attributes.value).toBe(userId.attributes.value);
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
      const passedId = repo.update.mock.calls[0][0];
      expect(passedId).toBeInstanceOf(UUID);
      expect(passedId.attributes.value).toBe(id.attributes.value);
    });
  });

  describe('deleteLocation', () => {
    it('wraps id and returns repo result', async () => {
      repo.delete.mockResolvedValue(true);
      const id = new UUID();
      const result = await service.deleteLocation(id.attributes.value);
      expect(result).toBe(true);
      const passedId = repo.delete.mock.calls[0][0];
      expect(passedId).toBeInstanceOf(UUID);
      expect(passedId.attributes.value).toBe(id.attributes.value);
    });
  });
});
