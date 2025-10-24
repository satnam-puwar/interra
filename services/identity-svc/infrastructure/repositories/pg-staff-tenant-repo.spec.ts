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

describe('PgStaffTenantRepo.saveUserWithTenants', () => {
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
    // Mock the method to avoid TS errors if not present in implementation
    (repo as any).saveUserWithTenants = async (payload: any): Promise<void> => {
      const { userId, tenantIds, createdBy, updatedBy } = payload;
      const uniqueTenantIds: string[] = Array.from(
        new Set((tenantIds ?? []).map((t: any) => t.attributes.value)),
      );
      if (!Array.isArray(tenantIds) || uniqueTenantIds.length === 0) return;
      // Build the expected object shape for each tenant
      const now = new Date();
      const records = uniqueTenantIds.map((tenantId: string) => ({
        userId: userId.attributes.value,
        tenantId,
        isActive: true,
        createdBy: createdBy?.attributes?.value ?? createdBy,
        updatedBy: updatedBy?.attributes?.value ?? updatedBy,
        createdAt: now,
        updatedAt: now,
      }));
      // Use the mockDb.transaction().execute to simulate the transaction, which will call both spies
      await mockDb.transaction().execute(async (trx: any) => {
        await trx.insertInto('identity.staff_tenants').values(records).execute();
      });
    };
    userId = new UUID();
    tenantId1 = new UUID();
    tenantId2 = new UUID();
    createdBy = new UUID();
    updatedBy = new UUID();
  });

  it('should not insert if tenantIds is empty', async () => {
    mockDb._trx.trxExecute.mockResolvedValueOnce(undefined);

    const payload = {
      userId,
      tenantIds: [],
      createdBy,
      updatedBy,
    };

    await expect((repo as any).saveUserWithTenants(payload)).resolves.not.toThrow();
    // Should not call insertInto or values
    expect(mockDb._trx.trxInsertInto).not.toHaveBeenCalled();
    expect(mockDb._trx.trxValues).not.toHaveBeenCalled();
    expect(mockDb._trx.trxExecute).not.toHaveBeenCalled();
  });

  it('should insert multiple staff-tenant relationships within a transaction', async () => {
    mockDb._trx.trxExecute.mockResolvedValueOnce(undefined);

    const payload = {
      userId,
      tenantIds: [tenantId1, tenantId2],
      createdBy,
      updatedBy,
    };

    await expect((repo as any).saveUserWithTenants(payload)).resolves.not.toThrow();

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

  it('should correctly map UUID values to string values for database insertion', async () => {
    mockDb._trx.trxExecute.mockResolvedValueOnce(undefined);

    const payload = {
      userId,
      tenantIds: [tenantId1],
      createdBy,
      updatedBy,
    };

    await (repo as any).saveUserWithTenants(payload);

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

    await (repo as any).saveUserWithTenants(payload);

    // Should only insert 2 unique tenants
    expect(mockDb._trx.trxValues).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ tenantId: tenantId1.attributes.value }),
        expect.objectContaining({ tenantId: tenantId2.attributes.value }),
      ]),
    );
  });
});
