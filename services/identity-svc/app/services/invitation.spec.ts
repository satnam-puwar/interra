import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import { InvitationService } from './invitation';
import type { IInvitationRepository, InvitationData } from '@domain/interfaces/invitation-repo';
import type {
  CreateInvitationLinkPayload,
  CreateGuestInvitationPayload,
} from '@domain/interfaces/invitation-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  NotFoundError,
  ConfigurationError,
  UniqueConstraintViolationError,
} from '@intterra/errors';
import type { RoleValidator } from '../validators/role.validator';
import type { GroupValidator } from '../validators/group.validator';
import type { InvitationNotifier } from '../notifications/invitation-notifier';

const FUTURE_EXPIRES_AT = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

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
  let mockRoleValidator: MockedObject<RoleValidator>;
  let mockGroupValidator: MockedObject<GroupValidator>;
  let mockInvitationNotifier: MockedObject<InvitationNotifier>;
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
      getGuestInvitationByToken: vi.fn(),
      getGuestInvitationById: vi.fn(),
      getActiveGuestInvitationsByEmail: vi.fn(),
    } as MockedObject<IInvitationRepository>;

    mockRoleValidator = {
      validateRoleIds: vi.fn(),
    } as MockedObject<RoleValidator>;

    mockGroupValidator = {
      validateGroupIds: vi.fn(),
    } as MockedObject<GroupValidator>;

    mockInvitationNotifier = {
      sendGuestInvitation: vi.fn(),
    } as MockedObject<InvitationNotifier>;

    invitationService = new InvitationService(
      mockInvitationRepo,
      mockRoleValidator,
      mockGroupValidator,
      mockInvitationNotifier,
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
        new InvitationService(
          mockInvitationRepo,
          mockRoleValidator,
          mockGroupValidator,
          mockInvitationNotifier,
        );
      }).toThrow(ConfigurationError);
    });

    it('should throw ConfigurationError with correct message when INVITATION-BASE-URL is not provided', () => {
      delete process.env['INVITATION-BASE-URL'];

      expect(() => {
        new InvitationService(
          mockInvitationRepo,
          mockRoleValidator,
          mockGroupValidator,
          mockInvitationNotifier,
        );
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
      const mockInvitationData = createMockInvitationData();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(mockPayload);

      expect(mockRoleValidator.validateRoleIds).toHaveBeenCalledWith(
        mockPayload.roleIds,
        expect.any(UUID),
      );
      expect(mockGroupValidator.validateGroupIds).toHaveBeenCalledWith(mockPayload.groupIds);
      expect(mockInvitationRepo.createInvitation).toHaveBeenCalled();
      expect(result.invitationData).toEqual(mockInvitationData);
      expect(result.invitationUrl).toContain('https://test.example.com/invite/');
    });

    it('should throw NotFoundError if role is not found', async () => {
      mockRoleValidator.validateRoleIds.mockRejectedValueOnce(new NotFoundError('Roles not found'));

      await expect(invitationService.createInvitationLink(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockRoleValidator.validateRoleIds).toHaveBeenCalledWith(
        mockPayload.roleIds,
        expect.any(UUID),
      );
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if group is not found', async () => {
      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockRejectedValueOnce(
        new NotFoundError('Groups not found'),
      );

      await expect(invitationService.createInvitationLink(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockGroupValidator.validateGroupIds).toHaveBeenCalledWith(mockPayload.groupIds);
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

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(payloadWithoutRolesAndGroups);

      expect(mockRoleValidator.validateRoleIds).toHaveBeenCalledWith(undefined, expect.any(UUID));
      expect(mockGroupValidator.validateGroupIds).toHaveBeenCalledWith(undefined);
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

      mockRoleValidator.validateRoleIds.mockRejectedValueOnce(new NotFoundError('Roles not found'));

      await expect(
        invitationService.createInvitationLink(payloadWithMultipleRoles),
      ).rejects.toThrow(NotFoundError);

      expect(mockRoleValidator.validateRoleIds).toHaveBeenCalledWith(
        payloadWithMultipleRoles.roleIds,
        expect.any(UUID),
      );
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

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(payloadWithoutRolesAndGroups);

      expect(result.invitationUrl).toContain('https://test.example.com/invite/');
    });

    it('should create invitation with correct repository parameters', async () => {
      const mockInvitationData = createMockInvitationData();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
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
      const mockGuestInvitation1 = { ...createMockGuestInvitation(), email: 'test1@example.com' };
      const mockGuestInvitation2 = { ...createMockGuestInvitation(), email: 'test2@example.com' };

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation
        .mockResolvedValueOnce(mockGuestInvitation1)
        .mockResolvedValueOnce(mockGuestInvitation2);
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

      const result = await invitationService.createGuestInvitations(mockPayload);

      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalledTimes(2);
      expect(mockInvitationNotifier.sendGuestInvitation).toHaveBeenCalledTimes(2);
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
      const mockGuestInvitation1 = { ...createMockGuestInvitation(), email: 'test1@example.com' };
      const mockGuestInvitation2 = { ...createMockGuestInvitation(), email: 'test2@example.com' };

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation
        .mockResolvedValueOnce(mockGuestInvitation1)
        .mockResolvedValueOnce(mockGuestInvitation2);

      // First email succeeds, second fails
      mockInvitationNotifier.sendGuestInvitation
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
      mockRoleValidator.validateRoleIds.mockRejectedValueOnce(new NotFoundError('Roles not found'));

      await expect(invitationService.createGuestInvitations(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).not.toHaveBeenCalled();
      expect(mockInvitationRepo.createGuestInvitation).not.toHaveBeenCalled();
      expect(mockInvitationNotifier.sendGuestInvitation).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if group is not found', async () => {
      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockRejectedValueOnce(
        new NotFoundError('Groups not found'),
      );

      await expect(invitationService.createGuestInvitations(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).not.toHaveBeenCalled();
      expect(mockInvitationRepo.createGuestInvitation).not.toHaveBeenCalled();
      expect(mockInvitationNotifier.sendGuestInvitation).not.toHaveBeenCalled();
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

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

      const result = await invitationService.createGuestInvitations(payloadWithoutRolesAndGroups);

      expect(mockRoleValidator.validateRoleIds).toHaveBeenCalledWith(undefined, expect.any(UUID));
      expect(mockGroupValidator.validateGroupIds).toHaveBeenCalledWith(undefined);
      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalled();
      expect(mockInvitationNotifier.sendGuestInvitation).toHaveBeenCalled();
      expect(result.guestInvitations).toHaveLength(1);
    });

    it('should send emails with correct content', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['test@example.com'],
      };
      const mockGuestInvitation = createMockGuestInvitation();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

      await invitationService.createGuestInvitations(payloadWithSingleEmail);

      expect(mockInvitationNotifier.sendGuestInvitation).toHaveBeenCalledWith({
        email: 'test@example.com',
        link: expect.stringContaining('https://test.example.com/guest-invite/'),
        linkExpiresAt: expect.any(Date),
      });
    });

    it('should generate guest invitation URLs with correct format', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['test@example.com'],
      };
      const mockGuestInvitation = createMockGuestInvitation();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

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

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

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

    it('should throw UniqueConstraintViolationError if active invitation already exists for an email', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['existing@example.com'],
      };
      const existingInvitation = createMockGuestInvitation();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValueOnce([
        existingInvitation,
      ]);

      await expect(
        invitationService.createGuestInvitations(payloadWithSingleEmail),
      ).rejects.toThrow(UniqueConstraintViolationError);

      expect(mockInvitationRepo.createGuestInvitation).not.toHaveBeenCalled();
      expect(mockInvitationNotifier.sendGuestInvitation).not.toHaveBeenCalled();
    });

    it('should throw UniqueConstraintViolationError with correct message for single existing invitation', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['existing@example.com'],
      };
      const existingInvitation = createMockGuestInvitation();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValueOnce([
        existingInvitation,
      ]);

      await expect(
        invitationService.createGuestInvitations(payloadWithSingleEmail),
      ).rejects.toThrow('Active invitations already exist for: existing@example.com');
    });

    it('should throw UniqueConstraintViolationError with correct message for multiple existing invitations', async () => {
      const payloadWithMultipleEmails: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['existing1@example.com', 'new@example.com', 'existing2@example.com'],
      };
      const existingInvitation = createMockGuestInvitation();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail
        .mockResolvedValueOnce([existingInvitation]) // existing1@example.com
        .mockResolvedValueOnce([]) // new@example.com
        .mockResolvedValueOnce([existingInvitation]); // existing2@example.com

      await expect(
        invitationService.createGuestInvitations(payloadWithMultipleEmails),
      ).rejects.toThrow(
        'Active invitations already exist for: existing1@example.com, existing2@example.com',
      );
    });

    it('should check active invitations for each email with correct tenant ID', async () => {
      const payloadWithMultipleEmails: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['test1@example.com', 'test2@example.com'],
      };

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation.mockResolvedValue(createMockGuestInvitation());
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

      await invitationService.createGuestInvitations(payloadWithMultipleEmails);

      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).toHaveBeenCalledTimes(2);
      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).toHaveBeenCalledWith(
        expect.any(UUID),
        'test1@example.com',
      );
      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).toHaveBeenCalledWith(
        expect.any(UUID),
        'test2@example.com',
      );
    });

    it('should proceed with invitation creation when no active invitations exist', async () => {
      const payloadWithSingleEmail: CreateGuestInvitationPayload = {
        ...mockPayload,
        emails: ['new@example.com'],
      };
      const mockGuestInvitation = createMockGuestInvitation();

      mockRoleValidator.validateRoleIds.mockResolvedValueOnce();
      mockGroupValidator.validateGroupIds.mockResolvedValueOnce();
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValueOnce([]);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

      const result = await invitationService.createGuestInvitations(payloadWithSingleEmail);

      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).toHaveBeenCalledWith(
        expect.any(UUID),
        'new@example.com',
      );
      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalledTimes(1);
      expect(result.guestInvitations).toHaveLength(1);
    });
  });
});
