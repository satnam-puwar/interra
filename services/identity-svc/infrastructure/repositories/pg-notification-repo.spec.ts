// Clean, robust, and correct test suite for PgNotificationRepo
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PgNotificationRepo } from './pg-notification-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

let db: any;
let repo: PgNotificationRepo;
let userId: UUID;
let now: Date;

describe('PgNotificationRepo', () => {
  beforeEach(() => {
    userId = new UUID('123e4567-e89b-12d3-a456-426614174000');
    now = new Date();
    db = {
      selectFrom: vi.fn(),
      insertInto: vi.fn(),
    };
    repo = new PgNotificationRepo(db);
  });

  it('gets user notification category prefs (categoryId as string in DB, UUID in output)', async () => {
    const mockQuery = {
      leftJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue([
        {
          categoryId: userId.attributes.value, // string
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ]),
    };
    db.selectFrom.mockReturnValue(mockQuery);
    const result = await repo.getUserNotificationCategoryPrefs(userId);
    expect(result).toEqual([
      {
        categoryId: expect.any(UUID),
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
      },
    ]);
    expect(result[0].categoryId).toBeInstanceOf(UUID);
  });

  it('returns empty array if categoryPrefs is null or empty', async () => {
    db.selectFrom.mockReturnValue({
      leftJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue([]),
    });
    const result = await repo.getUserNotificationCategoryPrefs(userId);
    expect(result).toEqual([]);
  });

  it('gets user notification global prefs', async () => {
    const mockQuery = {
      selectAll: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      }),
    };
    db.selectFrom.mockReturnValue(mockQuery);
    const result = await repo.getUserNotificationGlobalPrefs(userId);
    expect(result).toEqual({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
  });

  it('returns default global prefs if none found', async () => {
    const mockQuery = {
      selectAll: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue(undefined),
    };
    db.selectFrom.mockReturnValue(mockQuery);
    const result = await repo.getUserNotificationGlobalPrefs(userId);
    expect(result).toEqual({ emailEnabled: false, smsEnabled: false, inAppEnabled: false });
  });

  it('saves user notification global prefs (upsert)', async () => {
    const data = {
      userId: userId, // UUID object
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      updatedAt: now,
      createdAt: now,
    };
    const mockInsert = {
      values: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
      columns: vi.fn().mockReturnThis(),
      doUpdateSet: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue({
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      }),
    };
    db.insertInto.mockReturnValue(mockInsert);
    const result = await repo.saveUserNotificationGlobalPrefs(data as any);
    expect(result).toEqual({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
  });

  it('returns null if upsert global prefs fails', async () => {
    const data = {
      userId: userId, // UUID object
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      updatedAt: now,
      createdAt: now,
    };
    const mockInsert = {
      values: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
      columns: vi.fn().mockReturnThis(),
      doUpdateSet: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue(undefined),
    };
    db.insertInto.mockReturnValue(mockInsert);
    const result = await repo.saveUserNotificationGlobalPrefs(data as any);
    expect(result).toBeNull();
  });

  it('saves user notification category prefs (upsert, returns merged result with details)', async () => {
    const data = {
      userId: userId, // UUID object
      categoryId: userId, // UUID object (for test)
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
      updatedAt: now,
      createdAt: now,
    };
    const upsertSelect = {
      values: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
      columns: vi.fn().mockReturnThis(),
      doUpdateSet: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue({
        categoryId: userId.attributes.value, // string
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
      }),
    };
    const mockSelectDetails = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue({
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
      }),
    };
    db.insertInto.mockReturnValue(upsertSelect);
    db.selectFrom.mockReturnValueOnce(mockSelectDetails);
    const result = await repo.saveUserNotificationCategoryPrefs(data as any);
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
    expect(result?.categoryId).toBeInstanceOf(UUID);
  });

  it('returns null if upsert category prefs fails', async () => {
    const data = {
      userId: userId, // UUID object
      categoryId: userId, // UUID object (for test)
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
      updatedAt: now,
      createdAt: now,
    };
    const upsertSelect = {
      values: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
      columns: vi.fn().mockReturnThis(),
      doUpdateSet: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue(undefined),
    };
    const mockSelectDetails = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn().mockResolvedValue(undefined),
    };
    db.insertInto.mockReturnValue(upsertSelect);
    db.selectFrom.mockReturnValueOnce(mockSelectDetails);
    const result = await repo.saveUserNotificationCategoryPrefs(data as any);
    expect(result).toBeNull();
  });
});
