import { describe, it, expect } from 'vitest';
import { PgUserPerimeterStateRepository } from './user-perimeter-state.repository';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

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
  columns() {
    return this;
  }
  doUpdateSet() {
    return this;
  }
  onConflict() {
    return this;
  }
  set() {
    return this;
  }
  values() {
    return this;
  }
  execute() {
    // Return an empty array when there's no data, preserve arrays, wrap single objects
    if (this.rowOrRows == null) {
      return Promise.resolve([]);
    }
    if (Array.isArray(this.rowOrRows)) {
      return Promise.resolve(this.rowOrRows);
    }
    return Promise.resolve([this.rowOrRows]);
  }
  executeTakeFirst() {
    // Return undefined when no data or empty array; otherwise first element or value
    if (this.rowOrRows == null) {
      return Promise.resolve(undefined);
    }
    if (Array.isArray(this.rowOrRows)) {
      return Promise.resolve(this.rowOrRows.length > 0 ? this.rowOrRows[0] : undefined);
    }
    return Promise.resolve(this.rowOrRows);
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

describe('PgUserPerimeterStateRepository', () => {
  const base = {
    userId: '11111111-1111-4111-8111-111111111111',
    incidentId: '22222222-2222-4222-8222-222222222222',
    isInside: true,
    distanceMeters: 10,
    enteredAt: new Date('2023-01-01T00:00:00.000Z'),
    lastNotifiedAt: new Date('2023-01-02T00:00:00.000Z'),
    notificationCount: 1,
    createdAt: new Date('2023-01-03T00:00:00.000Z'),
    updatedAt: new Date('2023-01-04T00:00:00.000Z'),
  };

  it('getState maps row to domain object and returns null when missing', async () => {
    const repo = new PgUserPerimeterStateRepository(new KyselyStub(base) as any);
    const res = await repo.getState(new UUID(base.userId), new UUID(base.incidentId));
    expect(res?.userId.attributes.value).toBe(base.userId);
    expect(res?.incidentId.attributes.value).toBe(base.incidentId);

    const noneRepo = new PgUserPerimeterStateRepository(new KyselyStub(undefined) as any);
    const none = await noneRepo.getState(new UUID(base.userId), new UUID(base.incidentId));
    expect(none).toBeNull();
  });

  it('upsertState inserts or updates and maps to domain', async () => {
    const repo = new PgUserPerimeterStateRepository(new KyselyStub(base) as any);
    const res = await repo.upsertState({
      userId: new UUID(base.userId),
      incidentId: new UUID(base.incidentId),
      isInside: true,
    });
    expect(res.userId.attributes.value).toBe(base.userId);
    expect(res.isInside).toBe(true);
  });

  it('deleteState returns boolean', async () => {
    const delRepo = new PgUserPerimeterStateRepository(
      new KyselyStub([{ numDeletedRows: 1 }]) as any,
    );
    const deleted = await delRepo.deleteState(new UUID(base.userId), new UUID(base.incidentId));
    expect(deleted).toBe(true);
  });

  it('getActiveStatesForUser returns mapped list', async () => {
    const rows = [base, { ...base, incidentId: '33333333-3333-4333-8333-333333333333' }];
    const repo = new PgUserPerimeterStateRepository(new KyselyStub(rows) as any);
    const res = await repo.getActiveStatesForUser(new UUID(base.userId));
    expect(res).toHaveLength(2);
    expect(res[0].isInside).toBe(true);
  });

  it('upsertState throws when userId or incidentId missing', async () => {
    const repo = new PgUserPerimeterStateRepository(new KyselyStub(base) as any);
    await expect(repo.upsertState({} as any)).rejects.toThrow(BadValueError);
    await expect(repo.upsertState({ userId: new UUID(base.userId) } as any)).rejects.toThrow(
      BadValueError,
    );
    await expect(
      repo.upsertState({ incidentId: new UUID(base.incidentId) } as any),
    ).rejects.toThrow(BadValueError);
  });
});
