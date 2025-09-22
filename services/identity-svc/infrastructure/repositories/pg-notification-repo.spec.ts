import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PgNotificationRepo } from './pg-notification-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('PgNotificationRepo', () => {
  let client: any;
  let repo: PgNotificationRepo;
  let userId: UUID;

  beforeEach(() => {
    client = {
      selectFrom: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn(),
      selectAll: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn(),
      insertInto: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
      columns: vi.fn().mockReturnThis(),
      doUpdateSet: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
    };
    repo = new PgNotificationRepo(client);
    userId = new UUID();
  });

  it('returns mapped category prefs', async () => {
    const row = {
      categoryId: 'cat-1',
      categoryName: 'General',
      categoryCode: 'general',
      severity: 'info',
      description: 'General notifications',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
    };
    client.execute.mockResolvedValue([row]);
    const result = await repo.getUserNotificationCategoryPrefs(userId);
    expect(result).toEqual([
      {
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        categoryCode: row.categoryCode,
        severity: row.severity,
        description: row.description,
        emailOverride: row.emailOverride,
        smsOverride: row.smsOverride,
        inAppOverride: row.inAppOverride,
      },
    ]);
  });

  it('returns null if no category prefs', async () => {
    client.execute.mockResolvedValue([]);
    const result = await repo.getUserNotificationCategoryPrefs(userId);
    expect(result).toEqual([]);
  });

  it('returns mapped global prefs', async () => {
    const row = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    };
    client.executeTakeFirst.mockResolvedValue(row);
    const result = await repo.getUserNotificationGlobalPrefs(userId);
    expect(result).toEqual(row);
  });

  it('returns default global prefs if not found', async () => {
    client.executeTakeFirst.mockResolvedValue(undefined);
    const result = await repo.getUserNotificationGlobalPrefs(userId);
    expect(result).toEqual({
      emailEnabled: true,
      smsEnabled: true,
      inAppEnabled: true,
    });
  });

  it('upserts global prefs and returns mapped result', async () => {
    const data = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    const upserted = {
      emailEnabled: data.emailEnabled,
      smsEnabled: data.smsEnabled,
      inAppEnabled: data.inAppEnabled,
    };
    client.returning.mockReturnThis();
    client.executeTakeFirst.mockResolvedValueOnce(upserted);
    const result = await repo.saveUserNotificationGlobalPrefs(data as any);
    expect(result).toEqual(upserted);
  });

  it('upserts category prefs and returns mapped result', async () => {
    const data = {
      userId: userId.attributes.value,
      categoryId: 'cat-1',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    const upserted = {
      categoryId: data.categoryId,
      emailOverride: data.emailOverride,
      smsOverride: data.smsOverride,
      inAppOverride: data.inAppOverride,
    };
    const categoryDetails = {
      categoryName: 'General',
      categoryCode: 'general',
      severity: 'info',
      description: 'General notifications',
    };
    client.returning.mockReturnThis();
    client.executeTakeFirst.mockResolvedValueOnce(upserted).mockResolvedValueOnce(categoryDetails);
    const result = await repo.saveUserNotificationCategoryPrefs(data as any);
    expect(result).toEqual({
      categoryId: data.categoryId,
      emailOverride: data.emailOverride,
      smsOverride: data.smsOverride,
      inAppOverride: data.inAppOverride,
      description: categoryDetails.description,
      severity: categoryDetails.severity,
      categoryName: categoryDetails.categoryName,
      categoryCode: categoryDetails.categoryCode,
    });
  });

  it('returns null if upserted or category details missing', async () => {
    client.returning.mockReturnThis();
    client.executeTakeFirst.mockResolvedValueOnce(null);
    const data = {
      userId: userId.attributes.value,
      categoryId: 'cat-1',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    const result = await repo.saveUserNotificationCategoryPrefs(data as any);
    expect(result).toBeNull();
  });
});
