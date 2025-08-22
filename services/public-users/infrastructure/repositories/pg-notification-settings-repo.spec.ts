import { describe, it, expect, beforeEach, vi, type MockedFunction } from 'vitest';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import { PgNotificationSettingsRepository } from './pg-notification-settings-repo';
import { NotificationSetting } from '@domain/entities/notification-setting';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { PushNotificationDevice } from '@domain/entities/push-notification-device';

// --- Mock Kysely query builder interface ---
interface MockQueryBuilder {
  insertInto: MockedFunction<any>;
  values: MockedFunction<any>;
  returningAll: MockedFunction<any>;
  executeTakeFirstOrThrow: MockedFunction<any>;
  selectFrom: MockedFunction<any>;
  selectAll: MockedFunction<any>;
  select: MockedFunction<any>; // <-- add this
  where: MockedFunction<any>;
  orderBy: MockedFunction<any>;
  executeTakeFirst: MockedFunction<any>;
  updateTable: MockedFunction<any>;
  set: MockedFunction<any>;
  execute: MockedFunction<any>;
  deleteFrom: MockedFunction<any>;
  leftJoin?: MockedFunction<any>;
  onConflict?: MockedFunction<any>;
  offset: MockedFunction<any>;
  limit: MockedFunction<any>;
}

describe('PgNotificationSettingsRepository', () => {
  let mockDb: Kysely<PublicUsersDB>;
  let mockQueryBuilder: MockQueryBuilder;
  let repo: PgNotificationSettingsRepository;

  const mockUuidValue = '550e8400-e29b-41d4-a716-446655440000';
  const mockUuid = new UUID(mockUuidValue);
  const mockDate = new Date('2025-06-01T10:00:00.000Z');

  const mockSetting = new NotificationSetting(
    {
      userId: mockUuid,
      methodId: mockUuid,
      triggerId: mockUuid,
      devices: [] as PushNotificationDevice[],
      enabled: true,
    },
    {
      id: mockUuid,
      createdAt: mockDate,
      updatedAt: mockDate,
      createdBy: mockUuid,
      updatedBy: mockUuid,
    },
  );

  const mockSettingDbRow = {
    id: mockUuidValue,
    userId: mockUuidValue,
    methodId: mockUuidValue,
    triggerId: mockUuidValue,
    devices: [],
    enabled: true,
    createdAt: mockDate,
    updatedAt: mockDate,
    createdBy: mockUuidValue,
    updatedBy: mockUuidValue,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockQueryBuilder = {
      insertInto: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      returningAll: vi.fn().mockReturnThis(),
      executeTakeFirstOrThrow: vi.fn(),
      selectFrom: vi.fn().mockReturnThis(),
      selectAll: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      offset: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn(),
      updateTable: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      execute: vi.fn(),
      deleteFrom: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
    };

    mockDb = {
      insertInto: vi.fn(() => mockQueryBuilder),
      selectFrom: vi.fn(() => mockQueryBuilder),
      updateTable: vi.fn(() => mockQueryBuilder),
      deleteFrom: vi.fn(() => mockQueryBuilder),
    } as any;

    repo = new PgNotificationSettingsRepository(mockDb);
  });

  // --- Tests ---

  describe('getByUserId', () => {
    it('should return notification settings for a user', async () => {
      mockQueryBuilder.execute.mockResolvedValue([mockSettingDbRow]);

      const result = await repo.getByUserId(mockUuid);

      expect(result).toHaveLength(1);
      expect(result[0].attributes).toEqual(
        expect.objectContaining({
          userId: mockUuid,
          methodId: mockUuid,
          triggerId: mockUuid,
          enabled: true,
        }),
      );
      expect(mockDb.selectFrom).toHaveBeenCalledWith(
        'public_users.user_notification_settings as s',
      );
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('s.userId', '=', mockUuidValue);
    });

    it('should return empty array if no settings found', async () => {
      mockQueryBuilder.execute.mockResolvedValue([]);

      const result = await repo.getByUserId(mockUuid);

      expect(result).toEqual([]);
    });
  });

  describe('save', () => {
    it('should insert a new setting if not exists', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined);
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockSettingDbRow);

      const result = await repo.save(mockSetting);

      expect(result).toEqual(mockSetting);
      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.user_notification_settings');
      expect(mockQueryBuilder.values).toHaveBeenCalledWith(
        expect.objectContaining({
          id: mockUuidValue,
          userId: mockUuidValue,
          methodId: mockUuidValue,
          triggerId: mockUuidValue,
          enabled: true,
        }),
      );
    });

    it('should update an existing setting if found', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockSettingDbRow);
      const updatedDbRow = { ...mockSettingDbRow, enabled: false };
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(updatedDbRow);

      const updatedSetting = new NotificationSetting(
        { ...mockSetting.attributes, enabled: false },
        {
          id: mockSetting.id,
          createdAt: mockSetting.createdAt,
          updatedAt: new Date(),
          createdBy: mockSetting.createdBy,
          updatedBy: mockUuid,
        },
      );

      const result = await repo.save(updatedSetting);

      expect(result.enabled).toBe(false);
      expect(mockQueryBuilder.onConflict).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  describe('getById', () => {
    it('should return setting by id', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockSettingDbRow);

      const result = await repo.getById(mockUuid);

      expect(result).toEqual(mockSetting);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', mockUuidValue);
    });

    it('should return null if not found', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      const result = await repo.getById(mockUuid);

      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete by id', async () => {
      mockQueryBuilder.execute.mockResolvedValue(undefined);

      await repo.delete(mockUuid, mockUuid);

      expect(mockDb.deleteFrom).toHaveBeenCalledWith('public_users.user_notification_settings');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', mockUuidValue);
      expect(mockQueryBuilder.execute).toHaveBeenCalled();
    });
  });
});
