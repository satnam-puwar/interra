import { describe, it, expect } from 'vitest';
import { PgUserPerimeterStateRepository } from '../infrastructure/repositories/user-perimeter-state.repository.js';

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

describe('PgUserPerimeterStateRepository', () => {
  const base = {
    userId: 'u1',
    incidentId: 'i1',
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
    const res = await repo.getState('u1', 'i1');
    expect(res?.userId).toBe('u1');
    expect(res?.incidentId).toBe('i1');

    const noneRepo = new PgUserPerimeterStateRepository(new KyselyStub(undefined) as any);
    const none = await noneRepo.getState('u1', 'i1');
    expect(none).toBeNull();
  });

  it('upsertState inserts or updates and maps to domain', async () => {
    const repo = new PgUserPerimeterStateRepository(new KyselyStub(base) as any);
    const res = await repo.upsertState({ userId: 'u1', incidentId: 'i1', isInside: true });
    expect(res.userId).toBe('u1');
    expect(res.isInside).toBe(true);
  });

  it('deleteState returns boolean', async () => {
    const delRepo = new PgUserPerimeterStateRepository(new KyselyStub([1]) as any);
    const deleted = await delRepo.deleteState('u1', 'i1');
    expect(deleted).toBe(true);
  });

  it('getActiveStatesForUser returns mapped list', async () => {
    const rows = [base, { ...base, incidentId: 'i2' }];
    const repo = new PgUserPerimeterStateRepository(new KyselyStub(rows) as any);
    const res = await repo.getActiveStatesForUser('u1');
    expect(res).toHaveLength(2);
    expect(res[0].isInside).toBe(true);
  });

  it('upsertState throws when userId or incidentId missing', async () => {
    const repo = new PgUserPerimeterStateRepository(new KyselyStub(base) as any);
    await expect(repo.upsertState({} as any)).rejects.toThrow('required for upsertState');
    await expect(repo.upsertState({ userId: 'u1' } as any)).rejects.toThrow(
      'required for upsertState',
    );
    await expect(repo.upsertState({ incidentId: 'i1' } as any)).rejects.toThrow(
      'required for upsertState',
    );
  });
});
