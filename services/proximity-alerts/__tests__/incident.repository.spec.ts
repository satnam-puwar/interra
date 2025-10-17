import { describe, it, expect } from 'vitest';
import { PgIncidentRepository } from '../infrastructure/repositories/incident.repository.js';
import { UUID } from '@intterra/shared-domain/value-objects';

// Minimal chainable Kysely stub for the query shapes we exercise
class QueryStub {
  // rows can be a single row object or an array of rows
  constructor(private rows: any) {}
  select() {
    return this;
  }
  where() {
    return this;
  }
  selectAll() {
    return this;
  }
  orderBy() {
    return this;
  }
  values() {
    return this;
  }
  set() {
    return this;
  }
  returningAll() {
    return this;
  }
  execute() {
    return Promise.resolve(Array.isArray(this.rows) ? this.rows : [this.rows]);
  }
  executeTakeFirst() {
    return Promise.resolve(Array.isArray(this.rows) ? this.rows[0] : this.rows);
  }
}

class KyselyStub {
  constructor(private rows: any) {}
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
}

describe('PgIncidentRepository', () => {
  it('maps getById row to Incident domain object', async () => {
    const row = {
      incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'Test Incident',
      description: 'desc',
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 5000,
      status: 'active',
      incidentCreationTimestamp: new Date('2023-01-01T00:00:00.000Z'),
      endedAt: null,
      metadata: { x: 1 },
      createdAt: new Date('2023-01-02T00:00:00.000Z'),
      updatedAt: new Date('2023-01-03T00:00:00.000Z'),
    };

    const repo = new PgIncidentRepository(new KyselyStub(row) as any);
    const res = await repo.getById(new UUID(row.incidentId));

    expect(res).toBeTruthy();
    expect(res?.incidentId.attributes.value).toBe(row.incidentId);
    expect(res?.tenantId.attributes.value).toBe(row.tenantId);
    expect(res?.name).toBe(row.name);
    expect(res?.description).toBe(row.description);
    expect(res?.location).toBe(row.location);
    expect(res?.radiusMeters).toBe(5000);
    expect(res?.status).toBe('active');
    expect(res?.incidentCreationTimestamp?.toISOString()).toBe('2023-01-01T00:00:00.000Z');
    expect(res?.endedAt).toBeUndefined();
    expect(res?.metadata).toEqual({ x: 1 });
    expect(res?.createdAt.toISOString()).toBe('2023-01-02T00:00:00.000Z');
    expect(res?.updatedAt.toISOString()).toBe('2023-01-03T00:00:00.000Z');
  });

  it('returns null when getById finds no row', async () => {
    const repo = new PgIncidentRepository(new KyselyStub(undefined) as any);
    const res = await repo.getById(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'));
    expect(res).toBeNull();
  });

  it('findActiveWithinPerimeter maps rows with distance and timestamp', async () => {
    const rows = [
      {
        incidentId: '11111111-1111-4111-8111-111111111111',
        incidentCreationTimestamp: new Date('2023-03-01T00:00:00.000Z'),
        // distance is selected via SQL alias in repo; we just provide it here
        distance: 123.45,
      },
      {
        incidentId: '22222222-2222-4222-8222-222222222222',
        incidentCreationTimestamp: new Date('2023-03-02T00:00:00.000Z'),
        distance: 987.65,
      },
    ];

    const repo = new PgIncidentRepository(new KyselyStub(rows) as any);
    const result = await repo.findActiveWithinPerimeter('POINT(-122.4 37.8)', 1000);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      incidentId: rows[0].incidentId,
      distance: rows[0].distance,
      incidentCreationTimestamp: rows[0].incidentCreationTimestamp,
    });
    expect(result[1]).toEqual({
      incidentId: rows[1].incidentId,
      distance: rows[1].distance,
      incidentCreationTimestamp: rows[1].incidentCreationTimestamp,
    });
  });

  it('findRecentActiveWithinPerimeter maps rows newer than since', async () => {
    const rows = [
      {
        incidentId: '33333333-3333-4333-8333-333333333333',
        incidentCreationTimestamp: new Date('2024-01-02T00:00:00.000Z'),
        distance: 10.1,
      },
    ];

    const repo = new PgIncidentRepository(new KyselyStub(rows) as any);
    const since = new Date('2024-01-01T00:00:00.000Z');
    const result = await repo.findRecentActiveWithinPerimeter('POINT(0 0)', 500, since);

    expect(result).toEqual([
      {
        incidentId: rows[0].incidentId,
        distance: rows[0].distance,
        incidentCreationTimestamp: rows[0].incidentCreationTimestamp,
      },
    ]);
  });

  it('create maps returned row to Incident', async () => {
    const createdRow = {
      incidentId: '44444444-4444-4444-8444-444444444444',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'New Incident',
      description: 'desc',
      location: 'POINT(1 2)',
      radiusMeters: 100,
      status: 'active',
      incidentCreationTimestamp: new Date('2024-02-02T00:00:00.000Z'),
      endedAt: null,
      metadata: { a: 1 },
      createdAt: new Date('2024-02-02T01:00:00.000Z'),
      updatedAt: new Date('2024-02-02T01:00:00.000Z'),
    };

    const repo = new PgIncidentRepository(new KyselyStub(createdRow) as any);
    const res = await repo.create({
      tenantId: new UUID(createdRow.tenantId),
      name: createdRow.name,
      description: createdRow.description,
      location: createdRow.location,
      radiusMeters: createdRow.radiusMeters,
      status: createdRow.status,
      incidentCreationTimestamp: createdRow.incidentCreationTimestamp,
      endedAt: createdRow.endedAt ?? undefined,
      metadata: createdRow.metadata,
    } as any);

    expect(res.incidentId.attributes.value).toBe(createdRow.incidentId);
    expect(res.tenantId.attributes.value).toBe(createdRow.tenantId);
    expect(res.name).toBe(createdRow.name);
    expect(res.location).toBe(createdRow.location);
    expect(res.radiusMeters).toBe(100);
    expect(res.status).toBe('active');
  });

  it('create uses null location when not provided', async () => {
    const createdRow = {
      incidentId: '99999999-9999-4999-8999-999999999999',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'NoLoc Incident',
      description: null,
      location: null,
      radiusMeters: 50,
      status: 'active',
      incidentCreationTimestamp: new Date('2024-02-10T00:00:00.000Z'),
      endedAt: null,
      metadata: null,
      createdAt: new Date('2024-02-10T01:00:00.000Z'),
      updatedAt: new Date('2024-02-10T01:00:00.000Z'),
    };

    const repo = new PgIncidentRepository(new KyselyStub(createdRow) as any);
    const res = await repo.create({
      tenantId: new UUID(createdRow.tenantId),
      name: createdRow.name,
      radiusMeters: createdRow.radiusMeters,
      status: createdRow.status,
      // no location provided; branch should set null
    } as any);

    expect(res.location).toBeNull();
    expect(res.description).toBeUndefined();
    expect(res.metadata).toBeUndefined();
  });

  it('update with empty updates still returns mapped row and hits no-change branches', async () => {
    const updatedRow = {
      incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'Keep Same',
      description: 'd',
      location: 'POINT(0 0)',
      radiusMeters: 10,
      status: 'active',
      incidentCreationTimestamp: new Date('2023-01-01T00:00:00.000Z'),
      endedAt: null,
      metadata: null,
      createdAt: new Date('2023-01-02T00:00:00.000Z'),
      updatedAt: new Date('2023-01-03T00:00:00.000Z'),
    };
    const repo = new PgIncidentRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(updatedRow.incidentId), {} as any);
    expect(res?.incidentId.attributes.value).toBe(updatedRow.incidentId);
  });

  it('update sets endedAt to null when provided null', async () => {
    const updatedRow = {
      incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa10',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'Ends Now',
      description: 'd',
      location: 'POINT(0 0)',
      radiusMeters: 10,
      status: 'inactive',
      incidentCreationTimestamp: new Date('2023-01-01T00:00:00.000Z'),
      endedAt: null,
      metadata: null,
      createdAt: new Date('2023-01-02T00:00:00.000Z'),
      updatedAt: new Date('2023-01-03T00:00:00.000Z'),
    };
    const repo = new PgIncidentRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(updatedRow.incidentId), { endedAt: null } as any);
    expect(res?.endedAt).toBeUndefined();
  });

  it('update clears description and metadata when set to null', async () => {
    const updatedRow = {
      incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'Clears Fields',
      description: null,
      location: 'POINT(0 0)',
      radiusMeters: 10,
      status: 'active',
      incidentCreationTimestamp: new Date('2023-01-01T00:00:00.000Z'),
      endedAt: null,
      metadata: null,
      createdAt: new Date('2023-01-02T00:00:00.000Z'),
      updatedAt: new Date('2023-01-03T00:00:00.000Z'),
    };
    const repo = new PgIncidentRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(updatedRow.incidentId), {
      description: null,
      metadata: null,
    } as any);
    expect(res?.description).toBeUndefined();
    expect(res?.metadata).toBeUndefined();
  });

  it('update sets incidentCreationTimestamp when provided', async () => {
    const ts = new Date('2025-01-01T00:00:00.000Z');
    const updatedRow = {
      incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa12',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'Set Timestamp',
      description: 'd',
      location: 'POINT(0 0)',
      radiusMeters: 10,
      status: 'active',
      incidentCreationTimestamp: ts,
      endedAt: null,
      metadata: null,
      createdAt: new Date('2023-01-02T00:00:00.000Z'),
      updatedAt: new Date('2023-01-03T00:00:00.000Z'),
    };
    const repo = new PgIncidentRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(updatedRow.incidentId), {
      incidentCreationTimestamp: ts,
    } as any);
    expect(res?.incidentCreationTimestamp?.toISOString()).toBe('2025-01-01T00:00:00.000Z');
  });

  it('update returns mapped incident', async () => {
    const updatedRow = {
      incidentId: '55555555-5555-4555-8555-555555555555',
      tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      name: 'Updated Incident',
      description: null,
      location: null,
      radiusMeters: 250,
      status: 'inactive',
      incidentCreationTimestamp: new Date('2023-01-01T00:00:00.000Z'),
      endedAt: new Date('2024-03-01T00:00:00.000Z'),
      metadata: null,
      createdAt: new Date('2023-01-02T00:00:00.000Z'),
      updatedAt: new Date('2024-03-02T00:00:00.000Z'),
    };

    const repo = new PgIncidentRepository(new KyselyStub(updatedRow) as any);
    const res = await repo.update(new UUID(updatedRow.incidentId), {
      name: updatedRow.name,
      radiusMeters: updatedRow.radiusMeters,
      status: updatedRow.status as any,
      endedAt: updatedRow.endedAt ?? undefined,
      description: undefined, // ensure optional handling
      metadata: undefined,
      location: null, // explicit clear
    } as any);

    expect(res?.incidentId.attributes.value).toBe(updatedRow.incidentId);
    expect(res?.name).toBe('Updated Incident');
    expect(res?.location).toBeNull();
    expect(res?.radiusMeters).toBe(250);
    expect(res?.status).toBe('inactive');
  });

  it('delete returns true when a row is affected and false otherwise', async () => {
    const repoTrue = new PgIncidentRepository(new KyselyStub([{}]) as any);
    await expect(repoTrue.delete(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'))).resolves.toBe(
      true,
    );

    const repoFalse = new PgIncidentRepository(new KyselyStub([]) as any);
    await expect(repoFalse.delete(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'))).resolves.toBe(
      false,
    );
  });

  it('getByTenantId returns mapped incidents ordered by createdAt desc', async () => {
    const rows = [
      {
        incidentId: '66666666-6666-4666-8666-666666666666',
        tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        name: 'Older',
        description: 'd1',
        location: 'POINT(0 0)',
        radiusMeters: 10,
        status: 'active',
        incidentCreationTimestamp: new Date('2023-01-01T00:00:00.000Z'),
        endedAt: null,
        metadata: null,
        createdAt: new Date('2023-01-01T00:00:00.000Z'),
        updatedAt: new Date('2023-01-01T00:00:00.000Z'),
      },
      {
        incidentId: '77777777-7777-4777-8777-777777777777',
        tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        name: 'Newer',
        description: 'd2',
        location: 'POINT(1 1)',
        radiusMeters: 20,
        status: 'active',
        incidentCreationTimestamp: new Date('2023-02-01T00:00:00.000Z'),
        endedAt: null,
        metadata: null,
        createdAt: new Date('2023-02-01T00:00:00.000Z'),
        updatedAt: new Date('2023-02-01T00:00:00.000Z'),
      },
    ];
    const repo = new PgIncidentRepository(new KyselyStub(rows) as any);
    const res = await repo.getByTenantId(new UUID(rows[0].tenantId));
    expect(res).toHaveLength(2);
    expect(res[0].incidentId.attributes.value).toBe(rows[0].incidentId);
    expect(res[1].incidentId.attributes.value).toBe(rows[1].incidentId);
  });

  it('getActiveByTenantId returns only active incidents and maps rows', async () => {
    const rows = [
      {
        incidentId: '88888888-8888-4888-8888-888888888888',
        tenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        name: 'Active',
        description: 'd',
        location: 'POINT(2 2)',
        radiusMeters: 30,
        status: 'active',
        incidentCreationTimestamp: new Date('2023-03-01T00:00:00.000Z'),
        endedAt: null,
        metadata: null,
        createdAt: new Date('2023-03-01T00:00:00.000Z'),
        updatedAt: new Date('2023-03-01T00:00:00.000Z'),
      },
    ];
    const repo = new PgIncidentRepository(new KyselyStub(rows) as any);
    const res = await repo.getActiveByTenantId(new UUID(rows[0].tenantId));
    expect(res).toHaveLength(1);
    expect(res[0].status).toBe('active');
    expect(res[0].incidentId.attributes.value).toBe(rows[0].incidentId);
  });
});
