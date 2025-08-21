import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PgPushNotificationDevicesRepository } from './pg-push-notification-device-repo';
import { PushNotificationDevice } from '../../domain/entities/push-notification-device';
import { UUID } from '@intterra/shared-domain/value-objects';

// --- Helpers ---
function makeMockDb(): any {
  return {
    selectFrom: vi.fn().mockReturnThis(),
    selectAll: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    execute: vi.fn(),
    executeTakeFirst: vi.fn(),
    executeTakeFirstOrThrow: vi.fn(),

    insertInto: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    returningAll: vi.fn().mockReturnThis(),

    updateTable: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),

    deleteFrom: vi.fn().mockReturnThis(),
  };
}

function makeMockEntity(): any {
  return new PushNotificationDevice(
    {
      userId: new UUID('11111111-1111-1111-1111-111111111111'),
      settingId: new UUID('22222222-2222-2222-2222-222222222222'),
      deviceId: 'device-abc-123',
      plateform: 'web',
      enabled: true,
      registeredAt: new Date('2025-08-21T10:00:00Z'),
    },
    {
      id: new UUID('33333333-3333-3333-3333-333333333333'),
      createdAt: new Date('2025-08-21T10:00:00Z'),
      updatedAt: new Date('2025-08-21T10:00:00Z'),
      createdBy: new UUID('11111111-1111-1111-1111-111111111111'),
      updatedBy: new UUID('11111111-1111-1111-1111-111111111111'),
    },
  );
}

function makeMockDbRow(): any {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    user_id: '11111111-1111-1111-1111-111111111111',
    setting_id: '22222222-2222-2222-2222-222222222222',
    device_id: 'device-abc-123',
    enabled: true,
    registered_at: '2025-08-21T10:00:00.000Z',
    created_at: '2025-08-21T10:00:00.000Z',
    updated_at: '2025-08-21T10:00:00.000Z',
    created_by: '11111111-1111-1111-1111-111111111111',
    updated_by: '11111111-1111-1111-1111-111111111111',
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

  describe('save', () => {
    it('inserts a new device if not exists', async () => {
      mockDb.executeTakeFirst.mockResolvedValueOnce(undefined); // no existing
      mockDb.executeTakeFirstOrThrow.mockResolvedValueOnce(mockRow);

      const result = await repo.save(mockEntity);

      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.push_notification_devices');
      expect(result.attributes.deviceId).toBe('device-abc-123');
    });

    it('updates an existing device if found', async () => {
      mockDb.executeTakeFirst.mockResolvedValueOnce(mockRow); // found existing
      mockDb.executeTakeFirstOrThrow.mockResolvedValueOnce({ ...mockRow, enabled: false });

      const result = await repo.save(mockEntity);

      expect(mockDb.updateTable).toHaveBeenCalledWith('public_users.push_notification_devices');
      expect(result.attributes.enabled).toBe(false);
    });
  });

  describe('findByUserId', () => {
    it('returns devices for a user', async () => {
      mockDb.execute.mockResolvedValueOnce([mockRow]);

      const results = await repo.findByUserId(new UUID(mockRow.user_id));

      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.push_notification_devices');
      expect(results).toHaveLength(1);
      expect(results[0].attributes.deviceId).toBe('device-abc-123');
    });

    it('returns empty array if no devices', async () => {
      mockDb.execute.mockResolvedValueOnce([]);

      const results = await repo.findByUserId(new UUID(mockRow.user_id));

      expect(results).toEqual([]);
    });
  });

  describe('findByDeviceId', () => {
    it('returns a device if found', async () => {
      mockDb.executeTakeFirst.mockResolvedValueOnce(mockRow);

      const result = await repo.findByUserAndDeviceId(
        new UUID('11111111-1111-1111-1111-111111111111'),
        'device-abc-123',
      );

      expect(result).not.toBeNull();
      expect(result?.attributes.deviceId).toBe('device-abc-123');
    });

    it('returns null if not found', async () => {
      mockDb.executeTakeFirst.mockResolvedValueOnce(undefined);

      const result = await repo.findByUserAndDeviceId(
        new UUID('11111111-1111-1111-1111-111111111111'),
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
        new UUID('11111111-1111-1111-1111-111111111111'),
        'device-abc-123',
      );

      expect(mockDb.deleteFrom).toHaveBeenCalledWith('public_users.push_notification_devices');
    });
  });
});
