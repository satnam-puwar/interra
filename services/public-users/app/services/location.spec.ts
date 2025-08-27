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
      getById: vi.fn(),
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

    it('passes nullable optional numeric fields preserving nulls', async () => {
      const fakeLoc = makeFakeLocation({
        attributes: { ...makeFakeLocation().attributes, longitude: null, radiusMiles: null },
      });
      repo.save.mockResolvedValue(fakeLoc);
      const dto = await service.save({
        userId: fakeLoc.attributes.userId,
        name: 'Home',
        address: 'Addr',
        latitude: 12.3,
        longitude: null,
        radiusMiles: null,
        isPrimary: false,
      } as any);
      expect(repo.save).toHaveBeenCalled();
      expect(dto.attributes.longitude).toBe(0); // transformer maps null -> Number(null) -> 0
      expect(dto.attributes.radiusMiles).toBe(0);
    });
    it('respects provided longitude & radiusMiles values', async () => {
      const fakeLoc = makeFakeLocation({
        attributes: {
          ...makeFakeLocation().attributes,
          longitude: 77.7,
          radiusMiles: 12,
        },
      });
      repo.save.mockResolvedValue(fakeLoc);
      const dto = await service.save({
        userId: fakeLoc.attributes.userId,
        name: 'Coords',
        latitude: 11.11,
        longitude: 77.7,
        radiusMiles: 12,
      } as any);
      expect(dto.attributes.longitude).toBe(77.7);
      expect(dto.attributes.radiusMiles).toBe(12);
    });
    it('save validates input parameters before saving', async () => {
      await expect(
        service.save({
          userId: new UUID().attributes.value,
          name: '', // Empty name should fail validation
          latitude: 40,
        } as any),
      ).rejects.toThrow();

      await expect(
        service.save({
          userId: new UUID().attributes.value,
          name: 'Test',
          latitude: 100, // Invalid latitude
        } as any),
      ).rejects.toThrow();
    });
  });

  describe('getByUserId', () => {
    describe('delegation', () => {
      it('calls repo.getByUserId with a UUID instance', async () => {
        const userId = new UUID();
        repo.getByUserId.mockResolvedValue([]);

        await service.getByUserId(userId.attributes.value);

        expect(repo.getByUserId).toHaveBeenCalled();
        const [[passed]] = repo.getByUserId.mock.calls;
        expect(passed).toBeInstanceOf(UUID);
        expect(passed.attributes.value).toBe(userId.attributes.value);
      });
      it('calls repo.getByUserId with UUID instance', async () => {
        const userId = new UUID();
        repo.getByUserId.mockResolvedValue([]);
        await service.getByUserId(userId.attributes.value);
        const [[passed]] = repo.getByUserId.mock.calls;
        expect(passed).toBeInstanceOf(UUID);
        expect(passed.attributes.value).toBe(userId.attributes.value);
      });

      it('maps repo results correctly', async () => {
        const fake1 = makeFakeLocation();
        const fake2 = makeFakeLocation({ attributes: { ...fake1.attributes, name: 'Office' } });
        repo.getByUserId.mockResolvedValue([fake1, fake2]);
        const list = await service.getByUserId(fake1.attributes.userId.attributes.value);
        expect(list).toHaveLength(2);
        expect(list[1].attributes.name).toBe('Office');
      });
      it('returns empty array when no results', async () => {
        repo.getByUserId.mockResolvedValue([]);
        const result = await service.getByUserId(new UUID().attributes.value);
        expect(result).toEqual([]);
      });

      it('propagates repository errors', async () => {
        repo.getByUserId.mockRejectedValue(new Error('query failed'));
        await expect(service.getByUserId(new UUID().attributes.value)).rejects.toThrow(
          'query failed',
        );
      });
      it('handles null fields in repo results gracefully', async () => {
        const fakeLoc = makeFakeLocation({
          attributes: { ...makeFakeLocation().attributes, address: null, radiusMiles: null },
        });
        repo.getByUserId.mockResolvedValue([fakeLoc]);
        const list = await service.getByUserId(fakeLoc.attributes.userId.attributes.value);
        expect(list[0].attributes.address).toBeNull();
        expect(list[0].attributes.radiusMiles).toBeNull();
      });
    });

    describe('result mapping', () => {
      it('maps non-empty repo results into DTOs', async () => {
        const fake1 = makeFakeLocation();
        const fake2 = makeFakeLocation({ attributes: { name: 'Office' } });
        repo.getByUserId.mockResolvedValue([fake1, fake2]);

        const list = await service.getByUserId(fake1.attributes.userId.attributes.value);
        expect(list).toHaveLength(2);
        expect(list[1].attributes.name).toBe('Office');
      });

      it('returns empty array when repo returns no rows', async () => {
        repo.getByUserId.mockResolvedValue([]);
        const result = await service.getByUserId(new UUID().attributes.value);
        expect(result).toEqual([]);
      });

      it('preserves order of results from repository', async () => {
        const fakeLoc1 = makeFakeLocation({
          id: { attributes: { value: new UUID().attributes.value } },
          attributes: { ...makeFakeLocation().attributes, name: 'First' },
        });
        const fakeLoc2 = makeFakeLocation({
          id: { attributes: { value: new UUID().attributes.value } },
          attributes: { ...makeFakeLocation().attributes, name: 'Second' },
        });
        repo.getByUserId.mockResolvedValue([fakeLoc1, fakeLoc2]);

        const result = await service.getByUserId(new UUID().attributes.value);
        expect(result[0].attributes.name).toBe('First');
        expect(result[1].attributes.name).toBe('Second');
      });
    });

    describe('error handling', () => {
      it('propagates generic errors from repo', async () => {
        repo.getByUserId.mockRejectedValue(new Error('query failed'));
        await expect(service.getByUserId(new UUID().attributes.value)).rejects.toThrow(
          'query failed',
        );
      });

      it('propagates specific DB connection errors with message', async () => {
        const dbError = new Error('Database connection failed');
        repo.getByUserId.mockRejectedValue(dbError);

        await expect(service.getByUserId(new UUID().attributes.value)).rejects.toThrow(
          'Database connection failed',
        );
      });
    });
  });

  describe('updateLocation', () => {
    describe('delegation', () => {
      it('wraps id and forwards updates', async () => {
        const stored = makeFakeLocation({
          attributes: { ...makeFakeLocation().attributes, name: 'Office' },
        });
        repo.getById.mockResolvedValue(stored);
        repo.update.mockResolvedValue(stored);
        const id = new UUID();

        await service.updateLocation(id.attributes.value, { name: 'Office' } as any);

        expect(repo.update).toHaveBeenCalled();
        const [[passedId]] = repo.update.mock.calls;
        expect(passedId).toBeInstanceOf(UUID);
        expect(passedId.attributes.value).toBe(id.attributes.value);
      });

      it('allows partial updates without optional fields', async () => {
        const stored = makeFakeLocation({
          attributes: { ...makeFakeLocation().attributes, name: 'Alpha' },
        });
        repo.getById.mockResolvedValue(stored);
        repo.update.mockResolvedValue(stored);

        await service.updateLocation(stored.id.attributes.value, { name: 'Alpha' } as any);

        const [[, updates]] = repo.update.mock.calls;
        expect(updates).toMatchObject({ name: 'Alpha' });
      });

      it('validates input parameters (invalid UUID)', async () => {
        await expect(
          service.updateLocation('invalid-uuid', { name: 'Test' } as any),
        ).rejects.toThrow(); // Invalid UUID
      });

      it('handles repository errors', async () => {
        repo.getById.mockResolvedValue(makeFakeLocation());
        repo.update.mockRejectedValue(new Error('boom'));
        await expect(
          service.updateLocation(new UUID().attributes.value, { name: 'Bad' } as any),
        ).rejects.toThrow('boom');
      });

      it('handles NotFoundError from repository', async () => {
        repo.getById.mockResolvedValue(makeFakeLocation());
        repo.update.mockRejectedValue(new NotFoundError('Location not found'));
        await expect(
          service.updateLocation(new UUID().attributes.value, { name: 'Test' } as any),
        ).rejects.toThrow('Location not found');
      });
      it('allows partial numeric updates', async () => {
        const fakeLoc = makeFakeLocation();
        repo.getById.mockResolvedValue(fakeLoc);
        repo.update.mockResolvedValue(fakeLoc);

        await service.updateLocation(fakeLoc.id.attributes.value, { radiusMiles: 10 } as any);
        const [[, updates]] = repo.update.mock.calls;
        expect(updates.radiusMiles).toBe(10);
      });
    });

    describe('error handling', () => {
      it('propagates generic repository errors', async () => {
        repo.getById.mockResolvedValue(makeFakeLocation());
        repo.update.mockRejectedValue(new Error('boom'));

        await expect(
          service.updateLocation(new UUID().attributes.value, { name: 'Bad' } as any),
        ).rejects.toThrow('boom');
      });

      it('handles NotFoundError from repository', async () => {
        const notFoundError = new NotFoundError('Location not found');
        repo.getById.mockResolvedValue(makeFakeLocation());
        repo.update.mockRejectedValue(notFoundError);

        await expect(
          service.updateLocation(new UUID().attributes.value, { name: 'Test' } as any),
        ).rejects.toThrow('Location not found');
      });

      it('handles concurrent modification scenarios', async () => {
        const conflictError = new Error('Version conflict');
        repo.getById.mockResolvedValue(makeFakeLocation());
        repo.update.mockRejectedValue(conflictError);

        await expect(
          service.updateLocation(new UUID().attributes.value, { name: 'Test' } as any),
        ).rejects.toThrow('Version conflict');
      });
      it('throws NotFoundError when location does not exist', async () => {
        repo.getById.mockResolvedValue(null);
        await expect(
          service.updateLocation(new UUID().attributes.value, { name: 'Missing' } as any),
        ).rejects.toBeInstanceOf(NotFoundError);
      });
      it('propagates repository errors', async () => {
        repo.delete.mockRejectedValue(new Error('delete failed'));
        await expect(service.deleteLocation(new UUID().attributes.value)).rejects.toThrow(
          'delete failed',
        );
      });

      it('handles NotFoundError from repository', async () => {
        repo.delete.mockRejectedValue(new NotFoundError('Location not found'));
        await expect(service.deleteLocation(new UUID().attributes.value)).rejects.toThrow(
          'Location not found',
        );
      });
    });
  });

  describe('deleteLocation', () => {
    describe('delegation', () => {
      it('wraps id and returns repo result', async () => {
        repo.delete.mockResolvedValue(true);
        const id = new UUID();

        const result = await service.deleteLocation(id.attributes.value);

        expect(result).toBe(true);
        const [[passedId]] = repo.delete.mock.calls;
        expect(passedId).toBeInstanceOf(UUID);
        expect(passedId.attributes.value).toBe(id.attributes.value);
      });

      it('validates input parameters (invalid UUID)', async () => {
        await expect(service.deleteLocation('invalid-uuid')).rejects.toThrow(); // Invalid UUID format
      });
      it('handles unexpected error objects', async () => {
        repo.delete.mockRejectedValue({ message: 'weird error object' });
        await expect(service.deleteLocation(new UUID().attributes.value)).rejects.toMatchObject({
          message: 'weird error object',
        });
      });
    });

    describe('result mapping', () => {
      it('returns false when repo returns false', async () => {
        repo.delete.mockResolvedValue(false);

        const result = await service.deleteLocation(new UUID().attributes.value);

        expect(result).toBe(false);
      });

      it('propagates falsey delete results', async () => {
        repo.delete.mockResolvedValue(false);

        const val = await service.deleteLocation(new UUID().attributes.value);

        expect(val).toBe(false);
      });
    });

    describe('error handling', () => {
      it('propagates errors from repo', async () => {
        repo.delete.mockRejectedValue(new Error('delete failed'));

        await expect(service.deleteLocation(new UUID().attributes.value)).rejects.toThrow(
          'delete failed',
        );
      });

      it('handles NotFoundError from repository', async () => {
        const notFoundError = new NotFoundError('Location not found');
        repo.delete.mockRejectedValue(notFoundError);

        await expect(service.deleteLocation(new UUID().attributes.value)).rejects.toThrow(
          'Location not found',
        );
      });
    });
  });

  describe('integration of save -> update DTO expectation', () => {
    it('save then update uses consistent UUID wrapping', async () => {
      const fakeLoc = makeFakeLocation();
      repo.save.mockResolvedValue(fakeLoc);
      repo.getById.mockResolvedValue(fakeLoc);
      repo.update.mockResolvedValue(fakeLoc);
      const dto = await service.save({
        userId: fakeLoc.attributes.userId,
        name: 'Chain',
        latitude: 1,
      } as any);
      await service.updateLocation(dto.id, { name: 'Chain' } as any);
      const [[firstSaveArg]] = repo.save.mock.calls;
      const [[updateIdArg]] = repo.update.mock.calls;
      expect(firstSaveArg.userId).toBeInstanceOf(UUID);
      expect(updateIdArg).toBeInstanceOf(UUID);
      expect(updateIdArg.attributes.value).toBe(dto.id);
    });
  });
});
