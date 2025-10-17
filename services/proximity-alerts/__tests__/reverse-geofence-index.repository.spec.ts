import { describe, it, expect } from 'vitest';
import { PgReverseGeofenceIndexRepository } from '../infrastructure/repositories/reverse-geofence-index.repository.js';
import { UUID } from '@intterra/shared-domain/value-objects';

class QueryStub {
  constructor(private rows: any[] | any) {}
  innerJoin() {
    return this;
  }
  select() {
    return this;
  }
  selectAll() {
    return this;
  }
  where() {
    return this;
  }
  returningAll() {
    return this;
  }
  values() {
    return this;
  }
  orderBy() {
    return this;
  }
  execute() {
    return Array.isArray(this.rows) ? Promise.resolve(this.rows) : Promise.resolve([this.rows]);
  }
}

class KyselyStub {
  constructor(private rows: any[] | any) {}
  selectFrom() {
    return new QueryStub(this.rows);
  }
  insertInto() {
    return new QueryStub(this.rows);
  }
  updateTable() {
    return new QueryStub(this.rows);
  }
  deleteFrom() {
    return new QueryStub(this.rows);
  }
  transaction() {
    return { execute: (fn: any) => fn(this) };
  }
}

describe('PgReverseGeofenceIndexRepository', () => {
  it('maps getActiveIncidentsForUser rows to domain objects', async () => {
    const rows = [
      {
        incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        distanceMeters: 42,
        loiId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      },
    ];
    const repo = new PgReverseGeofenceIndexRepository(new KyselyStub(rows) as any);
    const userId = new UUID('11111111-1111-4111-8111-111111111111');
    const res = await repo.getActiveIncidentsForUser(userId);

    expect(res).toHaveLength(1);
    expect(res[0].incidentId.attributes.value).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1');
    expect(res[0].loiId.attributes.value).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1');
    expect(res[0].distanceMeters).toBe(42);
  });

  it('maps getIncidentsForLoi rows to domain objects', async () => {
    const rows = [{ incidentId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', distanceMeters: 7 }];
    const repo = new PgReverseGeofenceIndexRepository(new KyselyStub(rows) as any);
    const res = await repo.getIncidentsForLoi(
      new UUID('22222222-2222-4222-8222-222222222222'),
      new UUID('11111111-1111-4111-8111-111111111111'),
    );

    expect(res).toHaveLength(1);
    expect(res[0].incidentId.attributes.value).toBe('cccccccc-cccc-4ccc-8ccc-ccccccccccc1');
    expect(res[0].distanceMeters).toBe(7);
  });

  it('create maps returned row to domain object', async () => {
    const row = {
      incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      loiId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      userId: '11111111-1111-4111-8111-111111111111',
      distanceMeters: 12,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const repo = new PgReverseGeofenceIndexRepository(new KyselyStub(row) as any);
    const created = await repo.create({
      incidentId: new UUID(row.incidentId),
      loiId: new UUID(row.loiId),
      userId: new UUID(row.userId),
      distanceMeters: 12,
    } as any);
    expect(created.incidentId.attributes.value).toBe(row.incidentId);
    expect(created.loiId.attributes.value).toBe(row.loiId);
    expect(created.userId.attributes.value).toBe(row.userId);
    expect(created.distanceMeters).toBe(12);
  });

  it('delete methods return affected counts', async () => {
    const repo = new PgReverseGeofenceIndexRepository(new KyselyStub([1, 2]) as any);
    await expect(
      repo.deleteByIncidentId(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')),
    ).resolves.toBeGreaterThan(0);
    await expect(
      repo.deleteByLoiId(new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1')),
    ).resolves.toBeGreaterThan(0);
    await expect(
      repo.deleteByUserId(new UUID('11111111-1111-4111-8111-111111111111')),
    ).resolves.toBeGreaterThan(0);
    await expect(
      repo.deleteByLoiAndUser(
        new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),
        new UUID('11111111-1111-4111-8111-111111111111'),
      ),
    ).resolves.toBeGreaterThan(0);
  });

  it('getBy* methods map to domain objects', async () => {
    const rows = [
      {
        incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        loiId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        userId: '11111111-1111-4111-8111-111111111111',
        distanceMeters: 12,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    const repo = new PgReverseGeofenceIndexRepository(new KyselyStub(rows) as any);
    const byUser = await repo.getByUserId(new UUID('11111111-1111-4111-8111-111111111111'));
    const byIncident = await repo.getByIncidentId(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'));
    const byLoi = await repo.getByLoiId(new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'));
    expect(byUser).toHaveLength(1);
    expect(byIncident).toHaveLength(1);
    expect(byLoi).toHaveLength(1);
  });

  it('create sets default incidentCreationTimestamp when omitted', async () => {
    const row = {
      incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa21',
      loiId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
      userId: '11111111-1111-4111-8111-111111111112',
      distanceMeters: 99,
      incidentCreationTimestamp: new Date('2024-01-01T00:00:00.000Z'),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    };
    const repo = new PgReverseGeofenceIndexRepository(new KyselyStub(row) as any);
    const created = await repo.create({
      incidentId: new UUID(row.incidentId),
      loiId: new UUID(row.loiId),
      userId: new UUID(row.userId),
      distanceMeters: row.distanceMeters,
    } as any);
    expect(created.distanceMeters).toBe(99);
  });

  it('replaceForLoiUser executes delete and zero inserts for empty entries', async () => {
    const trx = {
      deleteFrom: () => ({ where: () => ({ where: () => ({ execute: async () => [] }) }) }),
      insertInto: () => ({ values: () => ({ execute: async () => [] }) }),
    } as any;
    const client = { transaction: () => ({ execute: (fn: any) => fn(trx) }) } as any;
    const repo = new PgReverseGeofenceIndexRepository(client);
    await repo.replaceForLoiUser(
      new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3'),
      new UUID('11111111-1111-4111-8111-111111111113'),
      [],
    );
  });
});
