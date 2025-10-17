import { describe, it, expect } from 'vitest';
import { PgLocationOfInterestRepository } from '../infrastructure/repositories/loi.repository.js';
import { UUID } from '@intterra/shared-domain/value-objects';

class QueryStub {
  constructor(private rowOrRows: any) {}
  where() {
    return this;
  }
  select() {
    return this;
  }
  selectAll() {
    return this;
  }
  orderBy() {
    return this;
  }
  returningAll() {
    return this;
  }
  set() {
    return this;
  }
  values() {
    return this;
  }
  // Kysely sql(...) in repo builds query shape; we ignore and just return our canned data
  execute() {
    return Array.isArray(this.rowOrRows)
      ? Promise.resolve(this.rowOrRows)
      : Promise.resolve([this.rowOrRows]);
  }
  executeTakeFirst() {
    return Promise.resolve(Array.isArray(this.rowOrRows) ? this.rowOrRows[0] : this.rowOrRows);
  }
}

class KyselyStub {
  constructor(private rowOrRows: any) {}
  selectFrom() {
    return new QueryStub(this.rowOrRows);
  }
  insertInto() {
    return new QueryStub(this.rowOrRows);
  }
  updateTable() {
    return new QueryStub(this.rowOrRows);
  }
  deleteFrom() {
    return new QueryStub(this.rowOrRows);
  }
}

describe('PgLocationOfInterestRepository', () => {
  const baseRow = {
    loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    name: 'Home',
    description: 'desc',
    location: 'POINT(-122.4194 37.7749)',
    radiusMeters: 1000,
    enabled: true,
    incidentCreationTimestamp: null,
    createdAt: new Date('2023-01-01T00:00:00.000Z'),
    updatedAt: new Date('2023-01-02T00:00:00.000Z'),
  };

  it('maps create result to LocationOfInterest', async () => {
    const repo = new PgLocationOfInterestRepository(new KyselyStub(baseRow) as any);
    const created = await repo.create({
      userId: new UUID(baseRow.userId),
      name: 'Home',
      description: 'desc',
      location: baseRow.location,
      radiusMeters: 1000,
      enabled: true,
    } as any);

    expect(created.loiId.attributes.value).toBe(baseRow.loiId);
    expect(created.userId.attributes.value).toBe(baseRow.userId);
    expect(created.name).toBe('Home');
    expect(created.enabled).toBe(true);
  });

  it('maps getById result to LocationOfInterest and returns null when missing', async () => {
    const repo = new PgLocationOfInterestRepository(new KyselyStub(baseRow) as any);
    const res = await repo.getById(new UUID(baseRow.loiId));
    expect(res?.loiId.attributes.value).toBe(baseRow.loiId);

    const emptyRepo = new PgLocationOfInterestRepository(new KyselyStub(undefined) as any);
    const none = await emptyRepo.getById(new UUID(baseRow.loiId));
    expect(none).toBeNull();
  });

  it('maps getEnabledByUserId and getByUserId to arrays of LocationOfInterest', async () => {
    const rows = [baseRow, { ...baseRow, loiId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1' }];
    const repo = new PgLocationOfInterestRepository(new KyselyStub(rows) as any);
    const all = await repo.getByUserId(new UUID(baseRow.userId));
    const enabled = await repo.getEnabledByUserId(new UUID(baseRow.userId));
    expect(all).toHaveLength(2);
    expect(enabled).toHaveLength(2);
  });

  it('maps update result to LocationOfInterest and delete returns boolean', async () => {
    const updatedRow = { ...baseRow, name: 'Work', description: null };
    const repo = new PgLocationOfInterestRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(baseRow.loiId), {
      name: 'Work',
      description: undefined,
    });
    expect(res?.name).toBe('Work');
    expect(res?.description).toBeUndefined();

    const delRepo = new PgLocationOfInterestRepository(new KyselyStub([1]) as any);
    const deleted = await delRepo.delete(new UUID(baseRow.loiId));
    expect(deleted).toBe(true);
  });

  it('create sets null location when not provided', async () => {
    const createdRow = { ...baseRow, location: null, description: null };
    const repo = new PgLocationOfInterestRepository(new KyselyStub(createdRow) as any);
    const created = await repo.create({
      userId: new UUID(baseRow.userId),
      name: 'NoLoc',
      radiusMeters: 500,
      enabled: true,
      // no location, no description
    } as any);
    expect(created.location).toBeNull();
    expect(created.description).toBeUndefined();
  });

  it('update clears location when null is provided', async () => {
    const updatedRow = { ...baseRow, location: null };
    const repo = new PgLocationOfInterestRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(baseRow.loiId), { location: null } as any);
    expect(res?.location).toBeNull();
  });

  it('maps findEnabledWithinDistanceOfPoint rows to domain objects', async () => {
    const rows = [
      { loiId: baseRow.loiId, userId: baseRow.userId, radiusMeters: 900, distance: 123 },
    ];
    const repo = new PgLocationOfInterestRepository(new KyselyStub(rows) as any);
    const res = await repo.findEnabledWithinDistanceOfPoint('POINT(0 0)', 1000);
    expect(res).toHaveLength(1);
    expect(res[0].loiId.attributes.value).toBe(baseRow.loiId);
    expect(res[0].userId.attributes.value).toBe(baseRow.userId);
    expect(res[0].distance).toBe(123);
  });

  it('update toggles enabled to false branch', async () => {
    const updatedRow = { ...baseRow, enabled: false };
    const repo = new PgLocationOfInterestRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(baseRow.loiId), { enabled: false } as any);
    expect(res?.enabled).toBe(false);
  });

  it('update sets incidentCreationTimestamp when provided and clears to null when undefined', async () => {
    // when provided a value
    const withTsRow = {
      ...baseRow,
      incidentCreationTimestamp: new Date('2024-04-01T00:00:00.000Z'),
    };
    const repo1 = new PgLocationOfInterestRepository(new KyselyStub(withTsRow) as any);
    const res1 = await repo1.update(new UUID(baseRow.loiId), {
      incidentCreationTimestamp: new Date('2024-04-01T00:00:00.000Z'),
    } as any);
    expect(res1?.incidentCreationTimestamp?.toISOString()).toBe('2024-04-01T00:00:00.000Z');

    // when provided undefined, repo sets null; mapped field becomes undefined
    const nullTsRow = { ...baseRow, incidentCreationTimestamp: null };
    const repo2 = new PgLocationOfInterestRepository(new KyselyStub(nullTsRow) as any);
    const res2 = await repo2.update(new UUID(baseRow.loiId), {
      // explicit undefined to traverse branch
      incidentCreationTimestamp: undefined as unknown as Date,
    } as any);
    expect(res2?.incidentCreationTimestamp).toBeUndefined();
  });

  it('update sets location to a specific WKT when provided (non-null branch)', async () => {
    const updatedRow = { ...baseRow, location: 'POINT(10 20)' };
    const repo = new PgLocationOfInterestRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(baseRow.loiId), { location: 'POINT(10 20)' } as any);
    expect(res?.location).toBe('POINT(10 20)');
  });
});
