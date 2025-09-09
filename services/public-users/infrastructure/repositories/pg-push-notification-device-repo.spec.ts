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
  return new PushNotificationDevice({
    userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
    settingId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
    deviceId: 'device-abc-123',
    platform: 'web',
    enabled: true,
    registeredAt: new Date('2025-08-21T10:00:00Z'),
  });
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
    it('throws an error for completely invalid data', () => {
      expect(() => reconstructPushNotificationDevice({})).toThrow(
        'Missing required fields (id, userId, settingId, deviceId)',
      );
    });

    it('throws an error if audit fields are missing', () => {
      const rowMissingAudit = { ...mockRow, createdAt: undefined, created_at: undefined };
      expect(() => reconstructPushNotificationDevice(rowMissingAudit)).toThrow(
        'Missing audit fields (createdAt, updatedAt, registeredAt, createdBy, updatedBy)',
      );
    });

    it('uses "unknown" as default platform if not provided', () => {
      const rowWithoutPlatform = { ...mockRow, platform: undefined };
      const result = reconstructPushNotificationDevice(rowWithoutPlatform);
      expect(result.attributes.platform).toBe('unknown');
    });

    it('correctly maps camelCase fields', () => {
      const rowCamelCase = {
        id: '9d8f5715-2e7c-4e64-8e34-35f510c12e55',
        userId: '9d8f5715-2e7c-4e64-8e34-35f510c12e66',
        settingId: '9d8f5715-2e7c-4e64-8e34-35f510c12e77',
        deviceId: 'device-abc-123',
        platform: 'ios',
        enabled: true,
        registeredAt: '2025-08-21T10:00:00.000Z',
        createdAt: '2025-08-21T10:00:00.000Z',
        updatedAt: '2025-08-21T10:00:00.000Z',
        createdBy: '550e8400-e29b-41d4-a716-446655440001',
        updatedBy: '550e8400-e29b-41d4-a716-446655440001',
      };
      const result = reconstructPushNotificationDevice(rowCamelCase);
      expect(result.attributes.userId.attributes.value).toBe(rowCamelCase.userId);
      expect(result.attributes.settingId.attributes.value).toBe(rowCamelCase.settingId);
      expect(result.attributes.deviceId).toBe(rowCamelCase.deviceId);
      expect(result.attributes.platform).toBe(rowCamelCase.platform);
    });

    it('correctly maps snake_case fields', () => {
      const rowSnakeCase = {
        id: '550e8400-e29b-41d4-a716-446655440010',
        user_id: '550e8400-e29b-41d4-a716-446655440011',
        setting_id: '550e8400-e29b-41d4-a716-446655440012',
        device_id: 'device-snake-456',
        registered_at: '2025-08-21T10:00:00.000Z',
        created_at: '2025-08-21T10:00:00.000Z',
        updated_at: '2025-08-21T10:00:00.000Z',
        created_by: '550e8400-e29b-41d4-a716-446655440013',
        updated_by: '550e8400-e29b-41d4-a716-446655440014',
        enabled: false,
      };

      const result = reconstructPushNotificationDevice(rowSnakeCase);

      expect(result.attributes.userId.attributes.value).toBe(rowSnakeCase.user_id);
      expect(result.attributes.settingId.attributes.value).toBe(rowSnakeCase.setting_id);
      expect(result.attributes.deviceId).toBe(rowSnakeCase.device_id);
      expect(result.attributes.enabled).toBe(false);
    });

    it('throws an error if date fields are invalid', () => {
      const rowWithInvalidDates = { ...mockRow, registeredAt: 'invalid-date' };
      expect(() => reconstructPushNotificationDevice(rowWithInvalidDates)).toThrow(
        'Invalid date values in push_notification_devices row',
      );
    });
  });

  describe('save', () => {
    it('inserts a new device if not exists', async () => {
      (mockDb.selectFrom().executeTakeFirst as any).mockResolvedValueOnce(undefined); // no existing
      // Ensure all required audit fields are present in the returned row
      const insertedRow = {
        ...mockRow,
        registered_at: mockRow.registered_at,
        created_at: mockRow.created_at,
        updated_at: mockRow.updated_at,
        created_by: mockRow.created_by,
        updated_by: mockRow.updated_by,
      };
      (mockDb.insertInto().executeTakeFirstOrThrow as any).mockResolvedValueOnce(insertedRow);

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
