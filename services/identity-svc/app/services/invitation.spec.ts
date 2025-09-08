import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import { InvitationService } from './invitation';
import { Role, Group } from '@domain/entities';
import type { IInvitationRepository, InvitationData } from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { CreateInvitationLinkPayload } from '@domain/interfaces/invitation-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, ConfigurationError } from '@intterra/errors';

const FUTURE_EXPIRES_AT = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

function createMockRole(overrides = {}): Role {
  return new Role(
    {
      name: 'Test Role',
      description: 'A test role',
      moduleId: new UUID(),
      isActive: true,
      ...overrides,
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

function createMockGroup(overrides = {}): Group {
  return new Group(
    {
      name: 'Test Group',
      description: 'A test group',
      tenantId: new UUID(),
      isActive: true,
      ...overrides,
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

function createMockInvitationData(): InvitationData {
  return {
    id: '123e4567-e89b-12d3-a456-426614174000',
    tenantId: '123e4567-e89b-12d3-a456-426614174001',
    purpose: 'Test invitation',
    token: 'test-token-123',
    targetAudience: 'MY_AGENCY_USERS',
    expiresAt: new Date(FUTURE_EXPIRES_AT),
    revokedAt: null,
    revokedBy: null,
    lastUsedAt: null,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: '123e4567-e89b-12d3-a456-426614174002',
    updatedBy: '123e4567-e89b-12d3-a456-426614174002',
    isDeleted: false,
    roleIds: [],
    groupIds: [],
  };
}

describe('InvitationService', () => {
  let invitationService: InvitationService;
  let mockInvitationRepo: MockedObject<IInvitationRepository>;
  let mockRoleRepo: MockedObject<IRoleRepository>;
  let mockGroupRepo: MockedObject<IGroupRepository>;
  let originalEnvVar: string | undefined;

  beforeEach(() => {
    // Store and set required environment variable
    originalEnvVar = process.env['INVITATION-BASE-URL'];
    process.env['INVITATION-BASE-URL'] = 'https://test.example.com';
    mockInvitationRepo = {
      createInvitation: vi.fn(),
      getInvitationByToken: vi.fn(),
      getInvitationById: vi.fn(),
      revokeInvitation: vi.fn(),
      updateLastUsed: vi.fn(),
    };

    mockRoleRepo = {
      getById: vi.fn(),
      getByName: vi.fn(),
      getRolesByNames: vi.fn(),
      getRolesByTenant: vi.fn(),
    } as MockedObject<IRoleRepository>;

    mockGroupRepo = {
      getById: vi.fn(),
      getByName: vi.fn(),
      save: vi.fn(),
      getByTenantId: vi.fn(),
    } as MockedObject<IGroupRepository>;

    invitationService = new InvitationService(mockInvitationRepo, mockRoleRepo, mockGroupRepo);

    // Mock crypto.randomBytes
    vi.mock('crypto', () => ({
      randomBytes: vi.fn().mockReturnValue({
        toString: vi.fn().mockReturnValue('mockedtoken123'),
      }),
    }));
  });

  afterEach(() => {
    // Restore original environment variable
    if (originalEnvVar !== undefined) {
      process.env['INVITATION-BASE-URL'] = originalEnvVar;
    } else {
      delete process.env['INVITATION-BASE-URL'];
    }
  });

  describe('constructor', () => {
    it('should throw ConfigurationError when INVITATION-BASE-URL is not provided', () => {
      delete process.env['INVITATION-BASE-URL'];

      expect(() => {
        new InvitationService(mockInvitationRepo, mockRoleRepo, mockGroupRepo);
      }).toThrow(ConfigurationError);
    });

    it('should throw ConfigurationError with correct message when INVITATION-BASE-URL is not provided', () => {
      delete process.env['INVITATION-BASE-URL'];

      expect(() => {
        new InvitationService(mockInvitationRepo, mockRoleRepo, mockGroupRepo);
      }).toThrow('INVITATION-BASE-URL environment variable is required');
    });
  });

  describe('createInvitationLink', () => {
    const mockPayload: CreateInvitationLinkPayload = {
      tenantId: '123e4567-e89b-12d3-a456-426614174001',
      purpose: 'Test invitation',
      targetAudience: 'MY_AGENCY_USERS',
      expiresAt: FUTURE_EXPIRES_AT,
      roleIds: [new UUID('123e4567-e89b-12d3-a456-426614174003')],
      groupIds: [new UUID('123e4567-e89b-12d3-a456-426614174004')],
      createdBy: '123e4567-e89b-12d3-a456-426614174002',
      updatedBy: '123e4567-e89b-12d3-a456-426614174002',
    };

    it('should create an invitation link successfully', async () => {
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();
      const mockInvitationData = createMockInvitationData();

      mockRoleRepo.getById.mockResolvedValueOnce(mockRole);
      mockGroupRepo.getById.mockResolvedValueOnce(mockGroup);
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(mockPayload);

      expect(mockRoleRepo.getById).toHaveBeenCalledWith(mockPayload.roleIds![0]);
      expect(mockGroupRepo.getById).toHaveBeenCalledWith(mockPayload.groupIds![0]);
      expect(mockInvitationRepo.createInvitation).toHaveBeenCalled();
      expect(result.invitationData).toEqual(mockInvitationData);
      expect(result.invitationUrl).toContain('https://test.example.com/invite/');
    });

    it('should throw NotFoundError if role is not found', async () => {
      mockRoleRepo.getById.mockResolvedValueOnce(null);

      await expect(invitationService.createInvitationLink(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockRoleRepo.getById).toHaveBeenCalledWith(mockPayload.roleIds![0]);
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if group is not found', async () => {
      const mockRole = createMockRole();
      mockRoleRepo.getById.mockResolvedValueOnce(mockRole);
      mockGroupRepo.getById.mockResolvedValueOnce(null);

      await expect(invitationService.createInvitationLink(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockGroupRepo.getById).toHaveBeenCalledWith(mockPayload.groupIds![0]);
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should create invitation link without role and group validation when not provided', async () => {
      const payloadWithoutRolesAndGroups: CreateInvitationLinkPayload = {
        tenantId: mockPayload.tenantId,
        purpose: 'Test invitation',
        targetAudience: mockPayload.targetAudience,
        expiresAt: mockPayload.expiresAt,
        createdBy: mockPayload.createdBy,
        updatedBy: mockPayload.updatedBy,
      };
      const mockInvitationData = createMockInvitationData();

      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(payloadWithoutRolesAndGroups);

      expect(mockRoleRepo.getById).not.toHaveBeenCalled();
      expect(mockGroupRepo.getById).not.toHaveBeenCalled();
      expect(mockInvitationRepo.createInvitation).toHaveBeenCalled();
      expect(result.invitationData).toEqual(mockInvitationData);
    });

    it('should validate multiple role IDs and throw error if any missing', async () => {
      const payloadWithMultipleRoles: CreateInvitationLinkPayload = {
        ...mockPayload,
        roleIds: [
          new UUID('123e4567-e89b-12d3-a456-426614174003'),
          new UUID('123e4567-e89b-12d3-a456-426614174005'),
        ],
      };

      const mockRole = createMockRole();
      mockRoleRepo.getById.mockResolvedValueOnce(mockRole).mockResolvedValueOnce(null);

      await expect(
        invitationService.createInvitationLink(payloadWithMultipleRoles),
      ).rejects.toThrow(NotFoundError);

      expect(mockRoleRepo.getById).toHaveBeenCalledTimes(2);
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should generate invitation URL with configured base URL', async () => {
      const payloadWithoutRolesAndGroups: CreateInvitationLinkPayload = {
        tenantId: mockPayload.tenantId,
        purpose: 'Test invitation',
        targetAudience: mockPayload.targetAudience,
        expiresAt: mockPayload.expiresAt,
        createdBy: mockPayload.createdBy,
        updatedBy: mockPayload.updatedBy,
      };
      const mockInvitationData = createMockInvitationData();

      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(payloadWithoutRolesAndGroups);

      expect(result.invitationUrl).toContain('https://test.example.com/invite/');
    });

    it('should create invitation with correct repository parameters', async () => {
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();
      const mockInvitationData = createMockInvitationData();

      mockRoleRepo.getById.mockResolvedValueOnce(mockRole);
      mockGroupRepo.getById.mockResolvedValueOnce(mockGroup);
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      await invitationService.createInvitationLink(mockPayload);

      expect(mockInvitationRepo.createInvitation).toHaveBeenCalledWith({
        tenantId: expect.any(UUID),
        purpose: mockPayload.purpose,
        token: expect.any(String),
        targetAudience: mockPayload.targetAudience,
        expiresAt: expect.any(Date),
        createdBy: expect.any(UUID),
        updatedBy: expect.any(UUID),
        roleIds: mockPayload.roleIds,
        groupIds: mockPayload.groupIds,
      });
    });
  });
});
