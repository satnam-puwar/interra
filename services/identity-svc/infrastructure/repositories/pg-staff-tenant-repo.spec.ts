import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PgStaffTenantRepo } from './pg-staff-tenant-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

// We'll mock only the Kysely client chain methods we use.
function createMockKysely(): any {
  let selRows: Array<{ id: string }> = [];
  const selExecute = vi.fn(() => selRows);
  const selOrderBy = vi.fn(() => ({ execute: selExecute }));
  const selWhere = vi.fn(() => ({ where: selWhere, orderBy: selOrderBy, execute: selExecute }));
  const selSelect = vi.fn(() => ({ where: selWhere, orderBy: selOrderBy, execute: selExecute }));
  const selectFrom = vi.fn(() => ({ select: selSelect }));
  const executeTakeFirst = vi.fn();
  const returningAll = vi.fn(() => ({ executeTakeFirst }));
  const doUpdateSet = vi.fn(() => ({ returningAll }));
  const columns = vi.fn(() => ({ doUpdateSet }));
  const onConflict = vi.fn(cb => {
    cb({ columns });
    return { returningAll, executeTakeFirst } as any;
  });
  const values = vi.fn(() => ({ onConflict, returningAll, executeTakeFirst }));
  const insertInto = vi.fn(() => ({ values }));
  const delExecute = vi.fn();
  const delWhere = vi.fn(() => ({ where: delWhere, execute: delExecute }));
  const deleteFrom = vi.fn(() => ({ where: delWhere, execute: delExecute }));

  // Mock for transaction support (used by saveStaffTenant)
  const trxExecute = vi.fn();
  const trxReturningAll = vi.fn(() => ({ executeTakeFirst: trxExecute }));
  const trxDoUpdateSet = vi.fn(() => ({ returningAll: trxReturningAll, execute: trxExecute }));
  const trxColumns = vi.fn(() => ({ doUpdateSet: trxDoUpdateSet }));
  const trxOnConflict = vi.fn(cb => {
    cb({ columns: trxColumns });
    return {
      returningAll: trxReturningAll,
      executeTakeFirst: trxExecute,
      execute: trxExecute,
    } as any;
  });
  const trxValues = vi.fn(() => ({ onConflict: trxOnConflict, execute: trxExecute }));
  const trxInsertInto = vi.fn(() => ({ values: trxValues }));
  const trxExecuteCallback = vi.fn(async cb => {
    const trx = { insertInto: trxInsertInto };
    return await cb(trx);
  });
  const transaction = vi.fn(() => ({ execute: trxExecuteCallback }));

  return {
    selectFrom,
    insertInto,
    deleteFrom,
    transaction,
    _fns: { executeTakeFirst, returningAll, doUpdateSet, columns, onConflict, values },
    _del: { deleteFrom, delWhere, delExecute },
    _sel: {
      setRows: (rows: Array<{ id: string }>) => {
        selRows = rows;
      },
      selExecute,
      selOrderBy,
      selWhere,
      selSelect,
      selectFrom,
    },
    _trx: {
      transaction,
      trxExecuteCallback,
      trxInsertInto,
      trxValues,
      trxOnConflict,
      trxColumns,
      trxDoUpdateSet,
      trxReturningAll,
      trxExecute,
    },
  } as any;
}

function buildInput(
  userId: string,
  tenantId: string,
): {
  userId: UUID;
  tenantId: UUID;
  isActive: boolean;
} {
  return {
    userId: new UUID(userId),
    tenantId: new UUID(tenantId),
    isActive: true,
  };
}

describe('PgStaffTenantRepo.save', () => {
  let mockDb: any;
  let repo: PgStaffTenantRepo;
  let userId: string;
  let tenantId: string;
  let actorId: string;

  beforeEach(() => {
    mockDb = createMockKysely();
    repo = new PgStaffTenantRepo(mockDb);
    userId = new UUID().attributes.value;
    tenantId = new UUID().attributes.value;
    actorId = new UUID().attributes.value;
  });

  it('inserts new staff_tenant row and returns mapped assignment', async () => {
    const insertedRow = {
      id: new UUID().attributes.value,
      userId,
      tenantId,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: actorId,
      updatedBy: actorId,
    };
    // First insert returns row
    mockDb._fns.executeTakeFirst.mockResolvedValueOnce(insertedRow);

    const input = buildInput(userId, tenantId);
    const result = await repo.save(input, new UUID(actorId));

    expect(result.attributes.userId.attributes.value).toBe(userId);
    expect(result.attributes.tenantId.attributes.value).toBe(tenantId);
    expect(mockDb.insertInto).toHaveBeenCalledWith('identity.staff_tenants');
  });

  it('updates existing row (reactivation) via upsert and returns mapped assignment', async () => {
    // Upsert always returns a row now (update path)
    const updatedRow = {
      id: new UUID().attributes.value,
      userId,
      tenantId,
      isActive: true, // reactivated
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: actorId,
      updatedBy: actorId,
    };
    mockDb._fns.executeTakeFirst.mockResolvedValueOnce(updatedRow);

    const input = buildInput(userId, tenantId);
    const result = await repo.save(input, new UUID(actorId));

    expect(result.attributes.userId.attributes.value).toBe(userId);
    expect(result.attributes.tenantId.attributes.value).toBe(tenantId);
    // ensure conflict handler configured
    expect(mockDb._fns.columns).toHaveBeenCalled();
    expect(mockDb._fns.doUpdateSet).toHaveBeenCalled();
  });

  it('throws when upsert returns no row (unexpected)', async () => {
    mockDb._fns.executeTakeFirst.mockResolvedValueOnce(undefined);
    const input = buildInput(userId, tenantId);
    await expect(repo.save(input, new UUID(actorId))).rejects.toThrow(
      'Failed to save staff tenant',
    );
  });
});

describe('PgStaffTenantRepo.getAllTenantsAndUpdateStaffTenantTable', () => {
  let mockDb: any;
  let repo: PgStaffTenantRepo;
  const userId = new UUID();
  const defaultTenantId = new UUID().attributes.value;

  beforeEach(() => {
    mockDb = createMockKysely();
    repo = new PgStaffTenantRepo(mockDb);
    mockDb._del.delWhere.mockClear();
    mockDb._del.delExecute.mockClear();
    mockDb._del.deleteFrom.mockClear();
  });

  it('deletes all rows for user when keep list is empty (excluding default tenant)', async () => {
    const keep1 = new UUID().attributes.value;
    const keep2 = new UUID().attributes.value;
    mockDb._sel.setRows([{ id: keep1 }, { id: keep2 }]);
    const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
      userId,
      [],
      defaultTenantId,
      true,
    );

    expect(mockDb.deleteFrom).toHaveBeenCalledWith('identity.staff_tenants');
    expect(mockDb._del.delWhere).toHaveBeenCalledTimes(3);
    expect(mockDb._del.delWhere).toHaveBeenNthCalledWith(1, 'userId', '=', userId.attributes.value);
    expect(mockDb._del.delWhere).toHaveBeenNthCalledWith(2, 'tenantId', '!=', defaultTenantId);
    expect(mockDb._del.delWhere).toHaveBeenNthCalledWith(3, 'tenantId', 'not in', [keep1, keep2]);
    expect(mockDb._del.delExecute).toHaveBeenCalledTimes(1);
    expect(result).toEqual([keep1, keep2]);
  });

  it('deletes rows NOT IN provided tenant ids when keep list is non-empty (excluding default tenant)', async () => {
    const keep1 = new UUID();
    const keep2 = new UUID();

    await repo.getAllTenantsAndUpdateStaffTenantTable(
      userId,
      [keep1, keep2],
      defaultTenantId,
      false,
    );

    expect(mockDb.deleteFrom).toHaveBeenCalledWith('identity.staff_tenants');
    expect(mockDb._del.delWhere).toHaveBeenCalledTimes(3);
    expect(mockDb._del.delWhere).toHaveBeenNthCalledWith(1, 'userId', '=', userId.attributes.value);
    expect(mockDb._del.delWhere).toHaveBeenNthCalledWith(2, 'tenantId', '!=', defaultTenantId);
    expect(mockDb._del.delWhere).toHaveBeenNthCalledWith(3, 'tenantId', 'not in', [
      keep1.attributes.value,
      keep2.attributes.value,
    ]);
    expect(mockDb._del.delExecute).toHaveBeenCalledTimes(1);
  });
});

describe('PgStaffTenantRepo.saveStaffTenant', () => {
  let mockDb: any;
  let repo: PgStaffTenantRepo;
  let userId: UUID;
  let tenantId1: UUID;
  let tenantId2: UUID;
  let createdBy: UUID;
  let updatedBy: UUID;

  beforeEach(() => {
    mockDb = createMockKysely();
    repo = new PgStaffTenantRepo(mockDb);
    userId = new UUID();
    tenantId1 = new UUID();
    tenantId2 = new UUID();
    createdBy = new UUID();
    updatedBy = new UUID();
  });

  it('should insert multiple staff-tenant relationships within a transaction', async () => {
    mockDb._trx.trxExecute.mockResolvedValueOnce(undefined);

    const payload = {
      userId,
      tenantIds: [tenantId1, tenantId2],
      createdBy,
      updatedBy,
    };

    await expect(repo.saveStaffTenant(payload)).resolves.not.toThrow();

    // Verify transaction was initiated
    expect(mockDb.transaction).toHaveBeenCalledTimes(1);
    expect(mockDb._trx.trxExecuteCallback).toHaveBeenCalledTimes(1);

    // Verify insert was called within transaction
    expect(mockDb._trx.trxInsertInto).toHaveBeenCalledWith('identity.staff_tenants');
    expect(mockDb._trx.trxValues).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          userId: userId.attributes.value,
          tenantId: tenantId1.attributes.value,
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
        }),
        expect.objectContaining({
          userId: userId.attributes.value,
          tenantId: tenantId2.attributes.value,
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
        }),
      ]),
    );
    expect(mockDb._trx.trxExecute).toHaveBeenCalledTimes(1);
  });

  it('should handle transaction errors appropriately', async () => {
    const errorMessage = 'Database transaction failed';
    mockDb._trx.trxExecute.mockRejectedValueOnce(new Error(errorMessage));

    const payload = {
      userId,
      tenantIds: [tenantId1],
      createdBy,
      updatedBy,
    };

    await expect(repo.saveStaffTenant(payload)).rejects.toThrow(errorMessage);
  });

  it('should correctly map UUID values to string values for database insertion', async () => {
    mockDb._trx.trxExecute.mockResolvedValueOnce(undefined);

    const payload = {
      userId,
      tenantIds: [tenantId1],
      createdBy,
      updatedBy,
    };

    await repo.saveStaffTenant(payload);

    expect(mockDb._trx.trxValues).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          userId: userId.attributes.value,
          tenantId: tenantId1.attributes.value,
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
          createdAt: expect.any(Date),
          updatedAt: expect.any(Date),
        }),
      ]),
    );
  });

  it('should deduplicate tenant IDs before insertion', async () => {
    mockDb._trx.trxExecute.mockResolvedValueOnce(undefined);

    const payload = {
      userId,
      tenantIds: [tenantId1, tenantId1, tenantId2], // Duplicate tenantId1
      createdBy,
      updatedBy,
    };

    await repo.saveStaffTenant(payload);

    // Should only insert 2 unique tenants
    expect(mockDb._trx.trxValues).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ tenantId: tenantId1.attributes.value }),
        expect.objectContaining({ tenantId: tenantId2.attributes.value }),
      ]),
    );
  });
});
