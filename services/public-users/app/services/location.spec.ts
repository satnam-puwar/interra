import { describe, it, beforeEach, expect, vi } from 'vitest';
import { LocationService } from './location';
import { Location } from '@domain/entities/location';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, BadValueError } from '@intterra/errors';

// Helper to build a real Location entity (ensures we respect domain invariants)
function buildLocation(overrides: Partial<Parameters<typeof Location.create>[0]> = {}): Location {
  const userId = overrides.userId ?? new UUID();
  const attrs = {
    userId,
    name: overrides.name ?? 'Home',
    address: overrides.address ?? '123 St',
    latitude: overrides.latitude ?? 40,
    longitude: overrides.longitude ?? 70,
    radiusMiles: overrides.radiusMiles ?? 5,
    isPrimary: overrides.isPrimary ?? false,
  } as const;
  return Location.create(attrs, userId);
}

describe('LocationService', () => {
  let repo: any;
  let service: LocationService;

  beforeEach(() => {
    repo = {
      save: vi.fn(),
      getById: vi.fn(),
      getByUserId: vi.fn(),
      delete: vi.fn(),
    };
    service = new LocationService(repo);
  });

  describe('createLocation', () => {
    it('saves a new location and returns the saved entity', async () => {
      const loc = buildLocation();
      repo.getByUserId.mockResolvedValue([]); // no duplicates
      repo.save.mockResolvedValue(loc);

      const created = await service.createLocation({
        userId: loc.attributes.userId,
        name: loc.attributes.name,
        address: loc.attributes.address,
        latitude: loc.attributes.latitude,
        longitude: loc.attributes.longitude,
        radiusMiles: loc.attributes.radiusMiles,
        isPrimary: loc.attributes.isPrimary,
      });

      expect(repo.getByUserId).toHaveBeenCalledWith(loc.attributes.userId);
      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(created.attributes.name).toBe(loc.attributes.name);
    });

    it('throws when duplicate name exists for the user', async () => {
      const existing = buildLocation({ name: 'Office' });
      repo.getByUserId.mockResolvedValue([existing]);

      await expect(
        service.createLocation({
          userId: existing.attributes.userId,
          name: 'Office',
          address: 'Addr',
          latitude: 10,
          longitude: 20,
          radiusMiles: 1,
          isPrimary: false,
        }),
      ).rejects.toThrow('Location with the same name already exists');
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('validates basic domain constraints (empty name)', async () => {
      repo.getByUserId.mockResolvedValue([]);
      await expect(
        service.createLocation({
          userId: new UUID(),
          name: ' ',
          address: 'A',
          latitude: 0,
          longitude: 0,
          radiusMiles: 0,
          isPrimary: false,
        }),
      ).rejects.toBeInstanceOf(BadValueError);
    });
  });

  describe('getLocationsByUserId', () => {
    it('returns locations from the repository', async () => {
      const l1 = buildLocation({ name: 'First' });
      const l2 = buildLocation({ name: 'Second' });
      repo.getByUserId.mockResolvedValue([l1, l2]);
      const { userId } = l1.attributes; // maintain reference for call/expect
      const list = await service.getLocationsByUserId(userId);
      expect(repo.getByUserId).toHaveBeenCalledWith(userId);
      expect(list.map(l => l.attributes.name)).toEqual(['First', 'Second']);
    });

    it('returns empty array when repository has none', async () => {
      repo.getByUserId.mockResolvedValue([]);
      const list = await service.getLocationsByUserId(new UUID());
      expect(list).toEqual([]);
    });

    it('propagates repository errors', async () => {
      repo.getByUserId.mockRejectedValue(new Error('boom'));
      await expect(service.getLocationsByUserId(new UUID())).rejects.toThrow('boom');
    });
  });

  describe('updateLocation', () => {
    it('updates name, geometry and primary flag then saves', async () => {
      const original = buildLocation({ name: 'Office', isPrimary: false });
      repo.getById.mockResolvedValue(original);
      repo.save.mockResolvedValue(original); // service uses save for persistence

      const updated = await service.updateLocation(original.id, {
        name: 'HQ',
        address: '456 Ave',
        latitude: 45,
        longitude: 90,
        radiusMiles: 10,
        isPrimary: true,
      });

      expect(repo.getById).toHaveBeenCalledWith(original.id);
      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(updated.attributes).toMatchObject({
        name: 'HQ',
        address: '456 Ave',
        latitude: 45,
        longitude: 90,
        radiusMiles: 10,
        isPrimary: true,
      });
    });

    it('throws NotFoundError when location does not exist', async () => {
      repo.getById.mockResolvedValue(null);
      await expect(service.updateLocation(new UUID(), { name: 'Missing' })).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });
  });

  describe('deleteLocation', () => {
    it('delegates to repository and returns boolean result', async () => {
      repo.delete.mockResolvedValue(true);
      const id = new UUID();
      const result = await service.deleteLocation(id);
      expect(repo.delete).toHaveBeenCalledWith(id);
      expect(result).toBe(true);
    });

    it('propagates repository errors', async () => {
      repo.delete.mockRejectedValue(new Error('delete failed'));
      await expect(service.deleteLocation(new UUID())).rejects.toThrow('delete failed');
    });
  });
});
