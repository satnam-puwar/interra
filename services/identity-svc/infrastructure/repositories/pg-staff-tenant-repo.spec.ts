import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PgStaffTenantRepo } from './pg-staff-tenant-repo';
import { StaffTenant } from '@domain/entities/staff-tenant';
import { UUID } from '@intterra/shared-domain/value-objects';

// We'll mock only the Kysely client chain methods we use.
function createMockKysely(): any {
  const executeTakeFirst = vi.fn();
  const returningAll = vi.fn(() => ({ executeTakeFirst }));
  const doNothing = vi.fn(() => ({ returningAll }));
  const columns = vi.fn(() => ({ doNothing }));
  const onConflict = vi.fn(cb => {
    // simulate builder object passed to callback with columns method
    cb({ columns });
    return { returningAll, executeTakeFirst } as any;
  });
  const values = vi.fn(() => ({ onConflict, returningAll, executeTakeFirst }));
  const insertInto = vi.fn(() => ({ values }));

  const selectExecute = vi.fn();
  const where2 = vi.fn(() => ({ executeTakeFirst: selectExecute }));
  const where1 = vi.fn(() => ({ where: where2 }));
  const selectAll = vi.fn(() => ({ where: where1 }));
  const selectFrom = vi.fn(() => ({ selectAll }));

  return {
    insertInto,
    selectFrom,
    _fns: {
      executeTakeFirst,
      returningAll,
      doNothing,
      columns,
      onConflict,
      values,
      selectExecute,
      where1,
      where2,
      selectAll,
    },
  } as any;
}

function buildStaffTenant(userId: string, tenantId: string, actorId: string): StaffTenant {
  return new StaffTenant(
    {
      userId: new UUID(userId),
      tenantId: new UUID(tenantId),
      isActive: true,
    },
    {
      createdBy: new UUID(actorId),
      updatedBy: new UUID(actorId),
    },
  );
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

  it('inserts new staff_tenant row and returns mapped entity', async () => {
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

    const entity = buildStaffTenant(userId, tenantId, actorId);
    const result = await repo.save(entity);

    expect(result.attributes.userId.attributes.value).toBe(userId);
    expect(result.attributes.tenantId.attributes.value).toBe(tenantId);
    expect(mockDb.insertInto).toHaveBeenCalledWith('identity.staff_tenants');
  });

  it('on conflict fetches existing row and returns mapped entity', async () => {
    // First executeTakeFirst (insert) returns undefined to simulate conflict
    mockDb._fns.executeTakeFirst.mockResolvedValueOnce(undefined);

    const existingRow = {
      id: new UUID().attributes.value,
      userId,
      tenantId,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: actorId,
      updatedBy: actorId,
    };
    // Second execute (select) returns existing row
    mockDb._fns.selectExecute.mockResolvedValueOnce(existingRow);

    const entity = buildStaffTenant(userId, tenantId, actorId);
    const result = await repo.save(entity);

    expect(result.attributes.userId.attributes.value).toBe(userId);
    expect(result.attributes.tenantId.attributes.value).toBe(tenantId);
    expect(mockDb.selectFrom).toHaveBeenCalledWith('identity.staff_tenants');
  });

  it('throws when neither inserted nor existing row found', async () => {
    mockDb._fns.executeTakeFirst.mockResolvedValueOnce(undefined); // insert does nothing
    mockDb._fns.selectExecute.mockResolvedValueOnce(undefined); // select returns nothing

    const entity = buildStaffTenant(userId, tenantId, actorId);
    await expect(repo.save(entity)).rejects.toThrow('Failed to save staff tenant');
  });
});
