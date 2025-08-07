import type { MockedObject, MockedFunction } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import type { Kysely } from 'kysely';
import { PgUserRoleRepo } from './pg-user-role-repo';
import { Role } from '@domain/entities/role';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

// Mock Kysely query builder interfaces
interface MockInsertQueryBuilder {
  values: MockedFunction<any>;
  onConflict: MockedFunction<any>;
  execute: MockedFunction<any>;
}

interface MockSelectQueryBuilder {
  innerJoin: MockedFunction<any>;
  select: MockedFunction<any>;
  where: MockedFunction<any>;
  execute: MockedFunction<any>;
}

interface MockUpdateQueryBuilder {
  set: MockedFunction<any>;
  where: MockedFunction<any>;
  execute: MockedFunction<any>;
}

interface MockConflictQueryBuilder {
  columns: MockedFunction<any>;
  doUpdateSet: MockedFunction<any>;
}

function createMockRole(overrides: Partial<{
  name: string;
  description: string | null;
  moduleId: UUID;
  isActive: boolean;
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
}> = {}): Role {
  const moduleId = overrides.moduleId ?? new UUID();
  const createdBy = overrides.createdBy ?? new UUID();
  const updatedBy = overrides.updatedBy ?? new UUID();

  return new Role({
    name: overrides.name ?? 'Test Role',
    description: overrides.description !== undefined ? overrides.description : 'Test role description',
    moduleId: moduleId,
    isActive: overrides.isActive ?? true,
  }, {
    id: overrides.id ?? new UUID(),
    createdAt: overrides.createdAt ?? new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: overrides.updatedAt ?? new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

describe('PgUserRoleRepo', () => {
  let mockClient: MockedObject<Kysely<IdentityDatabase>>;
  let mockInsertBuilder: MockInsertQueryBuilder;
  let mockSelectBuilder: MockSelectQueryBuilder;
  let mockUpdateBuilder: MockUpdateQueryBuilder;
  let mockConflictBuilder: MockConflictQueryBuilder;
  let repo: PgUserRoleRepo;

  beforeEach(() => {
    // Create mock query builders
    mockInsertBuilder = {
      values: vi.fn().mockReturnThis(),
      onConflict: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue(undefined),
    };

    mockSelectBuilder = {
      innerJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue([]),
    };

    mockUpdateBuilder = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue(undefined),
    };

    mockConflictBuilder = {
      columns: vi.fn().mockReturnThis(),
      doUpdateSet: vi.fn().mockReturnThis(),
    };

    // Setup the conflict builder chain
    mockInsertBuilder.onConflict.mockImplementation((callback :any) => {
      callback(mockConflictBuilder);
      return mockInsertBuilder;
    });

    // Create mock Kysely client
    mockClient = {
      insertInto: vi.fn().mockReturnValue(mockInsertBuilder),
      selectFrom: vi.fn().mockReturnValue(mockSelectBuilder),
      updateTable: vi.fn().mockReturnValue(mockUpdateBuilder),
    } as any;

    repo = new PgUserRoleRepo(mockClient);
  });

  describe('saveUserRoles', () => {
    it('should save user roles successfully', async () => {
      const userId = new UUID();
      const createdBy = new UUID();
      const roles = [
        createMockRole({ name: 'Admin Role' }),
        createMockRole({ name: 'User Role' }),
      ];

      await repo.saveUserRoles(userId, roles, createdBy);

      expect(mockClient.insertInto).toHaveBeenCalledWith('identity.user_roles');
      expect(mockInsertBuilder.values).toHaveBeenCalledWith([
        {
          userId: userId.attributes.value,
          roleId: roles[0].id.attributes.value,
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: createdBy.attributes.value,
        },
        {
          userId: userId.attributes.value,
          roleId: roles[1].id.attributes.value,
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: createdBy.attributes.value,
        },
      ]);
      expect(mockInsertBuilder.onConflict).toHaveBeenCalled();
      expect(mockConflictBuilder.columns).toHaveBeenCalledWith(['userId', 'roleId']);
      expect(mockConflictBuilder.doUpdateSet).toHaveBeenCalledWith({
        isActive: true,
        updatedAt: expect.any(Date),
        updatedBy: createdBy.attributes.value,
      });
      expect(mockInsertBuilder.execute).toHaveBeenCalled();
    });

    it('should return early when no roles provided', async () => {
      const userId = new UUID();
      const createdBy = new UUID();
      const roles: Role[] = [];

      await repo.saveUserRoles(userId, roles, createdBy);

      expect(mockClient.insertInto).not.toHaveBeenCalled();
      expect(mockInsertBuilder.execute).not.toHaveBeenCalled();
    });

    it('should handle database errors', async () => {
      const userId = new UUID();
      const createdBy = new UUID();
      const roles = [createMockRole()];
      const dbError = new Error('Database connection failed');

      mockInsertBuilder.execute.mockRejectedValue(dbError);

      await expect(repo.saveUserRoles(userId, roles, createdBy)).rejects.toThrow(dbError);
    });
  });

  describe('getUserRoles', () => {
    it('should retrieve user roles successfully', async () => {
      const userId = new UUID();
      const roleId1 = new UUID();
      const roleId2 = new UUID();
      const moduleId1 = new UUID();
      const moduleId2 = new UUID();
      const createdBy = new UUID();
      const updatedBy = new UUID();

      const mockDbRoles = [
        {
          id: roleId1.attributes.value,
          name: 'Admin Role',
          description: 'Administrator role',
          moduleId: moduleId1.attributes.value,
          isActive: true,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedAt: new Date('2024-01-02T00:00:00.000Z'),
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
        },
        {
          id: roleId2.attributes.value,
          name: 'User Role',
          description: null,
          moduleId: moduleId2.attributes.value,
          isActive: true,
          createdAt: new Date('2024-01-03T00:00:00.000Z'),
          updatedAt: new Date('2024-01-04T00:00:00.000Z'),
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
        },
      ];

      mockSelectBuilder.execute.mockResolvedValue(mockDbRoles);

      const result = await repo.getUserRoles(userId);

      expect(mockClient.selectFrom).toHaveBeenCalledWith('identity.user_roles');
      expect(mockSelectBuilder.innerJoin).toHaveBeenCalledWith(
        'identity.roles',
        'identity.user_roles.roleId',
        'identity.roles.id'
      );
      expect(mockSelectBuilder.select).toHaveBeenCalledWith([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ]);
      expect(mockSelectBuilder.where).toHaveBeenCalledWith(
        'identity.user_roles.userId',
        '=',
        userId.attributes.value
      );
      expect(mockSelectBuilder.where).toHaveBeenCalledWith(
        'identity.user_roles.isActive',
        '=',
        true
      );
      expect(mockSelectBuilder.where).toHaveBeenCalledWith(
        'identity.roles.isActive',
        '=',
        true
      );
      expect(mockSelectBuilder.execute).toHaveBeenCalled();

      expect(result).toHaveLength(2);
      expect(result[0]).toBeInstanceOf(Role);
      expect(result[0].attributes.name).toBe('Admin Role');
      expect(result[0].attributes.description).toBe('Administrator role');
      expect(result[0].id.attributes.value).toBe(roleId1.attributes.value);

      expect(result[1]).toBeInstanceOf(Role);
      expect(result[1].attributes.name).toBe('User Role');
      expect(result[1].attributes.description).toBeNull();
      expect(result[1].id.attributes.value).toBe(roleId2.attributes.value);
    });

    it('should return empty array when no roles found', async () => {
      const userId = new UUID();
      mockSelectBuilder.execute.mockResolvedValue([]);

      const result = await repo.getUserRoles(userId);

      expect(result).toEqual([]);
      expect(mockSelectBuilder.execute).toHaveBeenCalled();
    });



    it('should handle database errors', async () => {
      const userId = new UUID();
      const dbError = new Error('Database query failed');

      mockSelectBuilder.execute.mockRejectedValue(dbError);

      await expect(repo.getUserRoles(userId)).rejects.toThrow(dbError);
    });
  });

  describe('removeUserRoles', () => {
    it('should remove user roles successfully', async () => {
      const userId = new UUID();
      const roleIds = [new UUID(), new UUID()];

      await repo.removeUserRoles(userId, roleIds, new UUID());

      expect(mockClient.updateTable).toHaveBeenCalledWith('identity.user_roles');
      expect(mockUpdateBuilder.set).toHaveBeenCalledWith({
        isActive: false,
        updatedAt: expect.any(Date),
        updatedBy: expect.any(String),
      });
      expect(mockUpdateBuilder.where).toHaveBeenCalledWith(
        'userId',
        '=',
        userId.attributes.value
      );
      expect(mockUpdateBuilder.where).toHaveBeenCalledWith(
        'roleId',
        'in',
        roleIds.map(id => id.attributes.value)
      );
      expect(mockUpdateBuilder.execute).toHaveBeenCalled();
    });

    it('should return early when no role IDs provided', async () => {
      const userId = new UUID();
      const roleIds: UUID[] = [];

      await repo.removeUserRoles(userId, roleIds, new UUID());

      expect(mockClient.updateTable).not.toHaveBeenCalled();
      expect(mockUpdateBuilder.execute).not.toHaveBeenCalled();
    });

    it('should handle single role ID', async () => {
      const userId = new UUID();
      const roleIds = [new UUID()];

      await repo.removeUserRoles(userId, roleIds, new UUID());

      expect(mockClient.updateTable).toHaveBeenCalledWith('identity.user_roles');
      expect(mockUpdateBuilder.where).toHaveBeenCalledWith(
        'roleId',
        'in',
        [roleIds[0].attributes.value]
      );
      expect(mockUpdateBuilder.execute).toHaveBeenCalled();
    });

    it('should handle database errors', async () => {
      const userId = new UUID();
      const roleIds = [new UUID()];
      const dbError = new Error('Database update failed');

      mockUpdateBuilder.execute.mockRejectedValue(dbError);

      await expect(repo.removeUserRoles(userId, roleIds, new UUID())).rejects.toThrow(dbError);
    });
  });
});