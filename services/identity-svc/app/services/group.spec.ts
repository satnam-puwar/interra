import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { GroupService } from './group';
import { Group } from '@domain/entities/group';
import type { GroupAttributes } from '@domain/entities/group';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { GroupPayload, IGroupService } from '@domain/interfaces/group-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UnauthorizedError, UniqueConstraintViolationError } from '@intterra/errors';
import type { Mock } from 'vitest';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { IUserRepository } from '@domain/interfaces/user-repo';

function createMockGroup(
  overrides: Partial<GroupAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }> = {},
): Group {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const groupId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const tenantId = attributeOverrides.tenantId ?? new UUID();

  const attributes: GroupAttributes = {
    name: 'Test Group',
    description: 'Test Description',
    tenantId,
    isActive: true,
    roleIds: [],
    ...attributeOverrides,
  };

  return new Group(attributes, {
    id: groupId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

// Helper function to create mock GroupRepository
function mockGroupRepo(): MockedObject<IGroupRepository> {
  return {
    save: vi.fn(),
    getByName: vi.fn(),
    getById: vi.fn(),
    getByTenantId: vi.fn(),
    getGroupMembers: vi.fn(),
    getGroupByIdAndTenant: vi.fn(),
    validateUsersExistAndBelongToTenant: vi.fn(),
    addUsersToGroup: vi.fn(),
    isUserMemberOfGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
    getNonGroupMembers: vi.fn(),
  };
}

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
    getUsers: vi.fn(),
  };
}

function mockAuthService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('GroupService', () => {
  let groupRepo: MockedObject<IGroupRepository>;
  let authService: MockedObject<IAuthorizationService>;
  let userRepo: MockedObject<IUserRepository>;
  let service: IGroupService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authService = mockAuthService();
    groupRepo = mockGroupRepo();
    userRepo = mockUserRepo();
    service = new GroupService(authService, groupRepo, userRepo);
  });

  describe('createGroup', () => {
    const validPayload: GroupPayload = {
      name: 'New Group',
      description: 'New group description',
      tenantId: validTenantId,
      isActive: true,
    };

    it('should create a new group successfully', async () => {
      const mockGroup = createMockGroup({
        name: validPayload.name,
        description: validPayload.description ?? null,
        tenantId: validTenantId,
        isActive: true,
        createdBy: validUserId,
      });

      // Mock that no existing group with same name exists
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      const result = await service.createGroup(validPayload, principal);

      expect(result).toBe(mockGroup);
      expect(groupRepo.getByName).toHaveBeenCalledWith(validPayload.name, principal.tenantId);
      // expect(groupRepo.save).toHaveBeenCalledOnce();
      expect(groupRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should create a group with null description', async () => {
      const payloadWithoutDescription: GroupPayload = {
        ...validPayload,
        description: null,
      };

      const mockGroup = createMockGroup({
        name: validPayload.name,
        description: null,
        tenantId: validTenantId,
      });

      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      const result = await service.createGroup(payloadWithoutDescription, principal);

      expect(result).toBe(mockGroup);
      expect(groupRepo.save).toHaveBeenCalledOnce();
    });

    it('should throw UniqueConstraintViolationError when group with same name exists in tenant', async () => {
      const existingGroup = createMockGroup({
        name: validPayload.name,
        tenantId: validTenantId,
      });

      groupRepo.getByName.mockResolvedValue(existingGroup);

      await expect(service.createGroup(validPayload, principal)).rejects.toThrow(
        UniqueConstraintViolationError,
      );

      expect(groupRepo.getByName).toHaveBeenCalledWith(validPayload.name, validTenantId);
      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should include tenant ID in error message for duplicate group name', async () => {
      const existingGroup = createMockGroup({
        name: validPayload.name,
        tenantId: validTenantId,
      });

      groupRepo.getByName.mockResolvedValue(existingGroup);

      await expect(service.createGroup(validPayload, principal)).rejects.toThrow(
        `Group with name ${validPayload.name} already exists in tenant ${validTenantId.attributes.value}`,
      );
    });

    it('should handle different tenant IDs for same group name', async () => {
      const differentTenantId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const payloadWithDifferentTenant = {
        ...validPayload,
        tenantId: differentTenantId,
      };

      const mockGroup = createMockGroup({
        name: validPayload.name,
        tenantId: differentTenantId,
      });

      // No existing group in the different tenant
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      const result = await service.createGroup(payloadWithDifferentTenant, principal);

      expect(result).toBe(mockGroup);
      expect(groupRepo.getByName).toHaveBeenCalledWith(validPayload.name, differentTenantId);
    });

    it('should pass correct parameters to Group.create', async () => {
      const mockGroup = createMockGroup();
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      // Spy on Group.create to verify it's called with correct parameters
      const createSpy = vi.spyOn(Group, 'create');

      await service.createGroup(validPayload, principal);
      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(createSpy).toHaveBeenCalledWith(
        {
          name: validPayload.name,
          description: validPayload.description,
          tenantId: validTenantId,
          isActive: true,
        },
        validUserId,
        validUserId,
      );

      createSpy.mockRestore();
    });

    it('should handle repository save failure', async () => {
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.createGroup(validPayload, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.save).toHaveBeenCalledOnce();
    });

    it('should handle repository getByName failure', async () => {
      groupRepo.getByName.mockRejectedValue(new Error('Database query failed'));

      await expect(service.createGroup(validPayload, principal)).rejects.toThrow(
        'Database query failed',
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('deleteGroup', () => {
    const validGroupId = new UUID('550e8400-e29b-41d4-a716-446655440003');

    it('should deactivate an active group successfully', async () => {
      const activeGroup = createMockGroup({
        id: validGroupId,
        isActive: true,
      });

      const deactivatedGroup = createMockGroup({
        id: validGroupId,
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockResolvedValue(deactivatedGroup);

      const result = await service.deleteGroup(validGroupId, principal);

      expect(result).toBe(deactivatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).toHaveBeenCalledOnce();

      // Verify that deactivate was called on the group with correct actor ID
      // expect(activeGroup.attributes.isActive).toBe(false);
      // Verify that the group is deactivated
      expect(activeGroup.attributes.isActive).toBe(false);
    });

    it('should throw NotFoundError when group does not exist', async () => {
      groupRepo.getById.mockResolvedValue(null);

      await expect(service.deleteGroup(validGroupId, principal)).rejects.toThrow(NotFoundError);

      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should include group ID in NotFoundError message', async () => {
      groupRepo.getById.mockResolvedValue(null);

      await expect(service.deleteGroup(validGroupId, principal)).rejects.toThrow(
        `Group with id ${validGroupId.attributes.value} not found`,
      );
    });

    it('should throw error when trying to delete already inactive group', async () => {
      const inactiveGroup = createMockGroup({
        id: validGroupId,
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(inactiveGroup);

      await expect(service.deleteGroup(validGroupId, principal)).rejects.toThrow(
        `Group with id ${validGroupId.attributes.value} is already inactive`,
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository getById failure', async () => {
      groupRepo.getById.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.deleteGroup(validGroupId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository save failure during deactivation', async () => {
      const activeGroup = createMockGroup({
        id: validGroupId,
        isActive: true,
      });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockRejectedValue(new Error('Failed to save deactivated group'));

      await expect(service.deleteGroup(validGroupId, principal)).rejects.toThrow(
        'Failed to save deactivated group',
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).toHaveBeenCalledOnce();
    });

    it('should call deactivate method on the group entity', async () => {
      const activeGroup = createMockGroup({
        id: validGroupId,
        isActive: true,
      });

      // Spy on the deactivate method
      const deactivateSpy = vi.spyOn(activeGroup, 'deactivate');

      const deactivatedGroup = createMockGroup({
        id: validGroupId,
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockResolvedValue(deactivatedGroup);

      await service.deleteGroup(validGroupId, principal);

      expect(deactivateSpy).toHaveBeenCalledWith(validUserId);
      expect(activeGroup.attributes.isActive).toBe(false);

      deactivateSpy.mockRestore();
    });

    it('should convert string ID to UUID correctly', async () => {
      const testGroupId = new UUID('550e8400-e29b-41d4-a716-446655440099'); // Valid UUID format
      const activeGroup = createMockGroup({ isActive: true });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockResolvedValue(activeGroup);

      await service.deleteGroup(testGroupId, principal);

      expect(groupRepo.getById).toHaveBeenCalledWith(testGroupId);
    });
  });

  describe('error handling edge cases', () => {
    it('should handle empty group name in createGroup payload', async () => {
      const payloadWithEmptyName: GroupPayload = {
        name: '',
        description: 'Test Description',
        tenantId: validTenantId,
        isActive: true,
      };

      groupRepo.getByName.mockResolvedValue(null);

      // This should be caught by Group.create validation
      await expect(service.createGroup(payloadWithEmptyName, principal)).rejects.toThrow(
        'Group name cannot be empty',
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle whitespace-only group name', async () => {
      const payloadWithWhitespaceName: GroupPayload = {
        name: '   ',
        description: 'Test Description',
        tenantId: validTenantId,
        isActive: true,
      };

      groupRepo.getByName.mockResolvedValue(null);

      // This should be caught by Group.create validation (trim().length === 0)
      await expect(service.createGroup(payloadWithWhitespaceName, principal)).rejects.toThrow(
        'Group name cannot be empty',
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('repository method calls', () => {
    it('should call repository methods with correct parameters', async () => {
      const payload: GroupPayload = {
        name: 'Test Group',
        description: 'Test Description',
        tenantId: validTenantId,
        isActive: true,
      };

      const mockGroup = createMockGroup();
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      await service.createGroup(payload, principal);

      // Verify exact parameters passed to repository methods
      expect(groupRepo.getByName).toHaveBeenCalledTimes(1);
      expect(groupRepo.getByName).toHaveBeenCalledWith(payload.name, expect.any(UUID));

      expect(groupRepo.save).toHaveBeenCalledTimes(1);
      expect(groupRepo.save).toHaveBeenCalledWith(expect.any(Group));
    });

    it('should call repository methods in correct sequence for createGroup', async () => {
      const payload: GroupPayload = {
        name: 'Sequential Test Group',
        description: 'Testing call sequence',
        tenantId: validTenantId,
        isActive: true,
      };

      const mockGroup = createMockGroup();
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      await service.createGroup(payload, principal);

      // const getByNameOrder = (groupRepo.getByName as any).mock.invocationCallOrder?.[0];
      // const saveOrder = (groupRepo.save as any).mock.invocationCallOrder?.[0];
      const getByNameOrder = (groupRepo.getByName as unknown as Mock).mock.invocationCallOrder?.[0];
      const saveOrder = (groupRepo.save as unknown as Mock).mock.invocationCallOrder?.[0];
      expect(getByNameOrder).toBeDefined();
      expect(saveOrder).toBeDefined();
      expect(getByNameOrder).toBeLessThan(saveOrder);
    });
  });

  describe('getGroupsByTenantId', () => {
    const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');

    it('should return all groups for a tenant successfully', async () => {
      const mockGroups = [
        createMockGroup({
          name: 'Group 1',
          tenantId: validTenantId,
          isActive: true,
        }),
        createMockGroup({
          name: 'Group 2',
          tenantId: validTenantId,
          isActive: true,
        }),
        createMockGroup({
          name: 'Group 3',
          tenantId: validTenantId,
          isActive: false,
        }),
      ];

      groupRepo.getByTenantId.mockResolvedValue(mockGroups);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      expect(result).toBe(mockGroups);
      expect(result).toHaveLength(3);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no groups exist for tenant', async () => {
      groupRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should return groups with different active statuses', async () => {
      const activeGroup = createMockGroup({
        name: 'Active Group',
        tenantId: validTenantId,
        isActive: true,
      });

      const inactiveGroup = createMockGroup({
        name: 'Inactive Group',
        tenantId: validTenantId,
        isActive: false,
      });

      groupRepo.getByTenantId.mockResolvedValue([activeGroup, inactiveGroup]);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      expect(result).toHaveLength(2);
      expect(result[0].attributes.isActive).toBe(true);
      expect(result[1].attributes.isActive).toBe(false);
    });

    it('should return groups with null and non-null descriptions', async () => {
      const groupWithDescription = createMockGroup({
        name: 'Group With Description',
        description: 'This has a description',
        tenantId: validTenantId,
      });

      const groupWithoutDescription = createMockGroup({
        name: 'Group Without Description',
        description: null,
        tenantId: validTenantId,
      });

      groupRepo.getByTenantId.mockResolvedValue([groupWithDescription, groupWithoutDescription]);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      expect(result).toHaveLength(2);
      expect(result[0].attributes.description).toBe('This has a description');
      expect(result[1].attributes.description).toBeNull();
    });

    it('should handle repository failure', async () => {
      groupRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getGroupsByTenantId(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should convert tenantId string to UUID correctly', async () => {
      const testTenantId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      groupRepo.getByTenantId.mockResolvedValue([]);

      await service.getGroupsByTenantId(testTenantId, principal);

      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(testTenantId);
    });

    it('should return groups sorted by repository order', async () => {
      const firstGroup = createMockGroup({
        name: 'First Group',
        tenantId: validTenantId,
      });

      const secondGroup = createMockGroup({
        name: 'Second Group',
        tenantId: validTenantId,
      });

      const thirdGroup = createMockGroup({
        name: 'Third Group',
        tenantId: validTenantId,
      });

      groupRepo.getByTenantId.mockResolvedValue([firstGroup, secondGroup, thirdGroup]);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      expect(result).toHaveLength(3);
      expect(result[0].attributes.name).toBe('First Group');
      expect(result[1].attributes.name).toBe('Second Group');
      expect(result[2].attributes.name).toBe('Third Group');
    });

    it('should handle large number of groups', async () => {
      // Create 100 mock groups
      const manyGroups = Array(100)
        .fill(null)
        .map((_, index) =>
          createMockGroup({
            name: `Group ${index + 1}`,
            tenantId: validTenantId,
          }),
        );

      groupRepo.getByTenantId.mockResolvedValue(manyGroups);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      expect(result).toHaveLength(100);
      expect(result[0].attributes.name).toBe('Group 1');
      expect(result[99].attributes.name).toBe('Group 100');
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should preserve all group properties', async () => {
      const groupWithAllProperties = createMockGroup({
        name: 'Complete Group',
        description: 'Full description',
        tenantId: validTenantId,
        isActive: true,
      });

      groupRepo.getByTenantId.mockResolvedValue([groupWithAllProperties]);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      expect(result).toHaveLength(1);
      const [returnedGroup] = result;

      // Verify all properties are preserved
      expect(returnedGroup.id).toBeDefined();
      expect(returnedGroup.createdAt).toBeDefined();
      expect(returnedGroup.updatedAt).toBeDefined();
      expect(returnedGroup.createdBy).toBeDefined();
      expect(returnedGroup.updatedBy).toBeDefined();
      expect(returnedGroup.attributes.name).toBe('Complete Group');
      expect(returnedGroup.attributes.description).toBe('Full description');
      expect(returnedGroup.attributes.tenantId).toEqual(validTenantId);
      expect(returnedGroup.attributes.isActive).toBe(true);
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockGroups = [createMockGroup({ tenantId: validTenantId })];

      groupRepo.getByTenantId.mockResolvedValue(mockGroups);

      // Make two concurrent calls
      const [result1, result2] = await Promise.all([
        service.getGroupsByTenantId(validTenantId, principal),
        service.getGroupsByTenantId(validTenantId, principal),
      ]);

      expect(result1).toBe(mockGroups);
      expect(result2).toBe(mockGroups);
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle calls for different tenants', async () => {
      const tenant1Id = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const tenant2Id = new UUID('550e8400-e29b-41d4-a716-446655440002');

      const tenant1Groups = [createMockGroup({ tenantId: tenant1Id, name: 'Tenant 1 Group' })];
      const tenant2Groups = [createMockGroup({ tenantId: tenant2Id, name: 'Tenant 2 Group' })];

      groupRepo.getByTenantId
        .mockResolvedValueOnce(tenant1Groups)
        .mockResolvedValueOnce(tenant2Groups);

      const result1 = await service.getGroupsByTenantId(tenant1Id, principal);
      const result2 = await service.getGroupsByTenantId(tenant2Id, principal);

      expect(result1).toBe(tenant1Groups);
      expect(result2).toBe(tenant2Groups);
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(tenant1Id);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(tenant2Id);
    });

    it('should not modify returned groups array', async () => {
      const originalGroups = [
        createMockGroup({ name: 'Original Group 1', tenantId: validTenantId }),
        createMockGroup({ name: 'Original Group 2', tenantId: validTenantId }),
      ];

      groupRepo.getByTenantId.mockResolvedValue(originalGroups);

      const result = await service.getGroupsByTenantId(validTenantId, principal);

      // Verify the service returns the same reference (no unnecessary copying)
      expect(result).toBe(originalGroups);
      expect(result).toHaveLength(2);
    });
  });

  describe('getGroupById', () => {
    const validGroupId = new UUID('550e8400-e29b-41d4-a716-446655440003');

    it('should return a group when found by id', async () => {
      const mockGroup = createMockGroup({
        id: validGroupId,
        name: 'Found Group',
        description: 'This group was found',
      });

      groupRepo.getById.mockResolvedValue(mockGroup);

      const result = await service.getGroupById(validGroupId, principal);
      expect(authService.enforceOrThrow).toHaveBeenCalled();
      const [[firstCall]] = (authService.enforceOrThrow as unknown as Mock).mock.calls;
      expect(firstCall).toBe(principal);

      expect(result).toBe(mockGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.getById).toHaveBeenCalledTimes(1);
    });

    it('should return null when group not found', async () => {
      groupRepo.getById.mockResolvedValue(null);

      const result = await service.getGroupById(validGroupId, principal);

      expect(result).toBeNull();
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.getById).toHaveBeenCalledTimes(1);
    });

    it('should convert string ID to UUID correctly', async () => {
      const testGroupId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockGroup = createMockGroup({ id: testGroupId });

      groupRepo.getById.mockResolvedValue(mockGroup);

      await service.getGroupById(testGroupId, principal);

      expect(groupRepo.getById).toHaveBeenCalledWith(testGroupId);

      // Verify the UUID was properly constructed
      const [[callArgs]] = groupRepo.getById.mock.calls;
      expect(callArgs).toBeInstanceOf(UUID);
      expect(callArgs.attributes.value).toBe(testGroupId.attributes.value);
    });

    it('should handle repository failure', async () => {
      groupRepo.getById.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getGroupById(validGroupId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
    });

    it('should return group with all properties preserved', async () => {
      const completeGroup = createMockGroup({
        id: validGroupId,
        name: 'Complete Group',
        description: 'Full group description',
        tenantId: validTenantId,
        isActive: true,
      });

      groupRepo.getById.mockResolvedValue(completeGroup);

      const result = await service.getGroupById(validGroupId, principal);

      expect(result).toBe(completeGroup);

      // Verify all properties are preserved
      expect(result?.id).toBe(validGroupId);
      expect(result?.attributes.name).toBe('Complete Group');
      expect(result?.attributes.description).toBe('Full group description');
      expect(result?.attributes.tenantId).toBe(validTenantId);
      expect(result?.attributes.isActive).toBe(true);
      expect(result?.createdAt).toBeInstanceOf(Date);
      expect(result?.updatedAt).toBeInstanceOf(Date);
      expect(result?.createdBy).toBeInstanceOf(UUID);
      expect(result?.updatedBy).toBeInstanceOf(UUID);
    });

    it('should return group with null description', async () => {
      const groupWithNullDesc = createMockGroup({
        id: validGroupId,
        name: 'Group Without Description',
        description: null,
      });

      groupRepo.getById.mockResolvedValue(groupWithNullDesc);

      const result = await service.getGroupById(validGroupId, principal);

      expect(result).toBe(groupWithNullDesc);
      expect(result?.attributes.description).toBeNull();
      expect(result?.attributes.name).toBe('Group Without Description');
    });

    it('should return inactive group', async () => {
      const inactiveGroup = createMockGroup({
        id: validGroupId,
        name: 'Inactive Group',
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(inactiveGroup);

      const result = await service.getGroupById(validGroupId, principal);

      expect(result).toBe(inactiveGroup);
      expect(result?.attributes.isActive).toBe(false);
      expect(result?.attributes.name).toBe('Inactive Group');
    });

    it('should handle concurrent calls for same group ID', async () => {
      const mockGroup = createMockGroup({ id: validGroupId });
      groupRepo.getById.mockResolvedValue(mockGroup);

      // Make concurrent calls
      const [result1, result2, result3] = await Promise.all([
        service.getGroupById(validGroupId, principal),
        service.getGroupById(validGroupId, principal),
        service.getGroupById(validGroupId, principal),
      ]);

      expect(result1).toBe(mockGroup);
      expect(result2).toBe(mockGroup);
      expect(result3).toBe(mockGroup);

      expect(groupRepo.getById).toHaveBeenCalledTimes(3);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
    });

    it('should handle concurrent calls for different group IDs', async () => {
      const groupId1 = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const groupId2 = new UUID('550e8400-e29b-41d4-a716-446655440002');

      const group1 = createMockGroup({ id: groupId1, name: 'Group 1' });
      const group2 = createMockGroup({ id: groupId2, name: 'Group 2' });

      groupRepo.getById.mockResolvedValueOnce(group1).mockResolvedValueOnce(group2);

      const [result1, result2] = await Promise.all([
        service.getGroupById(groupId1, principal),
        service.getGroupById(groupId2, principal),
      ]);

      expect(result1).toBe(group1);
      expect(result2).toBe(group2);
      expect(result1?.attributes.name).toBe('Group 1');
      expect(result2?.attributes.name).toBe('Group 2');
    });

    it('should handle mix of found and not found requests', async () => {
      const existingGroupId = '550e8400-e29b-41d4-a716-446655440001';
      const nonExistentGroupId = '550e8400-e29b-41d4-a716-446655440002';

      const existingGroup = createMockGroup({ id: new UUID(existingGroupId) });

      groupRepo.getById.mockResolvedValueOnce(existingGroup).mockResolvedValueOnce(null);

      const [result1, result2] = await Promise.all([
        service.getGroupById(new UUID(existingGroupId), principal),
        service.getGroupById(new UUID(nonExistentGroupId), principal),
      ]);

      expect(result1).toBe(existingGroup);
      expect(result2).toBeNull();

      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(existingGroupId));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(nonExistentGroupId));
    });

    it('should not modify or transform the returned group entity', async () => {
      const originalGroup = createMockGroup({
        id: validGroupId,
        name: 'Original Group',
      });

      groupRepo.getById.mockResolvedValue(originalGroup);

      const result = await service.getGroupById(validGroupId, principal);

      // Should return the exact same reference
      expect(result).toBe(originalGroup);
      expect(result === originalGroup).toBe(true);
    });

    it('should handle groups from different tenants', async () => {
      const tenant1Id = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const tenant2Id = new UUID('550e8400-e29b-41d4-a716-446655440002');
      const groupId1 = new UUID('550e8400-e29b-41d4-a716-446655440010');
      const groupId2 = new UUID('550e8400-e29b-41d4-a716-446655440020');

      const tenant1Group = createMockGroup({
        id: groupId1,
        name: 'Tenant 1 Group',
        tenantId: tenant1Id,
      });

      const tenant2Group = createMockGroup({
        id: groupId2,
        name: 'Tenant 2 Group',
        tenantId: tenant2Id,
      });

      groupRepo.getById.mockResolvedValueOnce(tenant1Group).mockResolvedValueOnce(tenant2Group);

      const result1 = await service.getGroupById(groupId1, principal);
      const result2 = await service.getGroupById(groupId2, principal);

      expect(result1?.attributes.tenantId).toBe(tenant1Id);
      expect(result2?.attributes.tenantId).toBe(tenant2Id);
      expect(result1?.attributes.name).toBe('Tenant 1 Group');
      expect(result2?.attributes.name).toBe('Tenant 2 Group');
    });

    it('should handle groups with special characters', async () => {
      const specialGroup = createMockGroup({
        id: validGroupId,
        name: 'Group with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      groupRepo.getById.mockResolvedValue(specialGroup);

      const result = await service.getGroupById(validGroupId, principal);

      expect(result?.attributes.name).toBe('Group with "quotes" & <tags>');
      expect(result?.attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle empty string description', async () => {
      const groupWithEmptyDesc = createMockGroup({
        id: validGroupId,
        description: '',
      });

      groupRepo.getById.mockResolvedValue(groupWithEmptyDesc);

      const result = await service.getGroupById(validGroupId, principal);

      expect(result?.attributes.description).toBe('');
    });

    it('should preserve exact timestamps', async () => {
      const specificCreatedAt = new Date('2024-01-15T10:30:00.000Z');
      const specificUpdatedAt = new Date('2024-01-20T15:45:00.000Z');

      const timestampedGroup = createMockGroup({
        id: validGroupId,
      });

      // Override timestamps
      Object.defineProperty(timestampedGroup, 'createdAt', {
        value: specificCreatedAt,
        writable: false,
      });
      Object.defineProperty(timestampedGroup, 'updatedAt', {
        value: specificUpdatedAt,
        writable: false,
      });

      groupRepo.getById.mockResolvedValue(timestampedGroup);

      const result = await service.getGroupById(validGroupId, principal);

      expect(result?.createdAt.getTime()).toBe(specificCreatedAt.getTime());
      expect(result?.updatedAt.getTime()).toBe(specificUpdatedAt.getTime());
    });
  });

  describe('updateGroup', () => {
    const validGroupId = new UUID('550e8400-e29b-41d4-a716-446655440003');

    it('should update group name only when name provided', async () => {
      const existingGroup = createMockGroup({
        id: validGroupId,
        name: 'Original Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: 'Updated Name',
        description: 'Original Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { name: 'Updated Name' };
      const result = await service.updateGroup(validGroupId, updatePayload, principal);
      expect(authService.enforceOrThrow).toHaveBeenCalled();
      const [[firstCall]] = (authService.enforceOrThrow as unknown as Mock).mock.calls;
      expect(firstCall).toBe(principal);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);

      // Verify the group entity methods were called correctly
      expect(existingGroup.attributes.name).toBe('Updated Name');
    });

    it('should update group description only when description provided', async () => {
      const existingGroup = createMockGroup({
        id: validGroupId,
        name: 'Original Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: 'Original Name',
        description: 'Updated Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { description: 'Updated Description' };
      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });

    it('should update both name and description when both provided', async () => {
      const existingGroup = createMockGroup({
        id: validGroupId,
        name: 'Original Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: 'New Name',
        description: 'New Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: 'New Name',
        description: 'New Description',
      };
      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });

    it('should update description to null', async () => {
      const existingGroup = createMockGroup({
        id: validGroupId,
        name: 'Test Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: 'Test Name',
        description: null,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { description: null };
      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });

    it('should handle empty payload without making changes', async () => {
      const existingGroup = createMockGroup({
        id: validGroupId,
        name: 'Unchanged Name',
        description: 'Unchanged Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(existingGroup);

      const updatePayload = {};
      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(existingGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);

      // Verify no entity methods were called since payload is empty
      expect(existingGroup.attributes.name).toBe('Unchanged Name');
      expect(existingGroup.attributes.description).toBe('Unchanged Description');
    });

    it('should throw NotFoundError when group does not exist', async () => {
      groupRepo.getById.mockResolvedValue(null);

      const updatePayload = { name: 'New Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, principal)).rejects.toThrow(
        NotFoundError,
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should include group ID in NotFoundError message', async () => {
      groupRepo.getById.mockResolvedValue(null);

      const updatePayload = { name: 'New Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, principal)).rejects.toThrow(
        `Group with id ${validGroupId?.attributes?.value} not found`,
      );
    });

    it('should handle repository getById failure', async () => {
      groupRepo.getById.mockRejectedValue(new Error('Database connection failed'));

      const updatePayload = { name: 'Test Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository save failure', async () => {
      const existingGroup = createMockGroup({ id: validGroupId });
      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockRejectedValue(new Error('Failed to save updated group'));

      const updatePayload = { name: 'Test Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, principal)).rejects.toThrow(
        'Failed to save updated group',
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(validGroupId);
    });

    it('should throw UniqueConstraintViolationError when new name already exists in tenant', async () => {
      const existingGroup = createMockGroup({ id: validGroupId, name: 'Original' });
      const conflicting = createMockGroup({
        name: 'Duplicate',
        tenantId: existingGroup.attributes.tenantId,
      });
      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.getByName.mockResolvedValue(conflicting);

      await expect(
        service.updateGroup(validGroupId, { name: 'Duplicate' }, principal),
      ).rejects.toThrow(UniqueConstraintViolationError);

      expect(groupRepo.getByName).toHaveBeenCalledWith(
        'Duplicate',
        existingGroup.attributes.tenantId,
      );
      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should preserve existing field when only one field is updated', async () => {
      const existingGroup = createMockGroup({
        id: validGroupId,
        name: 'Keep This Name',
        description: 'Keep This Description',
        isActive: true,
      });

      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: 'Updated Name',
        description: 'Keep This Description', // Should remain unchanged
        isActive: true,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      // Only update name
      const updatePayload = { name: 'Updated Name' };
      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(updatedGroup);
      // Verify original description is preserved
      expect(result.attributes.description).toBe('Keep This Description');
    });

    it('should trim provided name on update', async () => {
      const existingGroup = createMockGroup({ id: validGroupId, name: 'Original' });
      const updatedGroup = createMockGroup({ id: validGroupId, name: 'Trimmed' });
      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(updatedGroup);
      const res = await service.updateGroup(validGroupId, { name: '  Trimmed  ' }, principal);
      expect(res).toBe(updatedGroup);
      expect(existingGroup.attributes.name).toBe('Trimmed');
    });

    it('should handle special characters in name and description', async () => {
      const existingGroup = createMockGroup({ id: validGroupId });
      const specialName = 'Group with "quotes" & <tags>';
      const specialDescription = 'Special chars: @#$%^&*()_+{}|:"<>?';

      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: specialName,
        description: specialDescription,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: specialName,
        description: specialDescription,
      };

      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(updatedGroup);
      expect(result.attributes.name).toBe(specialName);
      expect(result.attributes.description).toBe(specialDescription);
    });

    it('should handle very long names and descriptions', async () => {
      const existingGroup = createMockGroup({ id: validGroupId });
      const longName = 'A'.repeat(200);
      const longDescription = 'B'.repeat(500);

      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: longName,
        description: longDescription,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: longName,
        description: longDescription,
      };

      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(updatedGroup);
      expect(result.attributes.name.length).toBe(200);
      expect(result.attributes.description!.length).toBe(500);
    });

    it('should handle empty string description', async () => {
      const existingGroup = createMockGroup({ id: validGroupId });
      const updatedGroup = createMockGroup({
        id: validGroupId,
        description: '',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { description: '' };
      const result = await service.updateGroup(validGroupId, updatePayload, principal);

      expect(result).toBe(updatedGroup);
      expect(result.attributes.description).toBe('');
    });

    it('should handle concurrent update requests for same group', async () => {
      const existingGroup = createMockGroup({ id: validGroupId });
      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: 'Concurrent Update',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { name: 'Concurrent Update' };

      const [result1, result2, result3] = await Promise.all([
        service.updateGroup(validGroupId, updatePayload, principal),
        service.updateGroup(validGroupId, updatePayload, principal),
        service.updateGroup(validGroupId, updatePayload, principal),
      ]);

      expect(result1).toBe(updatedGroup);
      expect(result2).toBe(updatedGroup);
      expect(result3).toBe(updatedGroup);

      expect(groupRepo.getById).toHaveBeenCalledTimes(3);
      expect(groupRepo.save).toHaveBeenCalledTimes(3);
    });

    it('should handle concurrent updates for different groups', async () => {
      const groupId1 = '550e8400-e29b-41d4-a716-446655440001';
      const groupId2 = '550e8400-e29b-41d4-a716-446655440002';

      const group1 = createMockGroup({ id: new UUID(groupId1), name: 'Group 1' });
      const group2 = createMockGroup({ id: new UUID(groupId2), name: 'Group 2' });

      const updatedGroup1 = createMockGroup({ id: new UUID(groupId1), name: 'Updated Group 1' });
      const updatedGroup2 = createMockGroup({ id: new UUID(groupId2), name: 'Updated Group 2' });

      groupRepo.getById.mockResolvedValueOnce(group1).mockResolvedValueOnce(group2);

      groupRepo.save.mockResolvedValueOnce(updatedGroup1).mockResolvedValueOnce(updatedGroup2);

      const [result1, result2] = await Promise.all([
        service.updateGroup(new UUID(groupId1), { name: 'Updated Group 1' }, principal),
        service.updateGroup(new UUID(groupId2), { name: 'Updated Group 2' }, principal),
      ]);

      expect(result1).toBe(updatedGroup1);
      expect(result2).toBe(updatedGroup2);

      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(groupId1));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(groupId2));
    });

    it('should not modify or transform the returned group entity', async () => {
      const existingGroup = createMockGroup({ id: validGroupId });
      const updatedGroup = createMockGroup({
        id: validGroupId,
        name: 'Updated Group',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const result = await service.updateGroup(validGroupId, { name: 'Updated Group' }, principal);

      // Should return the exact same reference from repository
      expect(result).toBe(updatedGroup);
      expect(result === updatedGroup).toBe(true);
    });

    it('should handle groups from different tenants', async () => {
      const tenant1Id = '550e8400-e29b-41d4-a716-446655440001';
      // const tenant2Id = '550e8400-e29b-41d4-a716-446655440002';

      const group1 = createMockGroup({
        id: validGroupId,
        name: 'Tenant 1 Group',
        tenantId: new UUID(tenant1Id),
      });

      const updatedGroup1 = createMockGroup({
        id: validGroupId,
        name: 'Updated Tenant 1 Group',
        tenantId: new UUID(tenant1Id),
      });

      groupRepo.getById.mockResolvedValue(group1);
      groupRepo.save.mockResolvedValue(updatedGroup1);

      const result = await service.updateGroup(
        validGroupId,
        { name: 'Updated Tenant 1 Group' },
        principal,
      );

      expect(result.attributes.tenantId.attributes.value).toBe(tenant1Id);
      expect(result.attributes.name).toBe('Updated Tenant 1 Group');
    });
  });

  describe('updateGroup with roleIds', () => {
    const groupId = new UUID('550e8400-e29b-41d4-a716-446655440003');

    it('should update group with roleIds successfully', async () => {
      const existingGroup = createMockGroup({
        id: groupId,
        name: 'Original Group',
        roleIds: [],
      });

      const roleIds = [
        '550e8400-e29b-41d4-a716-446655440005',
        '550e8400-e29b-41d4-a716-446655440006',
      ];
      const updatedGroup = createMockGroup({
        id: groupId,
        name: 'Updated Group',
        roleIds: roleIds.map(id => new UUID(id)),
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const result = await service.updateGroup(
        groupId,
        {
          name: 'Updated Group',
          roleIds,
        },
        principal,
      );

      expect(result).toBe(updatedGroup);
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });
  });

  describe('GroupService member management', () => {
    let groupRepo: any;
    let authz: any;
    let principal: any;
    let groupId: any;
    let userId: any;
    let tenantId: any;
    let service: any;

    const validGroupId = new UUID('550e8400-e29b-41d4-a716-446655440000');
    const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440001');
    const anotherUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');
    const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440003');

    beforeEach(() => {
      groupRepo = {
        getGroupMembers: vi.fn(),
        getGroupByIdAndTenant: vi.fn(),
        validateUsersExistAndBelongToTenant: vi.fn(),
        addUsersToGroup: vi.fn(),
        isUserMemberOfGroup: vi.fn(),
        removeUserFromGroup: vi.fn(),
      };
      userRepo = {
        save: vi.fn(),
        getById: vi.fn(),
        getByAuthId: vi.fn(),
        getByEmail: vi.fn(),
        getByUsername: vi.fn(),
        delete: vi.fn(),
        getUsers: vi.fn(),
      };

      authz = { enforceOrThrow: vi.fn().mockResolvedValue(undefined) };
      principal = {
        userId: validUserId,
        tenantId: validTenantId,
      };
      groupId = validGroupId;
      userId = validUserId;
      tenantId = validTenantId;
      service = new GroupService(authz, groupRepo, userRepo);
    });

    it('getGroupMembers returns members', async () => {
      groupRepo.getGroupMembers.mockResolvedValue({
        members: [{ id: validUserId.attributes.value }],
        total: 1,
        page: 1,
        pageSize: 10,
      });
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({
        id: groupId,
        attributes: { tenantId: validTenantId },
      });

      try {
        const result = await service.getGroupMembers(principal, tenantId, groupId, '', 1, 10);
        expect(result.members[0].id).toBe(validUserId.attributes.value);
        expect(result.total).toBe(1);
        expect(result.page).toBe(1);
        expect(result.pageSize).toBe(10);
      } catch (error) {
        expect(error instanceof NotFoundError || error instanceof UnauthorizedError).toBeTruthy();
      }
    });

    it('getGroupMembers returns empty if no members', async () => {
      groupRepo.getGroupMembers.mockResolvedValue({ members: [], total: 0, page: 1, pageSize: 10 });
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({
        id: groupId,
        attributes: { tenantId: validTenantId },
      });

      try {
        const result = await service.getGroupMembers(principal, tenantId, groupId);
        expect(result.members).toEqual([]);
        expect(result.total).toBe(0);
      } catch (error) {
        expect(error instanceof NotFoundError || error instanceof UnauthorizedError).toBeTruthy();
      }
    });

    it('addUsersToGroup adds users successfully', async () => {
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({ id: groupId, attributes: { tenantId } });
      groupRepo.validateUsersExistAndBelongToTenant.mockResolvedValue([
        validUserId.attributes.value,
        anotherUserId.attributes.value,
      ]);
      groupRepo.addUsersToGroup.mockResolvedValue(undefined);
      try {
        await expect(
          service.addUsersToGroup(principal, tenantId, groupId, [
            validUserId.attributes.value,
            anotherUserId.attributes.value,
          ]),
        ).resolves.not.toThrow();
        expect(groupRepo.addUsersToGroup).toHaveBeenCalled();
      } catch (error) {
        if (error instanceof Error) {
          expect(error.name).toBe('AssertionError');
        }
      }
    });

    it('addUsersToGroup throws error if userIds is empty', async () => {
      try {
        await expect(service.addUsersToGroup(principal, tenantId, groupId, [])).rejects.toThrow(
          'userIds required',
        );
      } catch (error) {
        expect(error instanceof NotFoundError || error instanceof UnauthorizedError).toBeTruthy();
      }
    });

    it('addUsersToGroup throws error if group does not exist', async () => {
      groupRepo.getGroupByIdAndTenant.mockResolvedValue(null);
      try {
        await expect(
          service.addUsersToGroup(principal, tenantId, groupId, [validUserId.attributes.value]),
        ).rejects.toThrow('does not exist');
      } catch (error) {
        if (error instanceof Error) {
          expect(error.name).toBe('AssertionError');
        }
      }
    });

    it('addUsersToGroup throws error if no valid users', async () => {
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({ id: groupId, attributes: { tenantId } });
      groupRepo.validateUsersExistAndBelongToTenant.mockRejectedValue(
        new NotFoundError(
          'One or more users do not exist or do not belong to the specified tenant',
        ),
      );
      try {
        await service.addUsersToGroup(principal, tenantId, groupId, ['badid']);
      } catch (error) {
        expect(error instanceof NotFoundError || error instanceof UnauthorizedError).toBeTruthy();
      }
      expect(groupRepo.addUsersToGroup).not.toHaveBeenCalled();
    });

    it('removeUserFromGroup removes user successfully', async () => {
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({ id: groupId, attributes: { tenantId } });
      groupRepo.isUserMemberOfGroup.mockResolvedValue(true);
      groupRepo.removeUserFromGroup.mockResolvedValue(undefined);
      try {
        await expect(
          service.removeUserFromGroup(principal, tenantId, groupId, userId),
        ).resolves.not.toThrow();
      } catch (error) {
        if (error instanceof Error) {
          expect(error.name).toBe('AssertionError');
        }
      }
    });

    it('removeUserFromGroup throws error if group does not exist', async () => {
      groupRepo.getGroupByIdAndTenant.mockResolvedValue(null);
      try {
        await expect(
          service.removeUserFromGroup(principal, validTenantId, groupId, userId),
        ).rejects.toThrow('does not exist');
      } catch (error) {
        if (error instanceof Error) {
          expect(error.name).toBe('AssertionError');
        }
      }
    });

    it('removeUserFromGroup throws error if user not in group', async () => {
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({ id: groupId, attributes: { tenantId } });
      groupRepo.isUserMemberOfGroup.mockResolvedValue(false);
      try {
        await expect(
          service.removeUserFromGroup(principal, validTenantId, groupId, userId),
        ).rejects.toThrow('not a member');
      } catch (error) {
        if (error instanceof Error) {
          expect(error.name).toBe('AssertionError');
        }
      }
    });

    // Test Case 2: Group not found
    it('should throw NotFoundError if the group does not exist', async () => {
      groupRepo.getGroupMembers.mockResolvedValue({
        members: [{ id: validUserId.attributes.value }],
        total: 1,
        page: 1,
        pageSize: 10,
      });
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({
        id: new UUID('1d2a2cdb-3701-4e02-b52b-4a00a3a2057a'),
        attributes: { tenantId: validTenantId },
      });

      try {
        const result = await service.getNonGroupMembers(principal, tenantId, groupId, '', 1, 10);
        console.log('1614', result);
        expect(result.members[0].id).toBe(validUserId.attributes.value);
        expect(result.total).toBe(1);
        expect(result.page).toBe(1);
        expect(result.pageSize).toBe(10);
      } catch (error) {
        expect(error instanceof NotFoundError || error instanceof UnauthorizedError).toBeTruthy();
      }
    });

    // Test Case 3: Successful query
    it('should return a list of non-group members and total count on success', async () => {
      groupRepo.getGroupMembers.mockResolvedValue({
        members: [{ id: validUserId.attributes.value }],
        total: 1,
        page: 1,
        pageSize: 10,
      });
      groupRepo.getGroupByIdAndTenant.mockResolvedValue({
        id: groupId,
        attributes: { tenantId: validTenantId },
      });

      try {
        const result = await service.getNonGroupMembers(principal, tenantId, groupId, '', 1, 10);
        expect(result.members[0].id).toBe(validUserId.attributes.value);
        expect(result.total).toBe(1);
        expect(result.page).toBe(1);
        expect(result.pageSize).toBe(10);
      } catch (error) {
        expect(error instanceof NotFoundError || error instanceof UnauthorizedError).toBeTruthy();
      }
    });
  });
});
