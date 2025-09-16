import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { RoleValidator } from './role.validator';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { Role } from '@domain/entities';

function createMockRole(): Role {
  return new Role(
    {
      name: 'Test Role',
      description: 'A test role',
      moduleId: new UUID(),
      isActive: true,
    },
    {
      id: new UUID(),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

describe('RoleValidator', () => {
  let roleValidator: RoleValidator;
  let mockRoleRepo: MockedObject<IRoleRepository>;

  beforeEach(() => {
    mockRoleRepo = {
      getById: vi.fn(),
      getByName: vi.fn(),
      getRolesByNames: vi.fn(),
      getRolesByTenant: vi.fn(),
      getRoleById: vi.fn(),
    } as MockedObject<IRoleRepository>;

    roleValidator = new RoleValidator(mockRoleRepo);
  });

  describe('validateRoleIds', () => {
    const tenantId = new UUID();
    const roleId1 = new UUID();
    const roleId2 = new UUID();

    it('should return early if no roleIds provided', async () => {
      await roleValidator.validateRoleIds(undefined, tenantId);
      await roleValidator.validateRoleIds([], tenantId);

      expect(mockRoleRepo.getRoleById).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if tenantId is not provided', async () => {
      await expect(roleValidator.validateRoleIds([roleId1])).rejects.toThrow(
        new NotFoundError('TenantId is required for role validation'),
      );

      expect(mockRoleRepo.getRoleById).not.toHaveBeenCalled();
    });

    it('should validate all roleIds successfully', async () => {
      const mockRole = createMockRole();
      mockRoleRepo.getRoleById.mockResolvedValue(mockRole);

      await roleValidator.validateRoleIds([roleId1, roleId2], tenantId);

      expect(mockRoleRepo.getRoleById).toHaveBeenCalledTimes(2);
      expect(mockRoleRepo.getRoleById).toHaveBeenCalledWith(tenantId, roleId1);
      expect(mockRoleRepo.getRoleById).toHaveBeenCalledWith(tenantId, roleId2);
    });

    it('should throw NotFoundError if any roleId is not found', async () => {
      const mockRole = createMockRole();
      mockRoleRepo.getRoleById.mockResolvedValueOnce(mockRole).mockResolvedValueOnce(null);

      await expect(roleValidator.validateRoleIds([roleId1, roleId2], tenantId)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockRoleRepo.getRoleById).toHaveBeenCalledTimes(2);
    });

    it('should throw NotFoundError with correct message for missing roles', async () => {
      mockRoleRepo.getRoleById.mockResolvedValue(null);

      await expect(roleValidator.validateRoleIds([roleId1], tenantId)).rejects.toThrow(
        `Roles not found: ${roleId1.attributes.value}`,
      );
    });

    it('should throw NotFoundError with multiple missing role IDs', async () => {
      mockRoleRepo.getRoleById.mockResolvedValue(null);

      await expect(roleValidator.validateRoleIds([roleId1, roleId2], tenantId)).rejects.toThrow(
        `Roles not found: ${roleId1.attributes.value}, ${roleId2.attributes.value}`,
      );
    });
  });
});
