import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PgNotificationRepo } from './pg-notification-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

const mockKysely = (): any => ({
  selectFrom: vi.fn().mockReturnThis(),
  innerJoin: vi.fn().mockReturnThis(),
  selectAll: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  execute: vi.fn(),
  executeTakeFirst: vi.fn(),
  insertInto: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  onConflict: vi.fn().mockReturnThis(),
  columns: vi.fn().mockReturnThis(),
  doUpdateSet: vi.fn().mockReturnThis(),
  returning: vi.fn().mockReturnThis(),
  executeTakeFirstOrThrow: vi.fn(),
  returningAll: vi.fn().mockReturnThis(),
});

describe('PgNotificationRepo', () => {
  let repo: PgNotificationRepo;
  let client: any;
  let userId: UUID;

  beforeEach(() => {
    client = mockKysely();
    repo = new PgNotificationRepo(client);
    userId = new UUID();
  });

  it('returns null if no category prefs', async () => {
    client.execute.mockResolvedValue([]);
    const result = await repo.getUserNotificationCategoryPrefs(userId);
    expect(result).toBeNull();
  });

  it('returns mapped category prefs', async () => {
    const row = {
      userId: userId.attributes.value,
      categoryId: 'cat-1',
      categoryName: 'General',
      categoryCode: 'general',
      severity: 'info',
      description: 'General notifications',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    client.execute.mockResolvedValue([row]);
    const result = await repo.getUserNotificationCategoryPrefs(userId);
    expect(result).toEqual([
      {
        userId: row.userId,
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        categoryCode: row.categoryCode,
        severity: row.severity,
        description: row.description,
        emailOverride: row.emailOverride,
        smsOverride: row.smsOverride,
        inAppOverride: row.inAppOverride,
        updatedAt: row.updatedAt,
        createdAt: row.createdAt,
      },
    ]);
  });

  it('returns null if no global prefs', async () => {
    client.executeTakeFirst.mockResolvedValue(undefined);
    const result = await repo.getUserNotificationGlobalPrefs(userId);
    expect(result).toBeNull();
  });

  it('returns mapped global prefs', async () => {
    const row = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    client.executeTakeFirst.mockResolvedValue(row);
    const result = await repo.getUserNotificationGlobalPrefs(userId);
    expect(result).toEqual(row);
  });

  it('upserts global prefs and returns userId', async () => {
    const data = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    client.executeTakeFirst.mockResolvedValue({ userId: data.userId });
    const result = await repo.saveUserNotificationGlobalPrefs(data as any);
    expect(result).toBe(data.userId);
  });

  it('upserts category prefs and returns userId', async () => {
    const data = {
      userId: userId.attributes.value,
      categoryId: 'cat-1',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    client.executeTakeFirst.mockResolvedValue({ userId: data.userId });
    const result = await repo.saveUserNotificationCategoryPrefs(data as any);
    expect(result).toBe(data.userId);
  });
});
