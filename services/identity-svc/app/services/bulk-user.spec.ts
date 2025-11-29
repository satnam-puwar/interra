import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BulkUserService } from './bulk-user';
import type { BulkUserInput } from '@app/dtos/bulk-user';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';

// Minimal principal stub
const principal: Principal = {
  authenticated: true,
  userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
  tenantId: new UUID('67498291-cd19-4d59-a9a9-826c467812de'),
};

interface ServiceMocks {
  authz: { enforceOrThrow: ReturnType<typeof vi.fn>; can: ReturnType<typeof vi.fn> };
  userRepo: { getByEmails: ReturnType<typeof vi.fn>; getByUsernames: ReturnType<typeof vi.fn> };
  roleRepo: { getRolesByNames: ReturnType<typeof vi.fn> };
  groupRepo: { getByNames: ReturnType<typeof vi.fn> };
}

function makeService(
  mocks?: Partial<{
    authz: ServiceMocks['authz'];
    userRepo: ServiceMocks['userRepo'];
    roleRepo: ServiceMocks['roleRepo'];
    groupRepo: ServiceMocks['groupRepo'];
  }>,
): { svc: BulkUserService } & ServiceMocks {
  const authz = mocks?.authz ?? { enforceOrThrow: vi.fn().mockResolvedValue(undefined), can: vi.fn() };
  const userRepo = (mocks?.userRepo ?? {
    getByEmails: vi.fn().mockResolvedValue([]),
    getByUsernames: vi.fn().mockResolvedValue([]),
  }) as any;
  const roleRepo = (mocks?.roleRepo ?? { getRolesByNames: vi.fn().mockResolvedValue([]) }) as any;
  const groupRepo = (mocks?.groupRepo ?? { getByNames: vi.fn().mockResolvedValue([]) }) as any;
  const svc = new BulkUserService(authz, userRepo, roleRepo, groupRepo);
  return { svc, authz, userRepo, roleRepo, groupRepo };
}

const tenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

describe('BulkUserService.validateBulkUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls authorization with correct parameters', async () => {
    const { svc, authz } = makeService();
    const input: BulkUserInput[] = [
      {
        firstName: 'Alice',
        lastName: 'Adams',
        email: 'alice@example.com',
        username: 'alice.adams',
        roles: [],
        groups: [],
      },
    ];

    await svc.validateBulkUsers(input, tenantId, principal);

    expect(authz.enforceOrThrow).toHaveBeenCalledTimes(1);
    const [[calledPrincipal, action, resource]] = (authz.enforceOrThrow as any).mock.calls;
    expect(calledPrincipal).toBe(principal);
    expect(action).toBe('user:create');
    expect(resource).toMatchObject({ kind: 'user', tenant: tenantId, service: expect.any(String) });
  });

  it('returns empty response for empty payload', async () => {
    const { svc, userRepo, roleRepo, groupRepo } = makeService();
    const result = await svc.validateBulkUsers([], tenantId, principal);
    expect(result.totalProcessed).toBe(0);
    expect(result.errorCount).toBe(0);
    expect(result.successCount).toBe(0);
    expect(result.errors).toHaveLength(0);
    expect(result.results).toHaveLength(0);
    expect(result.normalizedRows).toHaveLength(0);
    // No downstream repo calls since no rows to process
    expect(userRepo.getByEmails).not.toHaveBeenCalled();
    expect(userRepo.getByUsernames).not.toHaveBeenCalled();
    expect(roleRepo.getRolesByNames).not.toHaveBeenCalled();
    expect(groupRepo.getByNames).not.toHaveBeenCalled();
  });

  it('returns all success for valid unique rows with existing roles/groups', async () => {
    const { svc, userRepo, roleRepo, groupRepo } = makeService({
      roleRepo: { getRolesByNames: vi.fn().mockResolvedValue([{ attributes: { name: 'Admin' } }]) },
      groupRepo: { getByNames: vi.fn().mockResolvedValue([{ attributes: { name: 'Ops' } }]) },
    });

    const input: BulkUserInput[] = [
      {
        firstName: 'Alice',
        lastName: 'Adams',
        email: 'alice@example.com',
        username: 'alice.adams',
        roles: ['Admin'],
        groups: ['Ops'],
      },
      {
        firstName: 'Bob',
        lastName: 'Baker',
        email: 'bob@example.com',
        username: 'bob_baker',
        roles: ['Admin'],
        groups: ['Ops'],
      },
    ];

    const result = await svc.validateBulkUsers(input, tenantId, principal);

    expect(userRepo.getByEmails).toHaveBeenCalledTimes(1);
    expect(userRepo.getByUsernames).toHaveBeenCalledTimes(1);
    expect(roleRepo.getRolesByNames).toHaveBeenCalledWith(['Admin'], tenantId);
    expect(groupRepo.getByNames).toHaveBeenCalledWith(['Ops'], tenantId);

    expect(result.totalProcessed).toBe(2);
    expect(result.successCount).toBe(2);
    expect(result.errorCount).toBe(0);
    expect(result.errors).toHaveLength(0);
    expect(result.results.map(r => r.success)).toEqual([true, true]);
    expect(result.normalizedRows).toBeDefined();
    expect(result.normalizedRows!.map(r => r.emailLower)).toEqual(['alice@example.com', 'bob@example.com']);
  });

  it('reports duplicate email and username within payload for second row', async () => {
    const { svc } = makeService();

    const input: BulkUserInput[] = [
      {
        firstName: 'Alice',
        lastName: 'Adams',
        email: 'dup@example.com',
        username: 'dupuser',
        roles: [],
        groups: [],
      },
      {
        firstName: 'Alex',
        lastName: 'Avery',
        email: 'dup@example.com',
        username: 'dupuser',
        roles: [],
        groups: [],
      },
    ];

    const result = await svc.validateBulkUsers(input, tenantId, principal);
    // Two duplicate errors (email + username) but only one failing row
    const duplicateErrors = result.errors.filter(e => e.type === 'DUPLICATE_IN_PAYLOAD');
    expect(duplicateErrors).toHaveLength(2);
    expect(new Set(duplicateErrors.map(e => e.rowNumber))).toEqual(new Set([2]));
    expect(result.successCount).toBe(1);
    expect(result.errorCount).toBe(1);
    const resultsByRow = Object.fromEntries(result.results.map(r => [r.rowNumber, r.success]));
    expect(resultsByRow[1]).toBe(true);
    expect(resultsByRow[2]).toBe(false);
  });

  it('reports existing database email and username conflicts', async () => {
    const existingEmail = 'taken@example.com';
    const existingUsername = 'takenuser';

    const { svc } = makeService({
      userRepo: {
        getByEmails: vi.fn().mockResolvedValue([{ attributes: { email: existingEmail } }]),
        getByUsernames: vi.fn().mockResolvedValue([{ attributes: { username: existingUsername } }]),
      },
    });

    const input: BulkUserInput[] = [
      {
        firstName: 'Alice',
        lastName: 'Adams',
        email: existingEmail,
        username: 'alice_unique',
        roles: [],
        groups: [],
      },
      {
        firstName: 'Bob',
        lastName: 'Baker',
        email: 'bob@example.com',
        username: existingUsername,
        roles: [],
        groups: [],
      },
    ];

    const result = await svc.validateBulkUsers(input, tenantId, principal);
    const emailErr = result.errors.find(e => e.type === 'EMAIL_ALREADY_EXISTS');
    const userErr = result.errors.find(e => e.type === 'USERNAME_ALREADY_EXISTS');
    expect(emailErr?.rowNumber).toBe(1);
    expect(userErr?.rowNumber).toBe(2);
    expect(result.errorCount).toBe(2);
    expect(result.successCount).toBe(0);
    const successes = result.results.map(r => r.success);
    expect(successes).toEqual([false, false]);
  });

  it('reports missing roles and groups', async () => {
    const { svc } = makeService({
      roleRepo: { getRolesByNames: vi.fn().mockResolvedValue([]) },
      groupRepo: { getByNames: vi.fn().mockResolvedValue([]) },
    });

    const input: BulkUserInput[] = [
      {
        firstName: 'Charlie',
        lastName: 'Clark',
        email: 'charlie@example.com',
        username: 'charlie_c',
        roles: ['Admin', 'Viewer'],
        groups: ['Ops', 'Field'],
      },
    ];

    const result = await svc.validateBulkUsers(input, tenantId, principal);
    const roleErrors = result.errors.filter(e => e.type === 'ROLE_NOT_FOUND');
    const groupErrors = result.errors.filter(e => e.type === 'GROUP_NOT_FOUND');
    expect(roleErrors.map(e => e.message)).toContain("Role 'Admin' not found or not accessible to tenant");
    expect(roleErrors.map(e => e.message)).toContain("Role 'Viewer' not found or not accessible to tenant");
    expect(groupErrors.map(e => e.message)).toContain("Group 'Ops' not found in tenant");
    expect(groupErrors.map(e => e.message)).toContain("Group 'Field' not found in tenant");
    expect(result.errorCount).toBe(1); // single row has errors
    expect(result.successCount).toBe(0);
    expect(result.results[0].success).toBe(false);
  });
});
