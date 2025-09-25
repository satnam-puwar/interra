import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PgNotificationRepo } from './pg-notification-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('PgNotificationRepo', () => {
  let client: any;
  let repo: PgNotificationRepo;
  let userId: UUID;
  let categoryId: UUID;
  let now: Date;

  beforeEach(() => {
    userId = new UUID();
    categoryId = new UUID();
    now = new Date();
    client = {
      selectFrom: vi.fn(),
      insertInto: vi.fn(),
    };
    repo = new PgNotificationRepo(client);
  });

  describe('getUserNotificationCategoryPrefs', () => {
    it('returns mapped category prefs if found', async () => {
      const mockRows = [
        {
          userId: userId.attributes.value,
          categoryId: categoryId.attributes.value,
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
        },
      ];
      const innerJoin = vi.fn().mockReturnThis();
      const select = vi.fn().mockReturnThis();
      const where = vi.fn().mockReturnThis();
      const execute = vi.fn().mockResolvedValue(mockRows);
      client.selectFrom = vi.fn(() => ({
        innerJoin,
        select,
        where,
        execute,
      }));
      const result = await repo.getUserNotificationCategoryPrefs(userId);
      expect(result).toEqual([
        expect.objectContaining({
          categoryId: expect.any(UUID),
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        }),
      ]);
    });

    it('returns null if no rows', async () => {
      const innerJoin = vi.fn().mockReturnThis();
      const select = vi.fn().mockReturnThis();
      const where = vi.fn().mockReturnThis();
      const execute = vi.fn().mockResolvedValue([]);
      client.selectFrom = vi.fn(() => ({
        innerJoin,
        select,
        where,
        execute,
      }));
      const result = await repo.getUserNotificationCategoryPrefs(userId);
      expect(result).toBeNull();
    });
  });

  describe('getUserNotificationGlobalPrefs', () => {
    it('returns mapped global prefs if found', async () => {
      const mockRow = {
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      };
      const selectAll = vi.fn().mockReturnThis();
      const where = vi.fn().mockReturnThis();
      const executeTakeFirst = vi.fn().mockResolvedValue(mockRow);
      client.selectFrom = vi.fn(() => ({
        selectAll,
        where,
        executeTakeFirst,
      }));
      const result = await repo.getUserNotificationGlobalPrefs(userId);
      expect(result).toEqual({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      });
    });

    it('returns null if not found', async () => {
      const selectAll = vi.fn().mockReturnThis();
      const where = vi.fn().mockReturnThis();
      const executeTakeFirst = vi.fn().mockResolvedValue(null);
      client.selectFrom = vi.fn(() => ({
        selectAll,
        where,
        executeTakeFirst,
      }));
      const result = await repo.getUserNotificationGlobalPrefs(userId);
      expect(result).toBeNull();
    });
  });

  describe('saveUserNotificationGlobalPrefs', () => {
    it('returns mapped global prefs if upserted', async () => {
      const globalPrefsData = {
        userId,
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
        updatedAt: now,
        createdAt: now,
      };
      const returning = vi.fn().mockReturnThis();
      const executeTakeFirst = vi.fn().mockResolvedValue({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      });
      const onConflict = vi.fn(() => ({ returning, executeTakeFirst }));
      const values = vi.fn(() => ({ onConflict }));
      client.insertInto = vi.fn(() => ({ values }));
      const result = await repo.saveUserNotificationGlobalPrefs(globalPrefsData);
      expect(result).toEqual({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      });
    });

    it('returns null if upserted is null', async () => {
      const globalPrefsData = {
        userId,
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
        updatedAt: now,
        createdAt: now,
      };
      const returning = vi.fn().mockReturnThis();
      const executeTakeFirst = vi.fn().mockResolvedValue(null);
      const onConflict = vi.fn(() => ({ returning, executeTakeFirst }));
      const values = vi.fn(() => ({ onConflict }));
      client.insertInto = vi.fn(() => ({ values }));
      const result = await repo.saveUserNotificationGlobalPrefs(globalPrefsData);
      expect(result).toBeNull();
    });
  });

  describe('saveUserNotificationCategoryPrefs', () => {
    it('returns mapped category prefs if upserted and category details found', async () => {
      const categoryPrefsData = {
        userId,
        categoryId,
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        updatedAt: now,
        createdAt: now,
      };
      const returning = vi.fn().mockReturnThis();
      const executeTakeFirst = vi.fn().mockResolvedValue({
        categoryId: categoryId.attributes.value,
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
      });
      const onConflict = vi.fn(() => ({ returning, executeTakeFirst }));
      const values = vi.fn(() => ({ onConflict }));
      client.insertInto = vi.fn(() => ({ values }));
      // Mock select for category details
      const select = vi.fn().mockReturnThis();
      const where = vi.fn().mockReturnThis();
      const executeTakeFirstCat = vi.fn().mockResolvedValue({
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
      });
      client.selectFrom = vi.fn(() => ({ select, where, executeTakeFirst: executeTakeFirstCat }));
      const result = await repo.saveUserNotificationCategoryPrefs(categoryPrefsData);
      expect(result).toEqual({
        categoryId: expect.any(UUID),
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
      });
    });

    it('returns null if upserted.categoryId is null/empty/undefined', async () => {
      const categoryPrefsData = {
        userId,
        categoryId,
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        updatedAt: now,
        createdAt: now,
      };
      const returning = vi.fn().mockReturnThis();
      const executeTakeFirst = vi.fn().mockResolvedValue({ categoryId: null });
      const onConflict = vi.fn(() => ({ returning, executeTakeFirst }));
      const values = vi.fn(() => ({ onConflict }));
      client.insertInto = vi.fn(() => ({ values }));
      const result = await repo.saveUserNotificationCategoryPrefs(categoryPrefsData);
      expect(result).toBeNull();
    });

    it('returns null if category details not found', async () => {
      const categoryPrefsData = {
        userId,
        categoryId,
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        updatedAt: now,
        createdAt: now,
      };
      const returning = vi.fn().mockReturnThis();
      const executeTakeFirst = vi.fn().mockResolvedValue({
        categoryId: categoryId.attributes.value,
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
      });
      const onConflict = vi.fn(() => ({ returning, executeTakeFirst }));
      const values = vi.fn(() => ({ onConflict }));
      client.insertInto = vi.fn(() => ({ values }));
      // Mock select for category details returns null
      const select = vi.fn().mockReturnThis();
      const where = vi.fn().mockReturnThis();
      const executeTakeFirstCat = vi.fn().mockResolvedValue(null);
      client.selectFrom = vi.fn(() => ({ select, where, executeTakeFirst: executeTakeFirstCat }));
      const result = await repo.saveUserNotificationCategoryPrefs(categoryPrefsData);
      expect(result).toBeNull();
    });
  });
});
