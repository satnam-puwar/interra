import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PgStaffTenantRepo } from './pg-staff-tenant-repo';
import { StaffTenant } from '@domain/entities/staff-tenant';
import { UUID } from '@intterra/shared-domain/value-objects';

// We'll mock only the Kysely client chain methods we use.
function createMockKysely(): any {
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
  return {
    insertInto,
    _fns: { executeTakeFirst, returningAll, doUpdateSet, columns, onConflict, values },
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

  it('updates existing row (reactivation) via upsert and returns mapped entity', async () => {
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

    const entity = buildStaffTenant(userId, tenantId, actorId);
    const result = await repo.save(entity);

    expect(result.attributes.userId.attributes.value).toBe(userId);
    expect(result.attributes.tenantId.attributes.value).toBe(tenantId);
    // ensure conflict handler configured
    expect(mockDb._fns.columns).toHaveBeenCalled();
    expect(mockDb._fns.doUpdateSet).toHaveBeenCalled();
  });

  it('throws when upsert returns no row (unexpected)', async () => {
    mockDb._fns.executeTakeFirst.mockResolvedValueOnce(undefined);
    const entity = buildStaffTenant(userId, tenantId, actorId);
    await expect(repo.save(entity)).rejects.toThrow('Failed to save staff tenant');
  });
});
