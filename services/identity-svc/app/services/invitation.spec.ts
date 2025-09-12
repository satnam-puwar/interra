import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import { InvitationService } from './invitation';
import { Role, Group } from '@domain/entities';
import type { IInvitationRepository, InvitationData } from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { IEmailService } from '@domain/interfaces/email-service';
import type {
  CreateInvitationLinkPayload,
  CreateGuestInvitationPayload,
} from '@domain/interfaces/invitation-service';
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

function createMockGuestInvitation(): any {
  return {
    id: '123e4567-e89b-12d3-a456-426614174000',
    tenantId: '123e4567-e89b-12d3-a456-426614174001',
    email: 'test@example.com',
    token: 'guest-token-123',
    linkExpiresAt: new Date(FUTURE_EXPIRES_AT),
    accountExpiresAt: new Date(FUTURE_EXPIRES_AT),
    purpose: 'Guest invitation',
    acceptedAt: null,
    acceptedUserId: null,
    revokedAt: null,
    revokedBy: null,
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
  let mockEmailService: MockedObject<IEmailService>;
  let originalEnvVar: string | undefined;

  beforeEach(() => {
    // Store and set required environment variable
    originalEnvVar = process.env['INVITATION-BASE-URL'];
    process.env['INVITATION-BASE-URL'] = 'https://test.example.com';
    mockInvitationRepo = {
      createInvitation: vi.fn(),
      createGuestInvitation: vi.fn(),
      getInvitationByToken: vi.fn(),
      getInvitationById: vi.fn(),
      revokeInvitation: vi.fn(),
      updateLastUsed: vi.fn(),
    } as MockedObject<IInvitationRepository>;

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

    mockEmailService = {
      sendEmail: vi.fn(),
    } as MockedObject<IEmailService>;

    invitationService = new InvitationService(
      mockInvitationRepo,
      mockRoleRepo,
      mockGroupRepo,
      mockEmailService,
    );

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
        new InvitationService(mockInvitationRepo, mockRoleRepo, mockGroupRepo, mockEmailService);
      }).toThrow(ConfigurationError);
    });

    it('should throw ConfigurationError with correct message when INVITATION-BASE-URL is not provided', () => {
      delete process.env['INVITATION-BASE-URL'];

      expect(() => {
        new InvitationService(mockInvitationRepo, mockRoleRepo, mockGroupRepo, mockEmailService);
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

  describe('createGuestInvitations', () => {
    const mockPayload: CreateGuestInvitationPayload = {
      tenantId: '123e4567-e89b-12d3-a456-426614174001',
      emails: ['test1@example.com', 'test2@example.com'],
      linkExpiresAt: FUTURE_EXPIRES_AT,
      accountExpiresAt: FUTURE_EXPIRES_AT,
      purpose: 'Guest invitation',
      roleIds: [new UUID('123e4567-e89b-12d3-a456-426614174003')],
      groupIds: [new UUID('123e4567-e89b-12d3-a456-426614174004')],
      createdBy: '123e4567-e89b-12d3-a456-426614174002',
      updatedBy: '123e4567-e89b-12d3-a456-426614174002',
    };

    it('should create guest invitations and send emails concurrently', async () => {
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();
      const mockGuestInvitation1 = { ...createMockGuestInvitation(), email: 'test1@example.com' };
      const mockGuestInvitation2 = { ...createMockGuestInvitation(), email: 'test2@example.com' };

      mockRoleRepo.getById.mockResolvedValue(mockRole);
      mockGroupRepo.getById.mockResolvedValue(mockGroup);
      mockInvitationRepo.createGuestInvitation
        .mockResolvedValueOnce(mockGuestInvitation1)
        .mockResolvedValueOnce(mockGuestInvitation2);
      mockEmailService.sendEmail.mockResolvedValue();

      const result = await invitationService.createGuestInvitations(mockPayload);

      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalledTimes(2);
      expect(mockEmailService.sendEmail).toHaveBeenCalledTimes(2);
      expect(result.guestInvitations).toHaveLength(2);
      expect(result.invitationUrls).toHaveLength(2);
      expect(result.invitationUrls[0]).toMatchObject({
        email: 'test1@example.com',
        url: expect.stringContaining('https://test.example.com/guest-invite/'),
      });
      expect(result.invitationUrls[1]).toMatchObject({
        email: 'test2@example.com',
        url: expect.stringContaining('https://test.example.com/guest-invite/'),
      });
    });

    it('should handle email sending failures gracefully', async () => {
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();
      const mockGuestInvitation1 = { ...createMockGuestInvitation(), email: 'test1@example.com' };
      const mockGuestInvitation2 = { ...createMockGuestInvitation(), email: 'test2@example.com' };

      mockRoleRepo.getById.mockResolvedValue(mockRole);
      mockGroupRepo.getById.mockResolvedValue(mockGroup);
      mockInvitationRepo.createGuestInvitation
        .mockResolvedValueOnce(mockGuestInvitation1)
        .mockResolvedValueOnce(mockGuestInvitation2);

      // First email succeeds, second fails
      mockEmailService.sendEmail
        .mockResolvedValueOnce()
        .mockRejectedValueOnce(new Error('Email service unavailable'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // No-op implementation for test
      });

      const result = await invitationService.createGuestInvitations(mockPayload);

      expect(result.guestInvitations).toHaveLength(2);
      expect(result.invitationUrls).toHaveLength(2);
      expect(consoleSpy).toHaveBeenCalledWith(
        'Failed to send invitation email to test2@example.com:',
        expect.any(Error),
      );

      consoleSpy.mockRestore();
    });

    it('should throw NotFoundError if role is not found', async () => {
      mockRoleRepo.getById.mockResolvedValueOnce(null);

      await expect(invitationService.createGuestInvitations(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockInvitationRepo.createGuestInvitation).not.toHaveBeenCalled();
      expect(mockEmailService.sendEmail).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if group is not found', async () => {
      const mockRole = createMockRole();
      mockRoleRepo.getById.mockResolvedValueOnce(mockRole);
      mockGroupRepo.getById.mockResolvedValueOnce(null);

      await expect(invitationService.createGuestInvitations(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockInvitationRepo.createGuestInvitation).not.toHaveBeenCalled();
      expect(mockEmailService.sendEmail).not.toHaveBeenCalled();
    });

    it('should create guest invitations without role and group validation when not provided', async () => {
      const payloadWithoutRolesAndGroups: CreateGuestInvitationPayload = {
        tenantId: mockPayload.tenantId,
        emails: ['test@example.com'],
        linkExpiresAt: mockPayload.linkExpiresAt,
        accountExpiresAt: mockPayload.accountExpiresAt,
        purpose: 'Guest invitation',
        createdBy: mockPayload.createdBy,
        updatedBy: mockPayload.updatedBy,
      };
      const mockGuestInvitation = createMockGuestInvitation();

      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockEmailService.sendEmail.mockResolvedValue();

      const result = await invitationService.createGuestInvitations(payloadWithoutRolesAndGroups);

      expect(mockRoleRepo.getById).not.toHaveBeenCalled();
      expect(mockGroupRepo.getById).not.toHaveBeenCalled();
      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalled();
      expect(mockEmailService.sendEmail).toHaveBeenCalled();
      expect(result.guestInvitations).toHaveLength(1);
    });

    it('should send emails with correct content', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['test@example.com'],
      };
      const mockGuestInvitation = createMockGuestInvitation();
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();

      mockRoleRepo.getById.mockResolvedValue(mockRole);
      mockGroupRepo.getById.mockResolvedValue(mockGroup);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockEmailService.sendEmail.mockResolvedValue();

      await invitationService.createGuestInvitations(payloadWithSingleEmail);

      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'test@example.com',
        subject: 'Your Intterra Guest Account Invitation',
        html: expect.stringContaining('Intterra Guest Account Invitation'),
      });
    });

    it('should generate guest invitation URLs with correct format', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['test@example.com'],
      };
      const mockGuestInvitation = createMockGuestInvitation();
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();

      mockRoleRepo.getById.mockResolvedValue(mockRole);
      mockGroupRepo.getById.mockResolvedValue(mockGroup);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockEmailService.sendEmail.mockResolvedValue();

      const result = await invitationService.createGuestInvitations(payloadWithSingleEmail);

      expect(result.invitationUrls[0].url).toMatch(
        /^https:\/\/test\.example\.com\/guest-invite\/\w+$/,
      );
    });

    it('should create guest invitation with correct repository parameters', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['test@example.com'],
      };
      const mockGuestInvitation = createMockGuestInvitation();
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();

      mockRoleRepo.getById.mockResolvedValue(mockRole);
      mockGroupRepo.getById.mockResolvedValue(mockGroup);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockEmailService.sendEmail.mockResolvedValue();

      await invitationService.createGuestInvitations(payloadWithSingleEmail);

      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalledWith({
        tenantId: expect.any(UUID),
        email: 'test@example.com',
        token: expect.any(String),
        linkExpiresAt: expect.any(Date),
        accountExpiresAt: expect.any(Date),
        purpose: payloadWithSingleEmail.purpose,
        createdBy: expect.any(UUID),
        updatedBy: expect.any(UUID),
        roleIds: payloadWithSingleEmail.roleIds,
        groupIds: payloadWithSingleEmail.groupIds,
      });
    });
  });
});
