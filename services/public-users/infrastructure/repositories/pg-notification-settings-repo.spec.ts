import { describe, it, expect, beforeEach, vi, type MockedFunction } from 'vitest';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
// Import reconstructNotificationSetting directly
import {
  reconstructNotificationSetting,
  PgNotificationSettingsRepository,
} from './pg-notification-settings-repo';
import { NotificationSetting } from '@domain/entities/notification-setting';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { NotificationMethod } from '@domain/entities/notification-method';
import { NotificationTrigger } from '@domain/entities/notification-trigger';

// --- Mock Kysely query builder interface ---
interface MockQueryBuilder {
  insertInto: MockedFunction<any>;
  values: MockedFunction<any>;
  returningAll: MockedFunction<any>;
  executeTakeFirstOrThrow: MockedFunction<any>;
  selectFrom: MockedFunction<any>;
  selectAll: MockedFunction<any>;
  select: MockedFunction<any>;
  where: MockedFunction<any>;
  orderBy: MockedFunction<any>;
  executeTakeFirst: MockedFunction<any>;
  updateTable: MockedFunction<any>;
  set: MockedFunction<any>;
  execute: MockedFunction<any>;
  deleteFrom: MockedFunction<any>;
  leftJoin?: MockedFunction<any>;
  innerJoin: MockedFunction<any>;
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
      innerJoin: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
    };

    mockDb = {
      insertInto: vi.fn(() => mockQueryBuilder),
      selectFrom: vi.fn(() => mockQueryBuilder),
      updateTable: vi.fn(() => mockQueryBuilder),
      deleteFrom: vi.fn(() => mockQueryBuilder),
      transaction: vi.fn().mockReturnValue({
        execute: (cb: any) => {
          // Pass the same query builder back to simulate a trx
          return cb(mockQueryBuilder);
        },
      }),
    } as any;
    repo = new PgNotificationSettingsRepository(mockDb);
  });

  // --- Tests ---

  // New describe block for the helper function
  describe('reconstructNotificationSetting', () => {
    const mockReconstructData = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      userId: '123e4567-e89b-12d3-a456-426614174001',
      methodId: '123e4567-e89b-12d3-a456-426614174002',
      triggerId: '123e4567-e89b-12d3-a456-426614174003',
      enabled: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: '123e4567-e89b-12d3-a456-426614174004',
      updatedBy: '123e4567-e89b-12d3-a456-426614174005',
      method: { id: '123e4567-e89b-12d3-a456-426614174002', name: 'email' },
      trigger: { id: '123e4567-e89b-12d3-a456-426614174003', name: 'user_action' },
      devices: [],
    };

    it('should reconstruct a NotificationSetting with all fields present', () => {
      const result = reconstructNotificationSetting(mockReconstructData);
      expect(result).toBeInstanceOf(NotificationSetting);
      expect(result.attributes.method).toBeInstanceOf(NotificationMethod);
      expect(result.attributes.trigger).toBeInstanceOf(NotificationTrigger);
      expect(result.attributes.devices).toEqual([]);
    });

    it('should reconstruct a NotificationSetting when method and trigger are undefined/null', () => {
      const dataWithoutMethodOrTrigger = {
        ...mockReconstructData,
        method: undefined,
        trigger: null,
      };
      const result = reconstructNotificationSetting(dataWithoutMethodOrTrigger);
      expect(result).toBeInstanceOf(NotificationSetting);
      expect(result.attributes.method).toBeUndefined();
      expect(result.attributes.trigger).toBeUndefined();
    });

    it('should reconstruct a NotificationSetting when devices is not an array', () => {
      const dataWithInvalidDevices = {
        ...mockReconstructData,
        devices: null, // Test with null, undefined would also work
      };
      const result = reconstructNotificationSetting(dataWithInvalidDevices);
      expect(result).toBeInstanceOf(NotificationSetting);
      expect(result.attributes.devices).toEqual([]);
    });
  });
  // End of new describe block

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
    });

    it('should return empty array if user exists but has no email', async () => {
      // no settings
      mockQueryBuilder.execute.mockResolvedValueOnce([]);
      // user found but email is null
      mockQueryBuilder.executeTakeFirst.mockResolvedValueOnce({ id: mockUuidValue, email: null });

      const result = await repo.getByUserId(mockUuid);

      expect(result).toEqual([]);
    });

    it('should throw error if required methods/triggers missing', async () => {
      // no settings
      mockQueryBuilder.execute.mockResolvedValueOnce([]);
      // user has email
      mockQueryBuilder.executeTakeFirst.mockResolvedValueOnce({
        id: mockUuidValue,
        email: 'a@b.com',
      });
      // methods/triggers return undefined
      mockQueryBuilder.executeTakeFirst
        .mockResolvedValueOnce(undefined) // email method missing
        .mockResolvedValueOnce({ id: '550e8400-e29b-41d4-a716-446655440002', name: 'push' })
        .mockResolvedValueOnce({ id: '550e8400-e29b-41d4-a716-446655440003', name: 'user_action' });

      await expect(repo.getByUserId(mockUuid)).rejects.toThrow(
        'Required notification method or trigger not found',
      );
    });

    it('should insert default email & push settings when none exist', async () => {
      // no settings
      mockQueryBuilder.execute.mockResolvedValueOnce([]);
      // user with email
      mockQueryBuilder.executeTakeFirst.mockResolvedValueOnce({
        id: mockUuidValue,
        email: 'a@b.com',
      });
      // methods/triggers all present, use valid UUIDs for their IDs
      mockQueryBuilder.executeTakeFirst
        .mockResolvedValueOnce({ id: '550e8400-e29b-41d4-a716-446655440001', name: 'email' }) // email method
        .mockResolvedValueOnce({ id: '550e8400-e29b-41d4-a716-446655440002', name: 'push' }) // push method
        .mockResolvedValueOnce({ id: '550e8400-e29b-41d4-a716-446655440003', name: 'user_action' }); // trigger
      // simulate inserted rows, use valid UUIDs for all IDs
      mockQueryBuilder.executeTakeFirstOrThrow
        .mockResolvedValueOnce({
          ...mockSettingDbRow,
          methodId: '550e8400-e29b-41d4-a716-446655440001',
          triggerId: '550e8400-e29b-41d4-a716-446655440003',
        })
        .mockResolvedValueOnce({
          ...mockSettingDbRow,
          methodId: '550e8400-e29b-41d4-a716-446655440002',
          triggerId: '550e8400-e29b-41d4-a716-446655440003',
        });

      const result = await repo.getByUserId(mockUuid);

      expect(result).toHaveLength(2);
      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.user_notification_settings');
    });
    it('should return an empty array if the user does not exist', async () => {
      // Arrange: Mock no settings and no user found
      mockQueryBuilder.execute.mockResolvedValueOnce([]);
      mockQueryBuilder.executeTakeFirst.mockResolvedValueOnce(null);

      // Act
      const result = await repo.getByUserId(mockUuid);

      // Assert
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', mockUuid.attributes.value);
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalledTimes(1); // Only the user lookup should happen
      expect(result).toEqual([]);
    });

    it('should correctly apply pagination', async () => {
      const page = 2;
      const perPage = 10;
      const expectedOffset = (page - 1) * perPage;

      // Arrange: Mock settings to be returned
      mockQueryBuilder.execute.mockResolvedValue([mockSettingDbRow]);

      // Act
      await repo.getByUserId(mockUuid, page, perPage);

      // Assert
      expect(mockQueryBuilder.offset).toHaveBeenCalledWith(expectedOffset);
      expect(mockQueryBuilder.limit).toHaveBeenCalledWith(perPage);
    });

    it('should handle database error during fetching of methods/triggers gracefully', async () => {
      // Arrange: no settings, user found with email
      mockQueryBuilder.execute.mockResolvedValueOnce([]);
      mockQueryBuilder.executeTakeFirst.mockResolvedValueOnce({
        id: mockUuidValue,
        email: 'a@b.com',
      });

      // Simulate a database error during the fetch of `emailMethod`
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(new Error('DB connection failed'));

      // Act & Assert: expect the error to be thrown
      await expect(repo.getByUserId(mockUuid)).rejects.toThrow('DB connection failed');
    });
  });

  // --- Save ---
  describe('save', () => {
    it('should insert a new setting if not exists', async () => {
      // The `onConflict` part of the save method will be tested in the update scenario for consistency.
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
      // Ensure onConflict is used for both insert (if it's an upsert) and update
      expect(mockQueryBuilder.onConflict).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should update an existing setting using onConflict', async () => {
      // Capture the `onConflict` argument
      let onConflictUpdateArg: any;
      const mockDoUpdateSet = vi.fn(updateArg => {
        onConflictUpdateArg = updateArg;
        return mockQueryBuilder;
      });
      const mockExecuteTakeFirstOrThrow = vi.fn();
      const mockReturningAll = vi.fn().mockReturnValue({
        executeTakeFirstOrThrow: mockExecuteTakeFirstOrThrow,
      });
      const mockOc = {
        column: vi.fn(() => ({ doUpdateSet: mockDoUpdateSet })),
      };

      const mockOnConflict = vi.fn(cb => {
        cb(mockOc);
        return {
          returningAll: mockReturningAll,
          doUpdateSet: mockDoUpdateSet,
        };
      });

      mockDb.insertInto = vi.fn().mockReturnValue({
        values: vi.fn().mockReturnThis(),
        onConflict: mockOnConflict,
        returningAll: mockReturningAll,
        executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
          ...mockSettingDbRow,
          enabled: false,
          updatedAt: new Date(),
        }),
      });
      const updatedDbRow = { ...mockSettingDbRow, enabled: false, updatedAt: new Date() };
      mockExecuteTakeFirstOrThrow.mockResolvedValue(updatedDbRow);
      const updatedSetting = new NotificationSetting(
        { ...mockSetting.attributes, enabled: false },
        {
          id: mockSetting.id,
          createdAt: mockSetting.createdAt,
          updatedAt: new Date(), // updated timestamp
          createdBy: mockSetting.createdBy,
          updatedBy: mockUuid,
        },
      );

      const result = await repo.save(updatedSetting);

      expect(result.enabled).toBe(false);
      expect(mockOnConflict).toHaveBeenCalledWith(expect.any(Function));

      // Assert the upsert update payload (enabled/updatedBy) to fully validate save()
      expect(onConflictUpdateArg).toEqual(
        expect.objectContaining({
          enabled: false,
          updatedBy: mockUuid.attributes.value,
        }),
      );
    });
  });

  // --- GetById ---
  describe('getById', () => {
    beforeEach(() => {
      // Re-initialize mocks for this describe block to ensure isolation
      mockQueryBuilder = {
        selectFrom: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        returningAll: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        deleteFrom: vi.fn().mockReturnThis(),
        execute: vi.fn(),
        innerJoin: vi.fn().mockReturnThis(),
        offset: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        executeTakeFirstOrThrow: vi.fn(),
        executeTakeFirst: vi.fn(),
      };

      mockDb = {
        selectFrom: vi.fn(() => mockQueryBuilder),
      } as any;

      repo = new PgNotificationSettingsRepository(mockDb);
    });

    it('should return setting by id', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockSettingDbRow);

      const result = await repo.getById(mockUuid);

      // Reconstruct the expected NotificationSetting with full attributes for a deeper comparison
      const expectedSetting = reconstructNotificationSetting({
        ...mockSettingDbRow,
        method: undefined,
        trigger: undefined,
        devices: [],
      });
      expect(result).toEqual(expectedSetting);
    });

    it('should return null if not found', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      const result = await repo.getById(mockUuid);

      expect(result).toBeNull();
    });

    // NEW TEST CASE 1: Test with full joined data
    it('should return setting with method and trigger data if available', async () => {
      // Arrange a mock row that mimics a database JOIN result
      const mockJoinedRow = {
        ...mockSettingDbRow,
        method: {
          id: '550e8400-e29b-41d4-a716-446655440001',
          name: 'email',
        },
        trigger: {
          id: '550e8400-e29b-41d4-a716-446655440002',
          name: 'user_action',
        },
      };
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockJoinedRow);

      // Act
      const result = await repo.getById(mockUuid);

      // Assert
      expect(result).toBeDefined();
      expect(result?.attributes.method?.name).toBe('email');
      expect(result?.attributes.trigger?.name).toBe('user_action');
    });

    // NEW TEST CASE 2: Test with null devices
    it('should handle null devices gracefully and return an empty array', async () => {
      // Arrange a mock row with null devices
      const mockRowWithNullDevices = {
        ...mockSettingDbRow,
        devices: null,
      };
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockRowWithNullDevices);

      // Act
      const result = await repo.getById(mockUuid);

      // Assert
      expect(result).toBeDefined();
      expect(result?.attributes.devices).toEqual([]);
    });

    // NEW TEST CASE 3: Test for a database error
    it('should return null if a database error occurs', async () => {
      // Arrange to simulate a database error
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(new Error('Database connection failed'));

      // Act
      const result = await repo.getById(mockUuid);

      // Assert
      expect(result).toBeNull();
    });
  });

  // --- Delete ---
  describe('delete', () => {
    it('should delete by id and userId', async () => {
      mockQueryBuilder.execute.mockResolvedValue(undefined);

      await repo.delete(mockUuid, mockUuid);

      expect(mockDb.deleteFrom).toHaveBeenCalledWith('public_users.user_notification_settings');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', mockUuid.attributes.value);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('userId', '=', mockUuid.attributes.value);
      expect(mockQueryBuilder.execute).toHaveBeenCalled();
    });
  });
});
