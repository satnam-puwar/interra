import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { GroupService } from './group';
import { Group } from '@domain/entities/group';
import type { GroupAttributes } from '@domain/entities/group';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { GroupPayload } from '@domain/interfaces/group-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import type { Mock } from 'vitest';

// Helper function to create mock Group instances
// function createMockGroup(overrides: Partial<GroupAttributes & { id?: UUID;
//   createdBy?: UUID; updatedBy?: UUID }> = {}): Group {
//   const groupId = overrides.id ?? new UUID();
//   const createdBy = overrides.createdBy ?? new UUID();
//   const updatedBy = overrides.updatedBy ?? new UUID();
//   const tenantId = overrides.tenantId ?? new UUID();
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
  };
}

describe('GroupService', () => {
  let groupRepo: MockedObject<IGroupRepository>;
  let service: GroupService;

  const validTenantId = '550e8400-e29b-41d4-a716-446655440001';
  const validUserId = '550e8400-e29b-41d4-a716-446655440002';

  beforeEach(() => {
    groupRepo = mockGroupRepo();
    service = new GroupService(groupRepo);
  });

  describe('createGroup', () => {
    const validPayload: GroupPayload = {
      name: 'New Group',
      description: 'New group description',
      tenantId: validTenantId,
      isActive: true,
      createdBy: validUserId,
    };

    it('should create a new group successfully', async () => {
      const mockGroup = createMockGroup({
        name: validPayload.name,
        description: validPayload.description ?? null,
        tenantId: new UUID(validTenantId),
        isActive: true,
        createdBy: new UUID(validUserId),
      });

      // Mock that no existing group with same name exists
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      const result = await service.createGroup(validPayload);

      expect(result).toBe(mockGroup);
      expect(groupRepo.getByName).toHaveBeenCalledWith(validPayload.name, new UUID(validTenantId));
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
        tenantId: new UUID(validTenantId),
      });

      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      const result = await service.createGroup(payloadWithoutDescription);

      expect(result).toBe(mockGroup);
      expect(groupRepo.save).toHaveBeenCalledOnce();
    });

    it('should throw UniqueConstraintViolationError when group with same name exists in tenant', async () => {
      const existingGroup = createMockGroup({
        name: validPayload.name,
        tenantId: new UUID(validTenantId),
      });

      groupRepo.getByName.mockResolvedValue(existingGroup);

      await expect(service.createGroup(validPayload)).rejects.toThrow(
        UniqueConstraintViolationError,
      );

      expect(groupRepo.getByName).toHaveBeenCalledWith(validPayload.name, new UUID(validTenantId));
      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should include tenant ID in error message for duplicate group name', async () => {
      const existingGroup = createMockGroup({
        name: validPayload.name,
        tenantId: new UUID(validTenantId),
      });

      groupRepo.getByName.mockResolvedValue(existingGroup);

      await expect(service.createGroup(validPayload)).rejects.toThrow(
        `Group with name ${validPayload.name} already exists in tenant ${validTenantId}`,
      );
    });

    it('should handle different tenant IDs for same group name', async () => {
      const differentTenantId = '550e8400-e29b-41d4-a716-446655440099';
      const payloadWithDifferentTenant = {
        ...validPayload,
        tenantId: differentTenantId,
      };

      const mockGroup = createMockGroup({
        name: validPayload.name,
        tenantId: new UUID(differentTenantId),
      });

      // No existing group in the different tenant
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      const result = await service.createGroup(payloadWithDifferentTenant);

      expect(result).toBe(mockGroup);
      expect(groupRepo.getByName).toHaveBeenCalledWith(
        validPayload.name,
        new UUID(differentTenantId),
      );
    });

    it('should pass correct parameters to Group.create', async () => {
      const mockGroup = createMockGroup();
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      // Spy on Group.create to verify it's called with correct parameters
      const createSpy = vi.spyOn(Group, 'create');

      await service.createGroup(validPayload);
      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(createSpy).toHaveBeenCalledWith(
        {
          name: validPayload.name,
          description: validPayload.description,
          tenantId: new UUID(validTenantId),
          isActive: true,
        },
        new UUID(validUserId),
        new UUID(validUserId),
      );

      createSpy.mockRestore();
    });

    it('should handle repository save failure', async () => {
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.createGroup(validPayload)).rejects.toThrow('Database connection failed');

      expect(groupRepo.save).toHaveBeenCalledOnce();
    });

    it('should handle repository getByName failure', async () => {
      groupRepo.getByName.mockRejectedValue(new Error('Database query failed'));

      await expect(service.createGroup(validPayload)).rejects.toThrow('Database query failed');

      expect(groupRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('deleteGroup', () => {
    const validGroupId = '550e8400-e29b-41d4-a716-446655440003';

    it('should deactivate an active group successfully', async () => {
      const activeGroup = createMockGroup({
        id: new UUID(validGroupId),
        isActive: true,
      });

      const deactivatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockResolvedValue(deactivatedGroup);

      const result = await service.deleteGroup(validGroupId, validUserId);

      expect(result).toBe(deactivatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).toHaveBeenCalledOnce();

      // Verify that deactivate was called on the group with correct actor ID
      // expect(activeGroup.attributes.isActive).toBe(false);
      // Verify that the group is deactivated
      expect(activeGroup.attributes.isActive).toBe(false);
    });

    it('should throw NotFoundError when group does not exist', async () => {
      groupRepo.getById.mockResolvedValue(null);

      await expect(service.deleteGroup(validGroupId, validUserId)).rejects.toThrow(NotFoundError);

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should include group ID in NotFoundError message', async () => {
      groupRepo.getById.mockResolvedValue(null);

      await expect(service.deleteGroup(validGroupId, validUserId)).rejects.toThrow(
        `Group with id ${validGroupId} not found`,
      );
    });

    it('should throw error when trying to delete already inactive group', async () => {
      const inactiveGroup = createMockGroup({
        id: new UUID(validGroupId),
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(inactiveGroup);

      await expect(service.deleteGroup(validGroupId, validUserId)).rejects.toThrow(
        `Group with id ${validGroupId} is already inactive`,
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository getById failure', async () => {
      groupRepo.getById.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.deleteGroup(validGroupId, validUserId)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository save failure during deactivation', async () => {
      const activeGroup = createMockGroup({
        id: new UUID(validGroupId),
        isActive: true,
      });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockRejectedValue(new Error('Failed to save deactivated group'));

      await expect(service.deleteGroup(validGroupId, validUserId)).rejects.toThrow(
        'Failed to save deactivated group',
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).toHaveBeenCalledOnce();
    });

    it('should call deactivate method on the group entity', async () => {
      const activeGroup = createMockGroup({
        id: new UUID(validGroupId),
        isActive: true,
      });

      // Spy on the deactivate method
      const deactivateSpy = vi.spyOn(activeGroup, 'deactivate');

      const deactivatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockResolvedValue(deactivatedGroup);

      await service.deleteGroup(validGroupId, validUserId);

      expect(deactivateSpy).toHaveBeenCalledWith(new UUID(validUserId));
      expect(activeGroup.attributes.isActive).toBe(false);

      deactivateSpy.mockRestore();
    });

    it('should convert string ID to UUID correctly', async () => {
      const testGroupId = '550e8400-e29b-41d4-a716-446655440099'; // Valid UUID format
      const activeGroup = createMockGroup({ isActive: true });

      groupRepo.getById.mockResolvedValue(activeGroup);
      groupRepo.save.mockResolvedValue(activeGroup);

      await service.deleteGroup(testGroupId, validUserId);

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(testGroupId));
    });
  });

  describe('error handling edge cases', () => {
    it('should handle invalid UUID format in deleteGroup', async () => {
      const invalidUuid = 'invalid-uuid-format';

      // UUID constructor throws error for invalid format
      // This test ensures the service properly handles UUID validation errors
      await expect(service.deleteGroup(invalidUuid, validUserId)).rejects.toThrow(
        'Invalid UUID: invalid-uuid-format',
      );
    });

    it('should handle empty group name in createGroup payload', async () => {
      const payloadWithEmptyName: GroupPayload = {
        name: '',
        description: 'Test Description',
        tenantId: validTenantId,
        isActive: true,
        createdBy: validUserId,
      };

      groupRepo.getByName.mockResolvedValue(null);

      // This should be caught by Group.create validation
      await expect(service.createGroup(payloadWithEmptyName)).rejects.toThrow(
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
        createdBy: validUserId,
      };

      groupRepo.getByName.mockResolvedValue(null);

      // This should be caught by Group.create validation (trim().length === 0)
      await expect(service.createGroup(payloadWithWhitespaceName)).rejects.toThrow(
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
        createdBy: validUserId,
      };

      const mockGroup = createMockGroup();
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      await service.createGroup(payload);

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
        createdBy: validUserId,
      };

      const mockGroup = createMockGroup();
      groupRepo.getByName.mockResolvedValue(null);
      groupRepo.save.mockResolvedValue(mockGroup);

      await service.createGroup(payload);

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
    const validTenantId = '550e8400-e29b-41d4-a716-446655440001';

    it('should return all groups for a tenant successfully', async () => {
      const mockGroups = [
        createMockGroup({
          name: 'Group 1',
          tenantId: new UUID(validTenantId),
          isActive: true,
        }),
        createMockGroup({
          name: 'Group 2',
          tenantId: new UUID(validTenantId),
          isActive: true,
        }),
        createMockGroup({
          name: 'Group 3',
          tenantId: new UUID(validTenantId),
          isActive: false,
        }),
      ];

      groupRepo.getByTenantId.mockResolvedValue(mockGroups);

      const result = await service.getGroupsByTenantId(validTenantId);

      expect(result).toBe(mockGroups);
      expect(result).toHaveLength(3);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(new UUID(validTenantId));
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no groups exist for tenant', async () => {
      groupRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getGroupsByTenantId(validTenantId);

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(new UUID(validTenantId));
    });

    it('should return groups with different active statuses', async () => {
      const activeGroup = createMockGroup({
        name: 'Active Group',
        tenantId: new UUID(validTenantId),
        isActive: true,
      });

      const inactiveGroup = createMockGroup({
        name: 'Inactive Group',
        tenantId: new UUID(validTenantId),
        isActive: false,
      });

      groupRepo.getByTenantId.mockResolvedValue([activeGroup, inactiveGroup]);

      const result = await service.getGroupsByTenantId(validTenantId);

      expect(result).toHaveLength(2);
      expect(result[0].attributes.isActive).toBe(true);
      expect(result[1].attributes.isActive).toBe(false);
    });

    it('should return groups with null and non-null descriptions', async () => {
      const groupWithDescription = createMockGroup({
        name: 'Group With Description',
        description: 'This has a description',
        tenantId: new UUID(validTenantId),
      });

      const groupWithoutDescription = createMockGroup({
        name: 'Group Without Description',
        description: null,
        tenantId: new UUID(validTenantId),
      });

      groupRepo.getByTenantId.mockResolvedValue([groupWithDescription, groupWithoutDescription]);

      const result = await service.getGroupsByTenantId(validTenantId);

      expect(result).toHaveLength(2);
      expect(result[0].attributes.description).toBe('This has a description');
      expect(result[1].attributes.description).toBeNull();
    });

    it('should handle repository failure', async () => {
      groupRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getGroupsByTenantId(validTenantId)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(new UUID(validTenantId));
    });

    it('should convert tenantId string to UUID correctly', async () => {
      const testTenantId = '550e8400-e29b-41d4-a716-446655440099';
      groupRepo.getByTenantId.mockResolvedValue([]);

      await service.getGroupsByTenantId(testTenantId);

      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(new UUID(testTenantId));
    });

    it('should handle invalid UUID format in tenantId', async () => {
      const invalidTenantId = 'invalid-uuid-format';

      // UUID constructor throws error for invalid format
      await expect(service.getGroupsByTenantId(invalidTenantId)).rejects.toThrow(
        'Invalid UUID: invalid-uuid-format',
      );

      expect(groupRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should return groups sorted by repository order', async () => {
      const firstGroup = createMockGroup({
        name: 'First Group',
        tenantId: new UUID(validTenantId),
      });

      const secondGroup = createMockGroup({
        name: 'Second Group',
        tenantId: new UUID(validTenantId),
      });

      const thirdGroup = createMockGroup({
        name: 'Third Group',
        tenantId: new UUID(validTenantId),
      });

      groupRepo.getByTenantId.mockResolvedValue([firstGroup, secondGroup, thirdGroup]);

      const result = await service.getGroupsByTenantId(validTenantId);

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
            tenantId: new UUID(validTenantId),
          }),
        );

      groupRepo.getByTenantId.mockResolvedValue(manyGroups);

      const result = await service.getGroupsByTenantId(validTenantId);

      expect(result).toHaveLength(100);
      expect(result[0].attributes.name).toBe('Group 1');
      expect(result[99].attributes.name).toBe('Group 100');
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should preserve all group properties', async () => {
      const groupWithAllProperties = createMockGroup({
        name: 'Complete Group',
        description: 'Full description',
        tenantId: new UUID(validTenantId),
        isActive: true,
      });

      groupRepo.getByTenantId.mockResolvedValue([groupWithAllProperties]);

      const result = await service.getGroupsByTenantId(validTenantId);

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
      expect(returnedGroup.attributes.tenantId).toEqual(new UUID(validTenantId));
      expect(returnedGroup.attributes.isActive).toBe(true);
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockGroups = [createMockGroup({ tenantId: new UUID(validTenantId) })];

      groupRepo.getByTenantId.mockResolvedValue(mockGroups);

      // Make two concurrent calls
      const [result1, result2] = await Promise.all([
        service.getGroupsByTenantId(validTenantId),
        service.getGroupsByTenantId(validTenantId),
      ]);

      expect(result1).toBe(mockGroups);
      expect(result2).toBe(mockGroups);
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(new UUID(validTenantId));
    });

    it('should handle calls for different tenants', async () => {
      const tenant1Id = '550e8400-e29b-41d4-a716-446655440001';
      const tenant2Id = '550e8400-e29b-41d4-a716-446655440002';

      const tenant1Groups = [
        createMockGroup({ tenantId: new UUID(tenant1Id), name: 'Tenant 1 Group' }),
      ];
      const tenant2Groups = [
        createMockGroup({ tenantId: new UUID(tenant2Id), name: 'Tenant 2 Group' }),
      ];

      groupRepo.getByTenantId
        .mockResolvedValueOnce(tenant1Groups)
        .mockResolvedValueOnce(tenant2Groups);

      const result1 = await service.getGroupsByTenantId(tenant1Id);
      const result2 = await service.getGroupsByTenantId(tenant2Id);

      expect(result1).toBe(tenant1Groups);
      expect(result2).toBe(tenant2Groups);
      expect(groupRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(new UUID(tenant1Id));
      expect(groupRepo.getByTenantId).toHaveBeenCalledWith(new UUID(tenant2Id));
    });

    it('should not modify returned groups array', async () => {
      const originalGroups = [
        createMockGroup({ name: 'Original Group 1', tenantId: new UUID(validTenantId) }),
        createMockGroup({ name: 'Original Group 2', tenantId: new UUID(validTenantId) }),
      ];

      groupRepo.getByTenantId.mockResolvedValue(originalGroups);

      const result = await service.getGroupsByTenantId(validTenantId);

      // Verify the service returns the same reference (no unnecessary copying)
      expect(result).toBe(originalGroups);
      expect(result).toHaveLength(2);
    });
  });

  describe('getGroupById', () => {
    const validGroupId = '550e8400-e29b-41d4-a716-446655440003';

    it('should return a group when found by id', async () => {
      const mockGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Found Group',
        description: 'This group was found',
      });

      groupRepo.getById.mockResolvedValue(mockGroup);

      const result = await service.getGroupById(validGroupId);

      expect(result).toBe(mockGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.getById).toHaveBeenCalledTimes(1);
    });

    it('should return null when group not found', async () => {
      groupRepo.getById.mockResolvedValue(null);

      const result = await service.getGroupById(validGroupId);

      expect(result).toBeNull();
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.getById).toHaveBeenCalledTimes(1);
    });

    it('should convert string ID to UUID correctly', async () => {
      const testGroupId = '550e8400-e29b-41d4-a716-446655440099';
      const mockGroup = createMockGroup({ id: new UUID(testGroupId) });

      groupRepo.getById.mockResolvedValue(mockGroup);

      await service.getGroupById(testGroupId);

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(testGroupId));

      // Verify the UUID was properly constructed
      const [[callArgs]] = groupRepo.getById.mock.calls;
      expect(callArgs).toBeInstanceOf(UUID);
      expect(callArgs.attributes.value).toBe(testGroupId);
    });

    it('should handle invalid UUID format', async () => {
      const invalidGroupId = 'invalid-uuid-format';

      // UUID constructor throws error for invalid format
      await expect(service.getGroupById(invalidGroupId)).rejects.toThrow(
        'Invalid UUID: invalid-uuid-format',
      );

      expect(groupRepo.getById).not.toHaveBeenCalled();
    });

    it('should handle repository failure', async () => {
      groupRepo.getById.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getGroupById(validGroupId)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
    });

    it('should return group with all properties preserved', async () => {
      const completeGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Complete Group',
        description: 'Full group description',
        tenantId: new UUID(validTenantId),
        isActive: true,
      });

      groupRepo.getById.mockResolvedValue(completeGroup);

      const result = await service.getGroupById(validGroupId);

      expect(result).toBe(completeGroup);

      // Verify all properties are preserved
      expect(result?.id.attributes.value).toBe(validGroupId);
      expect(result?.attributes.name).toBe('Complete Group');
      expect(result?.attributes.description).toBe('Full group description');
      expect(result?.attributes.tenantId.attributes.value).toBe(validTenantId);
      expect(result?.attributes.isActive).toBe(true);
      expect(result?.createdAt).toBeInstanceOf(Date);
      expect(result?.updatedAt).toBeInstanceOf(Date);
      expect(result?.createdBy).toBeInstanceOf(UUID);
      expect(result?.updatedBy).toBeInstanceOf(UUID);
    });

    it('should return group with null description', async () => {
      const groupWithNullDesc = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Group Without Description',
        description: null,
      });

      groupRepo.getById.mockResolvedValue(groupWithNullDesc);

      const result = await service.getGroupById(validGroupId);

      expect(result).toBe(groupWithNullDesc);
      expect(result?.attributes.description).toBeNull();
      expect(result?.attributes.name).toBe('Group Without Description');
    });

    it('should return inactive group', async () => {
      const inactiveGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Inactive Group',
        isActive: false,
      });

      groupRepo.getById.mockResolvedValue(inactiveGroup);

      const result = await service.getGroupById(validGroupId);

      expect(result).toBe(inactiveGroup);
      expect(result?.attributes.isActive).toBe(false);
      expect(result?.attributes.name).toBe('Inactive Group');
    });

    it('should handle concurrent calls for same group ID', async () => {
      const mockGroup = createMockGroup({ id: new UUID(validGroupId) });
      groupRepo.getById.mockResolvedValue(mockGroup);

      // Make concurrent calls
      const [result1, result2, result3] = await Promise.all([
        service.getGroupById(validGroupId),
        service.getGroupById(validGroupId),
        service.getGroupById(validGroupId),
      ]);

      expect(result1).toBe(mockGroup);
      expect(result2).toBe(mockGroup);
      expect(result3).toBe(mockGroup);

      expect(groupRepo.getById).toHaveBeenCalledTimes(3);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
    });

    it('should handle concurrent calls for different group IDs', async () => {
      const groupId1 = '550e8400-e29b-41d4-a716-446655440001';
      const groupId2 = '550e8400-e29b-41d4-a716-446655440002';

      const group1 = createMockGroup({ id: new UUID(groupId1), name: 'Group 1' });
      const group2 = createMockGroup({ id: new UUID(groupId2), name: 'Group 2' });

      groupRepo.getById.mockResolvedValueOnce(group1).mockResolvedValueOnce(group2);

      const [result1, result2] = await Promise.all([
        service.getGroupById(groupId1),
        service.getGroupById(groupId2),
      ]);

      expect(result1).toBe(group1);
      expect(result2).toBe(group2);
      expect(result1?.attributes.name).toBe('Group 1');
      expect(result2?.attributes.name).toBe('Group 2');

      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(groupId1));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(groupId2));
    });

    it('should handle mix of found and not found requests', async () => {
      const existingGroupId = '550e8400-e29b-41d4-a716-446655440001';
      const nonExistentGroupId = '550e8400-e29b-41d4-a716-446655440002';

      const existingGroup = createMockGroup({ id: new UUID(existingGroupId) });

      groupRepo.getById.mockResolvedValueOnce(existingGroup).mockResolvedValueOnce(null);

      const [result1, result2] = await Promise.all([
        service.getGroupById(existingGroupId),
        service.getGroupById(nonExistentGroupId),
      ]);

      expect(result1).toBe(existingGroup);
      expect(result2).toBeNull();

      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(existingGroupId));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(nonExistentGroupId));
    });

    it('should not modify or transform the returned group entity', async () => {
      const originalGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Original Group',
      });

      groupRepo.getById.mockResolvedValue(originalGroup);

      const result = await service.getGroupById(validGroupId);

      // Should return the exact same reference
      expect(result).toBe(originalGroup);
      expect(result === originalGroup).toBe(true);
    });

    it('should handle groups from different tenants', async () => {
      const tenant1Id = '550e8400-e29b-41d4-a716-446655440001';
      const tenant2Id = '550e8400-e29b-41d4-a716-446655440002';
      const groupId1 = '550e8400-e29b-41d4-a716-446655440010';
      const groupId2 = '550e8400-e29b-41d4-a716-446655440020';

      const tenant1Group = createMockGroup({
        id: new UUID(groupId1),
        name: 'Tenant 1 Group',
        tenantId: new UUID(tenant1Id),
      });

      const tenant2Group = createMockGroup({
        id: new UUID(groupId2),
        name: 'Tenant 2 Group',
        tenantId: new UUID(tenant2Id),
      });

      groupRepo.getById.mockResolvedValueOnce(tenant1Group).mockResolvedValueOnce(tenant2Group);

      const result1 = await service.getGroupById(groupId1);
      const result2 = await service.getGroupById(groupId2);

      expect(result1?.attributes.tenantId.attributes.value).toBe(tenant1Id);
      expect(result2?.attributes.tenantId.attributes.value).toBe(tenant2Id);
      expect(result1?.attributes.name).toBe('Tenant 1 Group');
      expect(result2?.attributes.name).toBe('Tenant 2 Group');
    });

    it('should handle groups with special characters', async () => {
      const specialGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Group with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      groupRepo.getById.mockResolvedValue(specialGroup);

      const result = await service.getGroupById(validGroupId);

      expect(result?.attributes.name).toBe('Group with "quotes" & <tags>');
      expect(result?.attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle empty string description', async () => {
      const groupWithEmptyDesc = createMockGroup({
        id: new UUID(validGroupId),
        description: '',
      });

      groupRepo.getById.mockResolvedValue(groupWithEmptyDesc);

      const result = await service.getGroupById(validGroupId);

      expect(result?.attributes.description).toBe('');
    });

    it('should preserve exact timestamps', async () => {
      const specificCreatedAt = new Date('2024-01-15T10:30:00.000Z');
      const specificUpdatedAt = new Date('2024-01-20T15:45:00.000Z');

      const timestampedGroup = createMockGroup({
        id: new UUID(validGroupId),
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

      const result = await service.getGroupById(validGroupId);

      expect(result?.createdAt.getTime()).toBe(specificCreatedAt.getTime());
      expect(result?.updatedAt.getTime()).toBe(specificUpdatedAt.getTime());
    });
  });

  describe('updateGroup', () => {
    const validGroupId = '550e8400-e29b-41d4-a716-446655440003';
    const validActorId = '550e8400-e29b-41d4-a716-446655440004';

    it('should update group name only when name provided', async () => {
      const existingGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Original Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Updated Name',
        description: 'Original Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { name: 'Updated Name' };
      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);

      // Verify the group entity methods were called correctly
      expect(existingGroup.attributes.name).toBe('Updated Name');
    });

    it('should update group description only when description provided', async () => {
      const existingGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Original Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Original Name',
        description: 'Updated Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { description: 'Updated Description' };
      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });

    it('should update both name and description when both provided', async () => {
      const existingGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Original Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'New Name',
        description: 'New Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: 'New Name',
        description: 'New Description',
      };
      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });

    it('should update description to null', async () => {
      const existingGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Test Name',
        description: 'Original Description',
      });

      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Test Name',
        description: null,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { description: null };
      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });

    it('should handle empty payload without making changes', async () => {
      const existingGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Unchanged Name',
        description: 'Unchanged Description',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(existingGroup);

      const updatePayload = {};
      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(existingGroup);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);

      // Verify no entity methods were called since payload is empty
      expect(existingGroup.attributes.name).toBe('Unchanged Name');
      expect(existingGroup.attributes.description).toBe('Unchanged Description');
    });

    it('should throw NotFoundError when group does not exist', async () => {
      groupRepo.getById.mockResolvedValue(null);

      const updatePayload = { name: 'New Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, validActorId)).rejects.toThrow(
        NotFoundError,
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should include group ID in NotFoundError message', async () => {
      groupRepo.getById.mockResolvedValue(null);

      const updatePayload = { name: 'New Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, validActorId)).rejects.toThrow(
        `Group with id ${validGroupId} not found`,
      );
    });

    it('should convert string IDs to UUIDs correctly', async () => {
      const testGroupId = '550e8400-e29b-41d4-a716-446655440099';
      const testActorId = '550e8400-e29b-41d4-a716-446655440100';

      const existingGroup = createMockGroup({ id: new UUID(testGroupId) });
      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(existingGroup);

      const updatePayload = { name: 'Test Name' };
      await service.updateGroup(testGroupId, updatePayload, testActorId);

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(testGroupId));

      // Verify UUIDs were properly constructed
      const [[getByIdArgs]] = groupRepo.getById.mock.calls;
      expect(getByIdArgs).toBeInstanceOf(UUID);
      expect(getByIdArgs.attributes.value).toBe(testGroupId);
    });

    it('should handle invalid UUID format in group ID', async () => {
      const invalidGroupId = 'invalid-uuid-format';

      await expect(
        service.updateGroup(invalidGroupId, { name: 'Test' }, validActorId),
      ).rejects.toThrow('Invalid UUID: invalid-uuid-format');

      expect(groupRepo.getById).not.toHaveBeenCalled();
    });

    it('should handle invalid UUID format in actor ID', async () => {
      const invalidActorId = 'invalid-actor-uuid';
      const existingGroup = createMockGroup({ id: new UUID(validGroupId) });

      groupRepo.getById.mockResolvedValue(existingGroup);

      await expect(
        service.updateGroup(validGroupId, { name: 'Test' }, invalidActorId),
      ).rejects.toThrow('Invalid UUID: invalid-actor-uuid');

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository getById failure', async () => {
      groupRepo.getById.mockRejectedValue(new Error('Database connection failed'));

      const updatePayload = { name: 'Test Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, validActorId)).rejects.toThrow(
        'Database connection failed',
      );

      expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository save failure', async () => {
      const existingGroup = createMockGroup({ id: new UUID(validGroupId) });
      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockRejectedValue(new Error('Failed to save updated group'));

      const updatePayload = { name: 'Test Name' };

      await expect(service.updateGroup(validGroupId, updatePayload, validActorId)).rejects.toThrow(
        'Failed to save updated group',
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validGroupId));
    });

    it('should preserve existing field when only one field is updated', async () => {
      const existingGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Keep This Name',
        description: 'Keep This Description',
        isActive: true,
      });

      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Updated Name',
        description: 'Keep This Description', // Should remain unchanged
        isActive: true,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      // Only update name
      const updatePayload = { name: 'Updated Name' };
      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      // Verify original description is preserved
      expect(result.attributes.description).toBe('Keep This Description');
    });

    it('should handle special characters in name and description', async () => {
      const existingGroup = createMockGroup({ id: new UUID(validGroupId) });
      const specialName = 'Group with "quotes" & <tags>';
      const specialDescription = 'Special chars: @#$%^&*()_+{}|:"<>?';

      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: specialName,
        description: specialDescription,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: specialName,
        description: specialDescription,
      };

      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      expect(result.attributes.name).toBe(specialName);
      expect(result.attributes.description).toBe(specialDescription);
    });

    it('should handle very long names and descriptions', async () => {
      const existingGroup = createMockGroup({ id: new UUID(validGroupId) });
      const longName = 'A'.repeat(200);
      const longDescription = 'B'.repeat(500);

      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: longName,
        description: longDescription,
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = {
        name: longName,
        description: longDescription,
      };

      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      expect(result.attributes.name.length).toBe(200);
      expect(result.attributes.description!.length).toBe(500);
    });

    it('should handle empty string description', async () => {
      const existingGroup = createMockGroup({ id: new UUID(validGroupId) });
      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        description: '',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { description: '' };
      const result = await service.updateGroup(validGroupId, updatePayload, validActorId);

      expect(result).toBe(updatedGroup);
      expect(result.attributes.description).toBe('');
    });

    it('should handle concurrent update requests for same group', async () => {
      const existingGroup = createMockGroup({ id: new UUID(validGroupId) });
      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Concurrent Update',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const updatePayload = { name: 'Concurrent Update' };

      const [result1, result2, result3] = await Promise.all([
        service.updateGroup(validGroupId, updatePayload, validActorId),
        service.updateGroup(validGroupId, updatePayload, validActorId),
        service.updateGroup(validGroupId, updatePayload, validActorId),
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
        service.updateGroup(groupId1, { name: 'Updated Group 1' }, validActorId),
        service.updateGroup(groupId2, { name: 'Updated Group 2' }, validActorId),
      ]);

      expect(result1).toBe(updatedGroup1);
      expect(result2).toBe(updatedGroup2);

      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(groupId1));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(groupId2));
    });

    it('should not modify or transform the returned group entity', async () => {
      const existingGroup = createMockGroup({ id: new UUID(validGroupId) });
      const updatedGroup = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Updated Group',
      });

      groupRepo.getById.mockResolvedValue(existingGroup);
      groupRepo.save.mockResolvedValue(updatedGroup);

      const result = await service.updateGroup(
        validGroupId,
        { name: 'Updated Group' },
        validActorId,
      );

      // Should return the exact same reference from repository
      expect(result).toBe(updatedGroup);
      expect(result === updatedGroup).toBe(true);
    });

    it('should handle groups from different tenants', async () => {
      const tenant1Id = '550e8400-e29b-41d4-a716-446655440001';
      // const tenant2Id = '550e8400-e29b-41d4-a716-446655440002';

      const group1 = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Tenant 1 Group',
        tenantId: new UUID(tenant1Id),
      });

      const updatedGroup1 = createMockGroup({
        id: new UUID(validGroupId),
        name: 'Updated Tenant 1 Group',
        tenantId: new UUID(tenant1Id),
      });

      groupRepo.getById.mockResolvedValue(group1);
      groupRepo.save.mockResolvedValue(updatedGroup1);

      const result = await service.updateGroup(
        validGroupId,
        { name: 'Updated Tenant 1 Group' },
        validActorId,
      );

      expect(result.attributes.tenantId.attributes.value).toBe(tenant1Id);
      expect(result.attributes.name).toBe('Updated Tenant 1 Group');
    });
  });

  describe('updateGroup with roleIds', () => {
    const groupId = '550e8400-e29b-41d4-a716-446655440003';
    const actorId = '550e8400-e29b-41d4-a716-446655440004';

    it('should update group with roleIds successfully', async () => {
      const existingGroup = createMockGroup({
        id: new UUID(groupId),
        name: 'Original Group',
        roleIds: [],
      });

      const roleIds = [
        '550e8400-e29b-41d4-a716-446655440005',
        '550e8400-e29b-41d4-a716-446655440006',
      ];
      const updatedGroup = createMockGroup({
        id: new UUID(groupId),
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
        actorId,
      );

      expect(result).toBe(updatedGroup);
      expect(groupRepo.save).toHaveBeenCalledWith(existingGroup);
    });
  });
});
