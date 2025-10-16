import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import { InvitationService } from './invitation';
import type { IInvitationRepository, InvitationData } from '@domain/interfaces/invitation-repo';
import type {
  CreateInvitationLinkPayload,
  CreateGuestInvitationPayload,
  GuestInvitationServiceQuery,
} from '@domain/interfaces/invitation-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  NotFoundError,
  ConfigurationError,
  UniqueConstraintViolationError,
  BadValueError,
  UnprocessableEntityError,
  ForbiddenError,
} from '@intterra/errors';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { InvitationNotifier } from '../notifications/invitation-notifier';
import type { IAuthorizationService } from '@intterra/authz';
import type { IOauth2Repository, IUserRepository } from '@domain/interfaces';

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
  let mockRoleRepo: MockedObject<IRoleRepository>;
  let mockGroupRepo: MockedObject<IGroupRepository>;
  let mockInvitationNotifier: MockedObject<InvitationNotifier>;
  let authService: MockedObject<IAuthorizationService>;
  let mockExternalAuthRepo: MockedObject<IOauth2Repository>;
  let mockUserRepo: MockedObject<IUserRepository>;

  beforeEach(() => {
    // Store and set required environment variable
    vi.stubEnv('INVITATION_BASE_URL', 'https://test.example.com');
    mockInvitationRepo = {
      createInvitation: vi.fn(),
      createGuestInvitation: vi.fn(),
      getInvitationByToken: vi.fn(),
      getInvitationById: vi.fn(),
      revokeInvitation: vi.fn(),
      revokeInvitations: vi.fn(),
      deleteInvitations: vi.fn(),
      updateLastUsed: vi.fn(),
      getGuestInvitationByToken: vi.fn(),
      getGuestInvitationById: vi.fn(),
      verifyGuestTokenAndGetDetails: vi.fn(),
      markGuestInvitationAsAccepted: vi.fn(),
      getActiveGuestInvitationsByEmail: vi.fn(),
      getGuestInvitations: vi.fn(),
      getUserInvitations: vi.fn(),
      extendInvitationExpiration: vi.fn(),
    } as MockedObject<IInvitationRepository>;

    mockRoleRepo = {
      getById: vi.fn(),
      getByName: vi.fn(),
      getRolesByNames: vi.fn(),
      getRolesByTenant: vi.fn(),
      getRoleById: vi.fn(),
    } as MockedObject<IRoleRepository>;

    mockGroupRepo = {
      save: vi.fn(),
      getByName: vi.fn(),
      getById: vi.fn(),
      getByTenantId: vi.fn(),
      getGroupMembers: vi.fn(),
      getGroupByIdAndTenant: vi.fn(),
      addUsersToGroup: vi.fn(),
      validateUsersExistAndBelongToTenant: vi.fn(),
      isUserMemberOfGroup: vi.fn(),
      removeUserFromGroup: vi.fn(),
    } as MockedObject<IGroupRepository>;

    mockInvitationNotifier = {
      sendGuestInvitation: vi.fn(),
      sendGuestUserEmailVerification: vi.fn(),
    } as unknown as MockedObject<InvitationNotifier>;

    mockExternalAuthRepo = {
      getAuthUrl: vi.fn(),
      exchangeCodeForTokens: vi.fn(),
      decodeIdToken: vi.fn(),
      createAuthExternalUser: vi.fn(),
      updateAuthExternalUserEmail: vi.fn(),
      deleteAuthExternalUser: vi.fn(),
      createAuthExternalStaff: vi.fn(),
      verifyUserPassword: vi.fn(),
      changeUserPassword: vi.fn(),
      sendForgotPasswordUrl: vi.fn(),
    } as unknown as MockedObject<IOauth2Repository>;

    mockUserRepo = {
      save: vi.fn(),
      getById: vi.fn(),
      getByEmail: vi.fn(),
      getByUsername: vi.fn(),
      delete: vi.fn(),
      update: vi.fn(),
      getUsers: vi.fn(),
      getFusionAuthTenantId: vi.fn(),
    } as unknown as MockedObject<IUserRepository>;

    function mockAuthService(): MockedObject<IAuthorizationService> {
      return {
        enforceOrThrow: vi.fn(),
        can: vi.fn(),
      };
    }

    authService = mockAuthService();

    invitationService = new InvitationService(
      mockInvitationRepo,
      mockRoleRepo,
      mockGroupRepo,
      mockInvitationNotifier,
      authService,
      mockExternalAuthRepo,
      mockUserRepo,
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
    vi.unstubAllEnvs();
  });

  describe('getGuestInvitationByToken', () => {
    it('returns guest invitation details when token is valid', async () => {
      const token = 'guest-token-123';
      const repoResult = {
        id: '11111111-1111-1111-1111-111111111111',
        token,
        email: 'guest@example.com',
        agency: 'Acme Fire',
      } as any;

      (mockInvitationRepo.getGuestInvitationByToken as any).mockResolvedValueOnce(repoResult);

      const result = await invitationService.getGuestInvitationByToken(token);

      expect(mockInvitationRepo.getGuestInvitationByToken).toHaveBeenCalledWith(token);
      expect(result).toEqual({ token, email: 'guest@example.com', agency: 'Acme Fire' });
    });

    it('returns null when token is invalid or not found', async () => {
      const token = 'missing-token';
      (mockInvitationRepo.getGuestInvitationByToken as any).mockResolvedValueOnce(null);

      await expect(invitationService.getGuestInvitationByToken(token)).resolves.toBe(null);
    });
  });

  describe('acceptGuestInvitation', () => {
    const token = 'guest-token-accept-123';
    const invitationId = '123e4567-e89b-12d3-a456-426614174000';
    const tenantId = '123e4567-e89b-12d3-a456-426614174001';
    const createdBy = '123e4567-e89b-12d3-a456-426614174002';

    const payload = {
      firstName: 'Jane',
      lastName: 'Doe',
      password: 'password123',
      confirmPassword: 'password123',
      email: 'guest@example.com',
      username: 'guestuser',
      phoneNumber: '+1234567890',
      title: 'Guest',
    } as any;

    it('creates user, marks invitation accepted, and sends verification email', async () => {
      vi.stubEnv('AGENCY_URL', 'https://verify.example.com');

      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: null,
        revokedAt: null,
      });

      (mockUserRepo.getByEmail as any).mockResolvedValueOnce(null);
      (mockUserRepo.getByUsername as any).mockResolvedValueOnce(null);
      (mockExternalAuthRepo.createAuthExternalUser as any).mockResolvedValueOnce({
        authId: '123e4567-e89b-12d3-a456-426614174003',
      });
      (mockUserRepo.save as any).mockResolvedValueOnce(undefined);
      (mockInvitationRepo.markGuestInvitationAsAccepted as any).mockResolvedValueOnce(undefined);
      (mockInvitationNotifier.sendGuestUserEmailVerification as any).mockResolvedValueOnce(
        undefined,
      );

      await invitationService.acceptGuestInvitation(token, payload);

      expect(mockExternalAuthRepo.createAuthExternalUser).toHaveBeenCalledWith({
        email: payload.email,
        password: payload.password,
        firstName: payload.firstName,
        lastName: payload.lastName,
      });
      expect(mockUserRepo.save).toHaveBeenCalledTimes(1);
      expect(mockInvitationRepo.markGuestInvitationAsAccepted).toHaveBeenCalledWith(
        expect.any(UUID),
        expect.any(UUID),
        expect.any(Date),
        expect.any(String),
      );
      expect(mockInvitationNotifier.sendGuestUserEmailVerification).toHaveBeenCalledWith({
        email: payload.email,
        link: expect.stringContaining('https://verify.example.com/verify-guest-email?token='),
      });
    });

    it('throws NotFoundError when token is invalid/not found', async () => {
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce(null);

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockExternalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });

    it('throws when email does not match the invitation email', async () => {
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: 'different@example.com',
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: null,
        revokedAt: null,
      });

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        'The email provided does not match the invitation email.',
      );

      expect(mockExternalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });

    it('throws UniqueConstraintViolationError when email already exists', async () => {
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: null,
        revokedAt: null,
      });
      (mockUserRepo.getByEmail as any).mockResolvedValueOnce({ id: 'existing-user' });

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
    });

    it('throws UniqueConstraintViolationError when username already exists', async () => {
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: null,
        revokedAt: null,
      });
      (mockUserRepo.getByEmail as any).mockResolvedValueOnce(null);
      (mockUserRepo.getByUsername as any).mockResolvedValueOnce({ id: 'existing-user' });

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
    });

    it('throws UnprocessableEntityError when invitation link is expired', async () => {
      vi.stubEnv('AGENCY_URL', 'https://verify.example.com');
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() - 3600_000),
        acceptedAt: null,
        revokedAt: null,
      });

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        UnprocessableEntityError,
      );
      expect(mockExternalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
    });

    it('throws UnprocessableEntityError when invitation already accepted', async () => {
      vi.stubEnv('AGENCY_URL', 'https://verify.example.com');
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: new Date(),
        revokedAt: null,
      });

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        UnprocessableEntityError,
      );
      expect(mockExternalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
    });

    it('throws ForbiddenError when invitation is revoked', async () => {
      vi.stubEnv('AGENCY_URL', 'https://verify.example.com');
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: null,
        revokedAt: new Date(),
      });

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        ForbiddenError,
      );
      expect(mockExternalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
    });

    it('throws ConfigurationError when AGENCY_URL is missing', async () => {
      // Ensure AGENCY_URL is truly absent
      delete (process.env as any).AGENCY_URL;
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: null,
        revokedAt: null,
      });

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        ConfigurationError,
      );
      expect(mockExternalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
    });

    it('rolls back external and internal user when marking acceptance fails', async () => {
      vi.stubEnv('AGENCY_URL', 'https://verify.example.com');
      const extAuthId = '123e4567-e89b-12d3-a456-426614174003';
      (mockInvitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValueOnce({
        id: invitationId,
        tenantId,
        createdBy,
        email: payload.email,
        token,
        roles: [],
        groups: [],
        linkExpiresAt: new Date(Date.now() + 3600_000),
        acceptedAt: null,
        revokedAt: null,
      });
      (mockUserRepo.getByEmail as any).mockResolvedValueOnce(null);
      (mockUserRepo.getByUsername as any).mockResolvedValueOnce(null);
      (mockExternalAuthRepo.createAuthExternalUser as any).mockResolvedValueOnce({
        authId: extAuthId,
      });
      (mockUserRepo.save as any).mockResolvedValueOnce(undefined);
      (mockInvitationRepo.markGuestInvitationAsAccepted as any).mockRejectedValueOnce(
        new Error('mark failed'),
      );

      await expect(invitationService.acceptGuestInvitation(token, payload)).rejects.toThrow(
        /Failed to accept invitation: mark failed/,
      );

      expect(mockExternalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(expect.any(UUID));
      expect(mockUserRepo.delete).toHaveBeenCalledWith(expect.any(UUID));
    });
  });

  describe('constructor', () => {
    it('should throw ConfigurationError when INVITATION_BASE_URL is not provided', () => {
      vi.stubEnv('INVITATION_BASE_URL', '');

      expect(() => {
        new InvitationService(
          mockInvitationRepo,
          mockRoleRepo,
          mockGroupRepo,
          mockInvitationNotifier,
          authService,
          mockExternalAuthRepo,
          mockUserRepo,
        );
      }).toThrow(ConfigurationError);
    });

    it('should throw ConfigurationError with correct message when INVITATION_BASE_URL is not provided', () => {
      vi.stubEnv('INVITATION_BASE_URL', '');

      expect(() => {
        new InvitationService(
          mockInvitationRepo,
          mockRoleRepo,
          mockGroupRepo,
          mockInvitationNotifier,
          authService,
          mockExternalAuthRepo,
          mockUserRepo,
        );
      }).toThrow('INVITATION_BASE_URL environment variable is required');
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(mockPayload);

      expect(mockRoleRepo.getRoleById).toHaveBeenCalledWith(
        expect.any(UUID),
        mockPayload.roleIds![0],
      );
      expect(mockGroupRepo.getById).toHaveBeenCalledWith(mockPayload.groupIds![0]);
      expect(mockInvitationRepo.createInvitation).toHaveBeenCalled();
      expect(result.invitationData).toEqual(mockInvitationData);
      expect(result.invitationUrl).toContain('https://test.example.com/invite/');
    });

    it('should throw NotFoundError if role is not found', async () => {
      mockRoleRepo.getRoleById.mockResolvedValueOnce(null);

      await expect(invitationService.createInvitationLink(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockRoleRepo.getRoleById).toHaveBeenCalledWith(
        expect.any(UUID),
        mockPayload.roleIds![0],
      );
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if group is not found', async () => {
      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce(null);

      await expect(invitationService.createInvitationLink(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockGroupRepo.getById).toHaveBeenCalledWith(mockPayload.groupIds![0]);
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should not create invitation link without role and group validation when empty arrays provided', async () => {
      const payloadWithoutRolesAndGroups: CreateInvitationLinkPayload = {
        tenantId: mockPayload.tenantId,
        purpose: 'Test invitation',
        targetAudience: mockPayload.targetAudience,
        expiresAt: mockPayload.expiresAt,
        createdBy: mockPayload.createdBy,
        updatedBy: mockPayload.updatedBy,
        roleIds: [],
        groupIds: [],
      };
      const mockInvitationData = createMockInvitationData();

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      // here put test case of expecting a bad value error for missing roles and groups
      await expect(
        invitationService.createInvitationLink(payloadWithoutRolesAndGroups),
      ).rejects.toThrow(BadValueError);
    });

    it('should throw BadValueError when expiresAt is an invalid date', async () => {
      const invalidDatePayload: CreateInvitationLinkPayload = {
        ...mockPayload,
        expiresAt: 'invalid-date' as any,
      } as any;

      await expect(invitationService.createInvitationLink(invalidDatePayload)).rejects.toThrow(
        BadValueError,
      );
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should throw BadValueError when expiresAt is not in the future', async () => {
      const pastDate = new Date(Date.now() - 60_000).toISOString();
      const pastPayload: CreateInvitationLinkPayload = {
        ...mockPayload,
        expiresAt: pastDate,
      } as any;

      await expect(invitationService.createInvitationLink(pastPayload)).rejects.toThrow(
        BadValueError,
      );
      expect(mockInvitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should validate multiple role IDs and throw error if any missing', async () => {
      const payloadWithMultipleRoles: CreateInvitationLinkPayload = {
        ...mockPayload,
        roleIds: [
          new UUID('123e4567-e89b-12d3-a456-426614174003'),
          new UUID('123e4567-e89b-12d3-a456-426614174005'),
        ],
      };

      mockRoleRepo.getRoleById
        .mockResolvedValueOnce({ id: 'role1' } as any)
        .mockResolvedValueOnce(null);

      await expect(
        invitationService.createInvitationLink(payloadWithMultipleRoles),
      ).rejects.toThrow(NotFoundError);

      expect(mockRoleRepo.getRoleById).toHaveBeenCalledWith(
        expect.any(UUID),
        payloadWithMultipleRoles.roleIds![1],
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
        roleIds: [new UUID()],
        groupIds: [new UUID()],
      };
      const mockInvitationData = createMockInvitationData();

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
      mockInvitationRepo.createInvitation.mockResolvedValueOnce(mockInvitationData);

      const result = await invitationService.createInvitationLink(payloadWithoutRolesAndGroups);

      expect(result.invitationUrl).toContain('https://test.example.com/invite/');
    });

    it('should throw BadValueError when expiresAt is invalid or not in the future', async () => {
      const invalid: CreateInvitationLinkPayload = {
        ...mockPayload,
        expiresAt: 'nope' as any,
      } as any;
      await expect(invitationService.createInvitationLink(invalid)).rejects.toThrow(BadValueError);

      const past: CreateInvitationLinkPayload = {
        ...mockPayload,
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      } as any;
      await expect(invitationService.createInvitationLink(past)).rejects.toThrow(BadValueError);
    });

    it('should create invitation with correct repository parameters', async () => {
      const mockInvitationData = createMockInvitationData();

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

    it('should validate linkExpiresAt and accountExpiresAt must be future dates', async () => {
      // Satisfy pre-validation of roles/groups and duplicates
      mockRoleRepo.getRoleById.mockResolvedValue({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValue({ id: 'group1' } as any);
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);

      const invalidLinkPayload = {
        ...mockPayload,
        linkExpiresAt: new Date(Date.now() - 1000).toISOString(),
      } as any;
      await expect(invitationService.createGuestInvitations(invalidLinkPayload)).rejects.toThrow(
        BadValueError,
      );

      const invalidAccountPayload = {
        ...mockPayload,
        accountExpiresAt: new Date(Date.now() - 1000).toISOString(),
      } as any;
      await expect(invitationService.createGuestInvitations(invalidAccountPayload)).rejects.toThrow(
        BadValueError,
      );
    });

    it('should handle email sending failures gracefully', async () => {
      const mockGuestInvitation1 = { ...createMockGuestInvitation(), email: 'test1@example.com' };
      const mockGuestInvitation2 = { ...createMockGuestInvitation(), email: 'test2@example.com' };

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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
      mockRoleRepo.getRoleById.mockResolvedValueOnce(null);

      await expect(invitationService.createGuestInvitations(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).not.toHaveBeenCalled();
      expect(mockInvitationRepo.createGuestInvitation).not.toHaveBeenCalled();
      expect(mockInvitationNotifier.sendGuestInvitation).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if group is not found', async () => {
      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce(null);

      await expect(invitationService.createGuestInvitations(mockPayload)).rejects.toThrow(
        NotFoundError,
      );

      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).not.toHaveBeenCalled();
      expect(mockInvitationRepo.createGuestInvitation).not.toHaveBeenCalled();
      expect(mockInvitationNotifier.sendGuestInvitation).not.toHaveBeenCalled();
    });

    it('should create guest invitations without role and group validation when empty arrays provided', async () => {
      const payloadWithoutRolesAndGroups: CreateGuestInvitationPayload = {
        tenantId: mockPayload.tenantId,
        emails: ['test@example.com'],
        linkExpiresAt: mockPayload.linkExpiresAt,
        accountExpiresAt: mockPayload.accountExpiresAt,
        purpose: 'Guest invitation',
        createdBy: mockPayload.createdBy,
        updatedBy: mockPayload.updatedBy,
        roleIds: [mockPayload.roleIds[0]],
        groupIds: [mockPayload.groupIds[0]],
      };
      const mockGuestInvitation = createMockGuestInvitation();

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation.mockResolvedValueOnce(mockGuestInvitation);
      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue();

      const result = await invitationService.createGuestInvitations(payloadWithoutRolesAndGroups);

      expect(mockGroupRepo.getById).toHaveBeenCalled();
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

      mockRoleRepo.getRoleById.mockResolvedValueOnce({ id: 'role1' } as any);
      mockGroupRepo.getById.mockResolvedValueOnce({ id: 'group1' } as any);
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

  describe('getGuestInvitations', () => {
    const mockQuery: GuestInvitationServiceQuery = {
      tenantId: '123e4567-e89b-12d3-a456-426614174001',
      pagination: {
        page: 1,
        limit: 20,
      },
    };

    function createMockGuestInvitationWithRoles(): any {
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
        roles: [
          {
            id: '123e4567-e89b-12d3-a456-426614174003',
            name: 'Test Role',
            description: 'Test role description',
          },
        ],
        groups: [
          {
            id: '123e4567-e89b-12d3-a456-426614174004',
            name: 'Test Group',
            description: 'Test group description',
          },
        ],
      };
    }

    it('should return guest invitations with default parameters', async () => {
      const mockGuestInvitation = createMockGuestInvitationWithRoles();
      const mockRepoResponse = {
        guestInvitations: [mockGuestInvitation],
        total: 1,
        analytics: {
          totalInvitations: 1,
          pending: 1,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      const result = await invitationService.getGuestInvitations(mockQuery);

      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith({
        tenantId: mockQuery.tenantId,
        pagination: {
          page: 1,
          limit: 20,
          offset: 0,
        },
      });

      expect(result).toEqual({
        guestInvitations: [
          {
            id: mockGuestInvitation.id,
            tenantId: mockGuestInvitation.tenantId,
            email: mockGuestInvitation.email,
            token: mockGuestInvitation.token,
            linkExpiresAt: mockGuestInvitation.linkExpiresAt,
            accountExpiresAt: mockGuestInvitation.accountExpiresAt,
            purpose: mockGuestInvitation.purpose,
            acceptedAt: mockGuestInvitation.acceptedAt,
            acceptedUserId: mockGuestInvitation.acceptedUserId,
            revokedAt: mockGuestInvitation.revokedAt,
            revokedBy: mockGuestInvitation.revokedBy,
            createdAt: mockGuestInvitation.createdAt,
            updatedAt: mockGuestInvitation.updatedAt,
            createdBy: mockGuestInvitation.createdBy,
            updatedBy: mockGuestInvitation.updatedBy,
            isDeleted: mockGuestInvitation.isDeleted,
            roles: mockGuestInvitation.roles,
            groups: mockGuestInvitation.groups,
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 20,
        },
        analytics: mockRepoResponse.analytics,
      });
    });

    it('should handle pagination correctly', async () => {
      const queryWithPagination: GuestInvitationServiceQuery = {
        ...mockQuery,
        pagination: {
          page: 3,
          limit: 10,
        },
      };

      const mockRepoResponse = {
        guestInvitations: [],
        total: 25,
        analytics: {
          totalInvitations: 25,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      const result = await invitationService.getGuestInvitations(queryWithPagination);

      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith({
        tenantId: queryWithPagination.tenantId,
        pagination: {
          page: 3,
          limit: 10,
          offset: 20, // (3-1) * 10
        },
      });

      expect(result.pagination).toEqual({
        total: 25,
        page: 3,
        limit: 10,
      });
    });

    it('should pass filters to repository when provided', async () => {
      const queryWithFilters: GuestInvitationServiceQuery = {
        ...mockQuery,
        filters: {
          status: ['pending', 'accepted'],
          email: 'test@example.com',
          roleIds: ['123e4567-e89b-12d3-a456-426614174003'],
          groupIds: ['123e4567-e89b-12d3-a456-426614174004'],
        },
      };

      const mockRepoResponse = {
        guestInvitations: [],
        total: 0,
        analytics: {
          totalInvitations: 0,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      await invitationService.getGuestInvitations(queryWithFilters);

      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith({
        tenantId: queryWithFilters.tenantId,
        pagination: {
          page: 1,
          limit: 20,
          offset: 0,
        },
        filters: queryWithFilters.filters,
      });
    });

    it('should pass sort parameters to repository when provided', async () => {
      const queryWithSort: GuestInvitationServiceQuery = {
        ...mockQuery,
        sort: {
          field: 'email',
          direction: 'desc',
        },
      };

      const mockRepoResponse = {
        guestInvitations: [],
        total: 0,
        analytics: {
          totalInvitations: 0,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      await invitationService.getGuestInvitations(queryWithSort);

      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith({
        tenantId: queryWithSort.tenantId,
        pagination: {
          page: 1,
          limit: 20,
          offset: 0,
        },
        sort: queryWithSort.sort,
      });
    });

    it('should pass search parameter to repository when provided', async () => {
      const queryWithSearch: GuestInvitationServiceQuery = {
        ...mockQuery,
        search: 'john',
      };

      const mockRepoResponse = {
        guestInvitations: [],
        total: 0,
        analytics: {
          totalInvitations: 0,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      await invitationService.getGuestInvitations(queryWithSearch);

      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith({
        tenantId: queryWithSearch.tenantId,
        pagination: {
          page: 1,
          limit: 20,
          offset: 0,
        },
        search: 'john',
      });
    });

    it('should handle all query parameters together', async () => {
      const complexQuery: GuestInvitationServiceQuery = {
        tenantId: '123e4567-e89b-12d3-a456-426614174001',
        pagination: {
          page: 2,
          limit: 15,
        },
        filters: {
          status: ['pending'],
          email: 'test@example.com',
        },
        sort: {
          field: 'createdAt',
          direction: 'asc',
        },
        search: 'guest',
      };

      const mockRepoResponse = {
        guestInvitations: [],
        total: 0,
        analytics: {
          totalInvitations: 0,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      await invitationService.getGuestInvitations(complexQuery);

      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith({
        tenantId: complexQuery.tenantId,
        pagination: {
          page: 2,
          limit: 15,
          offset: 15, // (2-1) * 15
        },
        filters: complexQuery.filters,
        sort: complexQuery.sort,
        search: 'guest',
      });
    });

    it('should return empty list when no invitations found', async () => {
      const mockRepoResponse = {
        guestInvitations: [],
        total: 0,
        analytics: {
          totalInvitations: 0,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      const result = await invitationService.getGuestInvitations(mockQuery);

      expect(result).toEqual({
        guestInvitations: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
        analytics: mockRepoResponse.analytics,
      });
    });

    it('should return multiple guest invitations correctly', async () => {
      const mockGuestInvitation1 = createMockGuestInvitationWithRoles();
      const mockGuestInvitation2 = {
        ...createMockGuestInvitationWithRoles(),
        id: '123e4567-e89b-12d3-a456-426614174005',
        email: 'test2@example.com',
        roles: [],
        groups: [],
      };

      const mockRepoResponse = {
        guestInvitations: [mockGuestInvitation1, mockGuestInvitation2],
        total: 2,
        analytics: {
          totalInvitations: 2,
          pending: 0,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      const result = await invitationService.getGuestInvitations(mockQuery);

      expect(result.guestInvitations).toHaveLength(2);
      expect(result.guestInvitations[0].email).toBe('test@example.com');
      expect(result.guestInvitations[1].email).toBe('test2@example.com');
      expect(result.guestInvitations[0].roles).toHaveLength(1);
      expect(result.guestInvitations[1].roles).toHaveLength(0);
      expect(result.pagination.total).toBe(2);
    });

    it('should handle repository errors', async () => {
      const repositoryError = new Error('Database connection failed');
      mockInvitationRepo.getGuestInvitations.mockRejectedValueOnce(repositoryError);

      await expect(invitationService.getGuestInvitations(mockQuery)).rejects.toThrow(
        'Database connection failed',
      );
    });

    it('should transform guest invitation data correctly', async () => {
      const mockGuestInvitation = createMockGuestInvitationWithRoles();
      const mockRepoResponse = {
        guestInvitations: [mockGuestInvitation],
        total: 1,
        analytics: {
          totalInvitations: 1,
          pending: 1,
          accepted: 0,
          expired: 0,
        },
      };

      mockInvitationRepo.getGuestInvitations.mockResolvedValueOnce(mockRepoResponse);

      const result = await invitationService.getGuestInvitations(mockQuery);

      const [transformedInvitation] = result.guestInvitations;

      // Verify that all fields are correctly mapped
      expect(transformedInvitation.id).toBe(mockGuestInvitation.id);
      expect(transformedInvitation.tenantId).toBe(mockGuestInvitation.tenantId);
      expect(transformedInvitation.email).toBe(mockGuestInvitation.email);
      expect(transformedInvitation.token).toBe(mockGuestInvitation.token);
      expect(transformedInvitation.linkExpiresAt).toBe(mockGuestInvitation.linkExpiresAt);
      expect(transformedInvitation.accountExpiresAt).toBe(mockGuestInvitation.accountExpiresAt);
      expect(transformedInvitation.purpose).toBe(mockGuestInvitation.purpose);
      expect(transformedInvitation.acceptedAt).toBe(mockGuestInvitation.acceptedAt);
      expect(transformedInvitation.acceptedUserId).toBe(mockGuestInvitation.acceptedUserId);
      expect(transformedInvitation.revokedAt).toBe(mockGuestInvitation.revokedAt);
      expect(transformedInvitation.revokedBy).toBe(mockGuestInvitation.revokedBy);
      expect(transformedInvitation.createdAt).toBe(mockGuestInvitation.createdAt);
      expect(transformedInvitation.updatedAt).toBe(mockGuestInvitation.updatedAt);
      expect(transformedInvitation.createdBy).toBe(mockGuestInvitation.createdBy);
      expect(transformedInvitation.updatedBy).toBe(mockGuestInvitation.updatedBy);
      expect(transformedInvitation.isDeleted).toBe(mockGuestInvitation.isDeleted);
      expect(transformedInvitation.roles).toEqual(mockGuestInvitation.roles);
      expect(transformedInvitation.groups).toEqual(mockGuestInvitation.groups);
    });
  });

  describe('InvitationService.getUserInvitations', () => {
    it('returns mapped user invitations with pagination and analytics', async () => {
      const service = invitationService;
      const tenantId = '11111111-1111-1111-1111-111111111111';

      const repoResult = {
        userInvitations: [
          {
            id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            tenantId,
            purpose: 'Team invite',
            token: 'tok-123',
            targetAudience: 'MY_AGENCY_USERS',
            expiresAt: new Date('2025-12-31T23:59:59.999Z'),
            revokedAt: null,
            revokedBy: null,
            lastUsedAt: null,
            createdAt: new Date('2025-01-01T00:00:00.000Z'),
            roles: [],
            groups: [],
          },
        ],
        total: 1,
        analytics: {
          totalInvitations: 1,
          active: 1,
          revoked: 0,
          expiring: 0,
          unused: 1,
          expired: 0,
          totalUsers: 1,
        },
      };

      (mockInvitationRepo.getUserInvitations as any).mockResolvedValueOnce(repoResult);

      const result = await service.getUserInvitations({
        tenantId,
        pagination: { page: 1, limit: 20, offset: 0 },
      } as any);

      expect(mockInvitationRepo.getUserInvitations).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 1, limit: 20, offset: 0 },
      });

      expect(result.userInvitations[0]).toEqual(
        expect.objectContaining({
          id: repoResult.userInvitations[0].id,
          tenantId,
          purpose: 'Team invite',
          token: 'tok-123',
          targetAudience: 'MY_AGENCY_USERS',
          roles: [],
          groups: [],
        }),
      );
      expect(result.pagination).toEqual({ total: 1, page: 1, limit: 20 });
      expect(result.analytics).toEqual(repoResult.analytics);
    });

    it('computes offset and passes filters/sort/search', async () => {
      const tenantId = '22222222-2222-2222-2222-222222222222';

      (mockInvitationRepo.getUserInvitations as any).mockResolvedValueOnce({
        userInvitations: [],
        total: 0,
        analytics: {
          totalInvitations: 0,
          active: 0,
          revoked: 0,
          expiring: 0,
          unused: 0,
          expired: 0,
          totalUsers: 0,
        },
      });

      await invitationService.getUserInvitations({
        tenantId,
        pagination: { page: 2, limit: 10, offset: 10 },
        filters: { status: ['pending'], roleIds: ['r1'], groupIds: ['g1'] },
        sort: { field: 'createdAt', direction: 'desc' },
        search: 'team',
      } as any);

      expect(mockInvitationRepo.getUserInvitations).toHaveBeenCalledWith({
        tenantId,
        pagination: { page: 2, limit: 10, offset: 10 },
        filters: { status: ['pending'], roleIds: ['r1'], groupIds: ['g1'] },
        sort: { field: 'createdAt', direction: 'desc' },
        search: 'team',
      });
    });

    it('propagates repository errors', async () => {
      const tenantId = '33333333-3333-3333-3333-333333333333';
      (mockInvitationRepo.getUserInvitations as any).mockRejectedValueOnce(new Error('DB error'));

      await expect(
        invitationService.getUserInvitations({
          tenantId,
          pagination: { page: 1, limit: 20, offset: 0 },
        } as any),
      ).rejects.toThrow('DB error');
    });
  });
  describe('extendInvitationExpiration', () => {
    const principal = {
      sub: 'user-123',
      tenantId: new UUID().attributes.value,
      roles: [],
      permissions: [],
    } as any;

    it('extends expiration for multiple invitations when date is in future and ids are valid', async () => {
      const nowPlusDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const ids = [
        new UUID('4b777390-9e64-4180-bf17-e144561be965'),
        new UUID('c75c868e-8209-4bce-8f1b-f09ee3f48b96'),
      ];

      // validateIds relies on repo returning non-null for each id
      const existingSoonerExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now
      (mockInvitationRepo.getInvitationById as any)
        .mockResolvedValueOnce({ ...createMockInvitationData(), expiresAt: existingSoonerExpiry })
        .mockResolvedValueOnce({ ...createMockInvitationData(), expiresAt: existingSoonerExpiry });

      await invitationService.extendInvitationExpiration(nowPlusDay as any, ids, principal);

      expect(mockInvitationRepo.getInvitationById).toHaveBeenCalledTimes(2);
      expect(mockInvitationRepo.extendInvitationExpiration).toHaveBeenCalledWith(
        expect.any(Date),
        ids,
        principal,
      );
    });

    it('throws BadValueError if new expiration is not in the future', async () => {
      const nowOrPast = new Date(Date.now() - 1000);
      const ids = [new UUID('c75c868e-8209-4bce-8f1b-f09ee3f48b96')];

      await expect(
        invitationService.extendInvitationExpiration(nowOrPast as any, ids, principal),
      ).rejects.toThrow(BadValueError);

      expect(mockInvitationRepo.extendInvitationExpiration).not.toHaveBeenCalled();
    });

    it('throws BadValueError if attempting to shorten existing expiration', async () => {
      const ids = [
        new UUID('4b777390-9e64-4180-bf17-e144561be965'),
        new UUID('c75c868e-8209-4bce-8f1b-f09ee3f48b96'),
      ];
      const existingFuture = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const shorterNew = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      (mockInvitationRepo.getInvitationById as any)
        .mockResolvedValueOnce({ ...createMockInvitationData(), expiresAt: existingFuture })
        .mockResolvedValueOnce({ ...createMockInvitationData(), expiresAt: existingFuture });

      await expect(
        invitationService.extendInvitationExpiration(shorterNew as any, ids, principal),
      ).rejects.toThrow(BadValueError);

      expect(mockInvitationRepo.extendInvitationExpiration).not.toHaveBeenCalled();
    });

    it('validates invitation ids and throws NotFoundError when some do not exist', async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000);
      const ids = [
        new UUID('4b777390-9e64-4180-bf17-e144561be965'),
        new UUID('8c82e897-711f-4c14-a15b-3d76799b7879'),
      ];

      // First exists, second missing => validateIds should raise NotFoundError
      (mockInvitationRepo.getInvitationById as any)
        .mockResolvedValueOnce(createMockInvitationData())
        .mockResolvedValueOnce(null);

      await expect(
        invitationService.extendInvitationExpiration(future as any, ids, principal),
      ).rejects.toThrow(NotFoundError);

      expect(mockInvitationRepo.extendInvitationExpiration).not.toHaveBeenCalled();
    });
  });

  describe('revokeInvitations', () => {
    const userId = new UUID('123e4567-e89b-12d3-a456-426614174111');
    const tenantId = new UUID('123e4567-e89b-12d3-a456-426614174222');

    const principal = {
      authenticated: true,
      userId: userId,
      tenantId: tenantId,
    } as any;

    it('revokes invitations after authz and id validation', async () => {
      const id1 = new UUID('123e4567-e89b-12d3-a456-426614174333');
      const id2 = new UUID('123e4567-e89b-12d3-a456-426614174444');

      authService.enforceOrThrow.mockResolvedValueOnce(undefined as any);
      mockInvitationRepo.getInvitationById
        .mockResolvedValueOnce({ id: id1.attributes.value } as any)
        .mockResolvedValueOnce({ id: id2.attributes.value } as any);
      (mockInvitationRepo.revokeInvitations as any).mockResolvedValueOnce(undefined as any);

      await invitationService.revokeInvitations([id1, id2], tenantId, principal);

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'invitation:revoke', {
        kind: 'invitation',
        tenant: tenantId.attributes.value,
        service: expect.any(String),
        uri: `tenant/${tenantId.attributes.value}/users/invitations`,
      });
      expect(mockInvitationRepo.getInvitationById).toHaveBeenCalledTimes(2);
      expect(mockInvitationRepo.getInvitationById).toHaveBeenNthCalledWith(1, id1);
      expect(mockInvitationRepo.getInvitationById).toHaveBeenNthCalledWith(2, id2);
      expect(mockInvitationRepo.revokeInvitations).toHaveBeenCalledWith(
        [id1, id2],
        tenantId,
        principal.userId,
      );
    });

    it('throws NotFoundError when any invitation id does not exist', async () => {
      const id1 = new UUID('123e4567-e89b-12d3-a456-426614174333');
      const id2 = new UUID('123e4567-e89b-12d3-a456-426614174445');

      authService.enforceOrThrow.mockResolvedValueOnce(undefined as any);
      mockInvitationRepo.getInvitationById
        .mockResolvedValueOnce({ id: id1.attributes.value } as any)
        .mockResolvedValueOnce(null as any);

      await expect(
        invitationService.revokeInvitations([id1, id2], tenantId, principal),
      ).rejects.toThrow(NotFoundError);

      expect(mockInvitationRepo.revokeInvitations).not.toHaveBeenCalled();
    });

    it('propagates authz errors', async () => {
      const id1 = new UUID('123e4567-e89b-12d3-a456-426614174333');
      authService.enforceOrThrow.mockRejectedValueOnce(new Error('forbidden'));

      await expect(invitationService.revokeInvitations([id1], tenantId, principal)).rejects.toThrow(
        'forbidden',
      );

      expect(mockInvitationRepo.getInvitationById).not.toHaveBeenCalled();
      expect(mockInvitationRepo.revokeInvitations).not.toHaveBeenCalled();
    });
  });

  describe('deleteInvitations', () => {
    const userId = new UUID('123e4567-e89b-12d3-a456-426614174333');
    const tenantId = new UUID('123e4567-e89b-12d3-a456-426614174444');

    const principal = {
      authenticated: true,
      userId: userId,
      tenantId: tenantId,
    } as any;

    it('deletes invitations after authz and id validation', async () => {
      const id1 = new UUID('123e4567-e89b-12d3-a456-426614174555');
      const id2 = new UUID('123e4567-e89b-12d3-a456-426614174666');

      authService.enforceOrThrow.mockResolvedValue(undefined as any);
      mockInvitationRepo.getInvitationById
        .mockResolvedValueOnce({ id: id1.attributes.value } as any)
        .mockResolvedValueOnce({ id: id2.attributes.value } as any);
      mockInvitationRepo.deleteInvitations.mockResolvedValue(undefined as any);

      await invitationService.deleteInvitations([id1, id2], tenantId, principal);

      // authz check
      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'invitation:delete', {
        kind: 'invitation',
        tenant: tenantId.attributes.value,
        service: expect.any(String),
        uri: `tenant/${tenantId.attributes.value}/users/invitations`,
      });

      // id validation
      expect(mockInvitationRepo.getInvitationById).toHaveBeenCalledTimes(2);
      expect(mockInvitationRepo.getInvitationById).toHaveBeenCalledWith(id1);
      expect(mockInvitationRepo.getInvitationById).toHaveBeenCalledWith(id2);

      // deletion
      expect(mockInvitationRepo.deleteInvitations).toHaveBeenCalledWith([id1, id2], tenantId);
    });

    it('throws NotFoundError when any invitation id does not exist', async () => {
      const id1 = new UUID('123e4567-e89b-12d3-a456-426614174777');
      const id2 = new UUID('123e4567-e89b-12d3-a456-426614174888');

      authService.enforceOrThrow.mockResolvedValue(undefined as any);
      mockInvitationRepo.getInvitationById
        .mockResolvedValueOnce({ id: id1.attributes.value } as any)
        .mockResolvedValueOnce(null as any);

      await expect(
        invitationService.deleteInvitations([id1, id2], tenantId, principal),
      ).rejects.toThrow(NotFoundError);

      expect(mockInvitationRepo.deleteInvitations).not.toHaveBeenCalled();
    });

    it('propagates authz errors', async () => {
      const id1 = new UUID('123e4567-e89b-12d3-a456-426614174999');

      authService.enforceOrThrow.mockRejectedValue(new Error('forbidden'));

      await expect(invitationService.deleteInvitations([id1], tenantId, principal)).rejects.toThrow(
        'forbidden',
      );

      expect(mockInvitationRepo.getInvitationById).not.toHaveBeenCalled();
      expect(mockInvitationRepo.deleteInvitations).not.toHaveBeenCalled();
    });
  });
});
