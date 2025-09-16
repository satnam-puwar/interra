import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { GroupValidator } from './group.validator';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { Group } from '@domain/entities';

function createMockGroup(): Group {
  return new Group(
    {
      name: 'Test Group',
      description: 'A test group',
      tenantId: new UUID(),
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

describe('GroupValidator', () => {
  let groupValidator: GroupValidator;
  let mockGroupRepo: MockedObject<IGroupRepository>;

  beforeEach(() => {
    mockGroupRepo = {
      getById: vi.fn(),
      getByName: vi.fn(),
      save: vi.fn(),
      getByTenantId: vi.fn(),
    } as MockedObject<IGroupRepository>;

    groupValidator = new GroupValidator(mockGroupRepo);
  });

  describe('validateGroupIds', () => {
    const groupId1 = new UUID();
    const groupId2 = new UUID();

    it('should return early if no groupIds provided', async () => {
      await groupValidator.validateGroupIds(undefined);
      await groupValidator.validateGroupIds([]);

      expect(mockGroupRepo.getById).not.toHaveBeenCalled();
    });

    it('should validate all groupIds successfully', async () => {
      const mockGroup = createMockGroup();
      mockGroupRepo.getById.mockResolvedValue(mockGroup);

      await groupValidator.validateGroupIds([groupId1, groupId2]);

      expect(mockGroupRepo.getById).toHaveBeenCalledTimes(2);
      expect(mockGroupRepo.getById).toHaveBeenCalledWith(groupId1);
      expect(mockGroupRepo.getById).toHaveBeenCalledWith(groupId2);
    });

    it('should throw NotFoundError if any groupId is not found', async () => {
      const mockGroup = createMockGroup();
      mockGroupRepo.getById.mockResolvedValueOnce(mockGroup).mockResolvedValueOnce(null);

      await expect(groupValidator.validateGroupIds([groupId1, groupId2])).rejects.toThrow(
        NotFoundError,
      );

      expect(mockGroupRepo.getById).toHaveBeenCalledTimes(2);
    });

    it('should throw NotFoundError with correct message for missing groups', async () => {
      mockGroupRepo.getById.mockResolvedValue(null);

      await expect(groupValidator.validateGroupIds([groupId1])).rejects.toThrow(
        `Groups not found: ${groupId1.attributes.value}`,
      );
    });

    it('should throw NotFoundError with multiple missing group IDs', async () => {
      mockGroupRepo.getById.mockResolvedValue(null);

      await expect(groupValidator.validateGroupIds([groupId1, groupId2])).rejects.toThrow(
        `Groups not found: ${groupId1.attributes.value}, ${groupId2.attributes.value}`,
      );
    });
  });
});
