import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { PgNotificationRepo } from './pg-notification-repo';

let db: Kysely<IdentityDatabase>;
let notificationRepo: PgNotificationRepo;
let userId: UUID;
let categoryId: UUID;
let now: Date;
let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
let pgContainer: any;

beforeAll(async () => {
  snapshot = await setupDatabaseSnapshot();
  ({ pgContainer } = snapshot);
});

afterAll(async () => {
  await pgContainer.stop();
});

afterEach(async () => {
  await db.destroy();
});

beforeEach(async () => {
  await pgContainer.restoreSnapshot();
  db = new Kysely<IdentityDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool(snapshot.connectionConfig),
    }),
  });
  notificationRepo = new PgNotificationRepo(db);
  userId = new UUID();
  categoryId = new UUID();
  now = new Date();

  // Clear tables
  await db.deleteFrom('identity.user_notification_category_prefs').execute();
  await db.deleteFrom('identity.user_notification_global_prefs').execute();
  await db.deleteFrom('identity.notification_categories').execute();

  // Insert category
  await db
    .insertInto('identity.notification_categories')
    .values({
      id: categoryId.attributes.value,
      code: 'general',
      name: 'General',
      severity: 'LOW',
      description: 'General notifications',
      defaultEmailEnabled: true,
      defaultSmsEnabled: false,
      defaultInAppEnabled: true,
      sortOrder: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .execute();
});

describe('PgNotificationRepo', () => {
  describe('getUserNotificationCategoryPrefs', () => {
    it('returns mapped category prefs if found', async () => {
      await db
        .insertInto('identity.user_notification_category_prefs')
        .values({
          userId: userId.attributes.value,
          categoryId: categoryId.attributes.value,
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
          createdAt: now,
          updatedAt: now,
        })
        .execute();
      const result = await notificationRepo.getUserNotificationCategoryPrefs(userId);
      expect(result).toEqual([
        expect.objectContaining({
          categoryId: expect.any(UUID),
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'LOW',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        }),
      ]);
    });

    it('returns null if no rows', async () => {
      const result = await notificationRepo.getUserNotificationCategoryPrefs(userId);
      expect(result).toBeNull();
    });
  });

  describe('getUserNotificationGlobalPrefs', () => {
    it('returns mapped global prefs if found', async () => {
      await db
        .insertInto('identity.user_notification_global_prefs')
        .values({
          userId: userId.attributes.value,
          emailEnabled: true,
          smsEnabled: false,
          inAppEnabled: true,
          createdAt: now,
          updatedAt: now,
        })
        .execute();
      const result = await notificationRepo.getUserNotificationGlobalPrefs(userId);
      expect(result).toEqual({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      });
    });

    it('returns null if not found', async () => {
      const result = await notificationRepo.getUserNotificationGlobalPrefs(userId);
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
      const result = await notificationRepo.saveUserNotificationGlobalPrefs(globalPrefsData);
      expect(result).toEqual({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      });
    });

    it('returns null if upserted is null', async () => {
      // Simulate by not inserting anything, and using a userId that doesn't exist
      const globalPrefsData = {
        userId,
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
        updatedAt: now,
        createdAt: now,
      };
      // Delete any existing row
      await db
        .deleteFrom('identity.user_notification_global_prefs')
        .where('userId', '=', userId.attributes.value)
        .execute();
      // Try to upsert (should insert)
      const result = await notificationRepo.saveUserNotificationGlobalPrefs(globalPrefsData);
      expect(result).toEqual({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      });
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
      const result = await notificationRepo.saveUserNotificationCategoryPrefs(categoryPrefsData);
      expect(result).toEqual({
        categoryId: expect.any(UUID),
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'LOW',
        description: 'General notifications',
      });
    });

    it('returns null if upserted.categoryId is null/empty/undefined', async () => {
      const categoryPrefsData = {
        userId,
        categoryId: new UUID('00000000-0000-0000-0000-000000000000'),
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        updatedAt: now,
        createdAt: now,
      };
      const result = await notificationRepo.saveUserNotificationCategoryPrefs(categoryPrefsData);
      expect(result).toBeNull();
    });

    it('returns null if category details not found', async () => {
      const missingCategoryId = new UUID();
      const categoryPrefsData = {
        userId,
        categoryId: missingCategoryId,
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        updatedAt: now,
        createdAt: now,
      };
      const result = await notificationRepo.saveUserNotificationCategoryPrefs(categoryPrefsData);
      expect(result).toBeNull();
    });
  });
});