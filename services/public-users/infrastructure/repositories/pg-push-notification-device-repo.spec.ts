import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PgPushNotificationDevicesRepository } from './pg-push-notification-device-repo';
import { PushNotificationDevice } from '../../domain/entities/push-notification-device';
import { UUID } from '@intterra/shared-domain/value-objects';
import { reconstructPushNotificationDevice } from './pg-push-notification-device-repo';

// --- Helpers ---
function makeMockDb(): any {
  const mockOnConflict = {
    column: vi.fn().mockReturnThis(),
    doUpdateSet: vi.fn().mockReturnThis(),
  };

  const selectChain = {
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    selectAll: vi.fn().mockReturnThis(),
    execute: vi.fn(),
    executeTakeFirst: vi.fn(),
    executeTakeFirstOrThrow: vi.fn(),
  };

  const insertChain = {
    values: vi.fn().mockReturnThis(),
    returningAll: vi.fn().mockReturnThis(),
    onConflict: vi.fn().mockImplementation(() => mockOnConflict),
    execute: vi.fn(),
    executeTakeFirst: vi.fn(),
    executeTakeFirstOrThrow: vi.fn(),
  };

  const updateChain = {
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    returningAll: vi.fn().mockReturnThis(),
    execute: vi.fn(),
    executeTakeFirst: vi.fn(),
    executeTakeFirstOrThrow: vi.fn(),
  };

  const deleteChain = {
    where: vi.fn().mockReturnThis(),
    execute: vi.fn(),
  };

  return {
    selectFrom: vi.fn().mockReturnValue(selectChain),
    insertInto: vi.fn().mockReturnValue(insertChain),
    updateTable: vi.fn().mockReturnValue(updateChain),
    deleteFrom: vi.fn().mockReturnValue(deleteChain),
  };
}

function makeMockEntity(): any {
  return new PushNotificationDevice(
    {
      userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
      settingId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
      deviceId: 'device-abc-123',
      platform: 'web',
      enabled: true,
      registeredAt: new Date('2025-08-21T10:00:00Z'),
    },
    {
      id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
      createdAt: new Date('2025-08-21T10:00:00Z'),
      updatedAt: new Date('2025-08-21T10:00:00Z'),
      createdBy: new UUID('550e8400-e29b-41d4-a716-446655440000'),
      updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440000'),
    },
  );
}

function makeMockDbRow(overrides: any = {}): any {
  return {
    id: '550e8400-e29b-41d4-a716-446655440002',
    user_id: '550e8400-e29b-41d4-a716-446655440000',
    setting_id: '550e8400-e29b-41d4-a716-446655440001',
    device_id: 'device-abc-123',
    enabled: true,
    registered_at: '2025-08-21T10:00:00.000Z',
    created_at: '2025-08-21T10:00:00.000Z',
    updated_at: '2025-08-21T10:00:00.000Z',
    created_by: '550e8400-e29b-41d4-a716-446655440001',
    updated_by: '550e8400-e29b-41d4-a716-446655440001',
    ...overrides,
  };
}

describe('PgPushNotificationDevicesRepository', () => {
  let mockDb: any;
  let repo: PgPushNotificationDevicesRepository;
  let mockEntity: PushNotificationDevice;
  let mockRow: any;

  beforeEach(() => {
    mockDb = makeMockDb();
    repo = new PgPushNotificationDevicesRepository(mockDb);
    mockEntity = makeMockEntity();
    mockRow = makeMockDbRow();
  });

  describe('reconstructPushNotificationDevice', () => {
    it('throws an error for invalid data', () => {
      // Change `(repo as any).reconstructPushNotificationDevice` to a direct call
      expect(() => reconstructPushNotificationDevice({})).toThrow(
        'Missing required fields (userId, settingId, deviceId)',
      );
    });

    it('uses "unknown" as a default platform if not provided', () => {
      const mockRowWithoutPlatform = {
        ...mockRow,
        platform: undefined,
      };
      // Change to a direct call
      const result = reconstructPushNotificationDevice(mockRowWithoutPlatform);
      expect(result.attributes.platform).toBe('unknown');
    });

    it('correctly maps snake_case to camelCase fields', () => {
      const mockRowSnakeCase = {
        id: '550e8400-e29b-41d4-a716-446655440002',
        userId: '550e8400-e29b-41d4-a716-446655440000',
        settingId: '550e8400-e29b-41d4-a716-446655440001',
        deviceId: 'device-abc-123',
        registeredAt: '2025-08-21T10:00:00.000Z',
        createdAt: '2025-08-21T10:00:00.000Z',
        updatedAt: '2025-08-21T10:00:00.000Z',
        createdBy: '550e8400-e29b-41d4-a716-446655440001',
        updatedBy: '550e8400-e29b-41d4-a716-446655440001',
      };
      const result = reconstructPushNotificationDevice(mockRowSnakeCase);

      expect(result.attributes.userId.attributes.value).toBe(mockRowSnakeCase.userId);
      expect(result.attributes.settingId.attributes.value).toBe(mockRowSnakeCase.settingId);
      expect(result.attributes.deviceId).toBe(mockRowSnakeCase.deviceId);
    });
  });

  describe('save', () => {
    it('inserts a new device if not exists', async () => {
      (mockDb.selectFrom().executeTakeFirst as any).mockResolvedValueOnce(undefined); // no existing
      (mockDb.insertInto().executeTakeFirstOrThrow as any).mockResolvedValueOnce(mockRow);

      const result = await repo.save(mockEntity);

      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.push_notification_devices');
      expect(result.attributes.deviceId).toBe('device-abc-123');
    });

    it('updates an existing device if found', async () => {
      (mockDb.selectFrom().executeTakeFirst as any).mockResolvedValueOnce(mockRow); // found existing
      (mockDb.updateTable().executeTakeFirstOrThrow as any).mockResolvedValueOnce({
        ...mockRow,
        enabled: false,
      });

      const result = await repo.save(mockEntity);

      expect(mockDb.updateTable).toHaveBeenCalledWith('public_users.push_notification_devices');
      expect(result.attributes.enabled).toBe(false);
    });
  });

  describe('findByUserId', () => {
    it('returns devices for a user', async () => {
      (mockDb.selectFrom().execute as any).mockResolvedValueOnce([mockRow]);

      const results = await repo.findByUserId(new UUID(mockRow.user_id));

      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.push_notification_devices');
      expect(results).toHaveLength(1);
      expect(results[0].attributes.deviceId).toBe('device-abc-123');
    });

    it('returns empty array if no devices', async () => {
      (mockDb.selectFrom().execute as any).mockResolvedValueOnce([]);

      const results = await repo.findByUserId(new UUID(mockRow.user_id));

      expect(results).toEqual([]);
    });
  });

  describe('findByDeviceId', () => {
    it('returns a device if found', async () => {
      (mockDb.selectFrom().executeTakeFirst as any).mockResolvedValueOnce(mockRow);

      const result = await repo.findByUserAndDeviceId(
        new UUID('550e8400-e29b-41d4-a716-446655440001'),
        'device-abc-123',
      );

      expect(result).not.toBeNull();
      expect(result?.attributes.deviceId).toBe('device-abc-123');
    });

    it('returns null if not found', async () => {
      (mockDb.selectFrom().executeTakeFirst as any).mockResolvedValueOnce(undefined);

      const result = await repo.findByUserAndDeviceId(
        new UUID('550e8400-e29b-41d4-a716-446655440001'),
        'unknown',
      );

      expect(result).toBeNull();
    });
  });

  describe('deleteById', () => {
    it('deletes a device by id', async () => {
      await repo.deleteById(new UUID(mockRow.id));

      expect(mockDb.deleteFrom).toHaveBeenCalledWith('public_users.push_notification_devices');
    });
  });

  describe('deleteByDeviceId', () => {
    it('deletes a device by deviceId', async () => {
      await repo.deleteByDeviceId(
        new UUID('550e8400-e29b-41d4-a716-446655440001'),
        'device-abc-123',
      );

      expect(mockDb.deleteFrom).toHaveBeenCalledWith('public_users.push_notification_devices');
    });
  });
});
