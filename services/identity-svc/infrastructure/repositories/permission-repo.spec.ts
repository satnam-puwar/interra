import { describe, it, expect, beforeEach } from 'vitest';
import { PermissionRepository } from './permission-repo';
import type { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';

function mockDb(returnValue: any): Kysely<any> {
  return {
    selectFrom: (): any => ({
      innerJoin: (): any => ({
        select: (): any => ({
          where: (): any => ({
            where: (): any => ({
              where: (): any => ({
                execute: async (): Promise<any> => await returnValue,
              }),
            }),
          }),
        }),
      }),
    }),
  } as unknown as Kysely<any>;
}

describe('PermissionRepository', () => {
  let db: Kysely<any>;
  let repo: PermissionRepository;

  beforeEach((): void => {
    db = mockDb([
      {
        id: 'perm-1',
        name: 'Permission 1',
        description: 'desc',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: 'user-1',
        updatedBy: 'user-1',
      },
    ]);
    repo = new PermissionRepository(db);
  });

  it('returns permissions for role', async (): Promise<void> => {
    const roleId = new UUID();
    const result = await repo.getPermissionsByRoleId(roleId);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('perm-1');
    expect(result[0].name).toBe('Permission 1');
  });
});
