import { describe, it, beforeEach, afterEach, expect, vi, type MockedObject } from 'vitest';
import { InvitationService } from './invitation';
import type {
  IInvitationRepository,
  UserInvitationRepoQuery,
} from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { InvitationNotifier } from '../notifications/invitation-notifier';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  BadValueError,
  ConfigurationError,
  NotFoundError,
  UniqueConstraintViolationError,
} from '@intterra/errors';
// const FUTURE_EXPIRES_AT = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

let randomBytesMock: (size: number) => Buffer;
vi.mock('crypto', () => ({
  randomBytes: (size: number): Buffer => randomBytesMock(size),
}));

describe('InvitationService', () => {
  let invitationService: InvitationService;
  let mockInvitationRepo: MockedObject<IInvitationRepository>;
  let mockRoleRepo: MockedObject<IRoleRepository>;
  let mockGroupRepo: MockedObject<IGroupRepository>;
  let mockInvitationNotifier: MockedObject<InvitationNotifier>;
  let authService: MockedObject<IAuthorizationService>;
  const baseUrl = 'https://test.example.com';

  beforeEach(() => {
    // Store and set required environment variable
    vi.stubEnv('INVITATION_BASE_URL', 'https://test.example.com');
    mockInvitationRepo = {
      createInvitation: vi.fn(),
      createGuestInvitation: vi.fn(),
      getInvitationByToken: vi.fn(),
      getInvitationById: vi.fn(),
      revokeInvitation: vi.fn(),
      deleteInvitations: vi.fn(),
      updateLastUsed: vi.fn(),
      getGuestInvitationByToken: vi.fn(),
      getGuestInvitationById: vi.fn(),
      getActiveGuestInvitationsByEmail: vi.fn(),
      getGuestInvitations: vi.fn(),
      getUserInvitations: vi.fn(),
      extendInvitationExpiration: vi.fn(),
      getInvitationWithUsages: vi.fn(),
      revokeGuestInvitation: vi.fn(),
      revokeInvitations: vi.fn(),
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
    } as MockedObject<InvitationNotifier>;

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
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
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
        );
      }).toThrow('INVITATION_BASE_URL environment variable is required');
    });
  });

  describe('createInvitationLink', () => {
    it('creates an invitation link with roles and groups validation', async () => {
      const tenantId = new UUID();
      const creator = new UUID();
      const updater = new UUID();
      const roleId = new UUID();
      const groupId = new UUID();

      // Mock role and group existence
      mockRoleRepo.getRoleById.mockResolvedValue({} as any);
      mockGroupRepo.getById.mockResolvedValue({} as any);

      // Mock token
      const tokenBuffer = Buffer.alloc(32, 1); // 32 bytes => 64 hex chars of '01'
      randomBytesMock = (): Buffer => tokenBuffer as any;

      // Mock repo create
      const created = { id: new UUID(), token: tokenBuffer.toString('hex') } as any;
      mockInvitationRepo.createInvitation.mockResolvedValue(created);

      const payload = {
        tenantId: tenantId.attributes.value,
        purpose: 'test-purpose',
        targetAudience: 'users' as const,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        createdBy: creator.attributes.value,
        updatedBy: updater.attributes.value,
        roleIds: [roleId],
        groupIds: [groupId],
      };

      const result = await invitationService.createInvitationLink(payload as any);

      expect(mockRoleRepo.getRoleById).toHaveBeenCalledWith(tenantId, roleId);
      expect(mockGroupRepo.getById).toHaveBeenCalledWith(groupId);
      expect(mockInvitationRepo.createInvitation).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId, token: tokenBuffer.toString('hex') }),
      );
      expect(result.invitationUrl).toBe(`${baseUrl}/invite/${tokenBuffer.toString('hex')}`);
      expect(result.invitationData).toBe(created);
    });
  });

  describe('createGuestInvitations', () => {
    it('throws when duplicate emails have active invitations', async () => {
      const tenantId = new UUID();
      const creator = new UUID();
      const updater = new UUID();
      const emails = ['a@x.com', 'b@x.com'];

      // No role/group validation errors
      mockRoleRepo.getRoleById.mockResolvedValue({} as any);
      mockGroupRepo.getById.mockResolvedValue({} as any);

      // Active invitations for first email only
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockImplementation((_, email) => {
        return email === 'a@x.com' ? ([{ id: new UUID() }] as any) : ([] as any);
      });

      const payload = {
        tenantId: tenantId.attributes.value,
        emails,
        linkExpiresAt: new Date(Date.now() + 86400000).toISOString(),
        accountExpiresAt: new Date(Date.now() + 2 * 86400000).toISOString(),
        purpose: 'guest',
        createdBy: creator.attributes.value,
        updatedBy: updater.attributes.value,
        roleIds: [],
        groupIds: [],
      };

      await expect(invitationService.createGuestInvitations(payload as any)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
      await expect(invitationService.createGuestInvitations(payload as any)).rejects.toThrow(
        'Active invitations already exist for: a@x.com',
      );
    });

    it('creates guest invitations, generates URLs and sends emails (with partial send failures)', async () => {
      const tenantId = new UUID();
      const creator = new UUID();
      const updater = new UUID();
      const emails = ['a@x.com', 'b@x.com'];

      // No duplicates
      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([] as any);

      // Token mocks - deterministic
      const tokens = [Buffer.alloc(32, 2), Buffer.alloc(32, 3)];
      let i = 0;
      randomBytesMock = (): Buffer => tokens[i++ % tokens.length] as any;

      // Repo createGuestInvitation mock
      mockInvitationRepo.createGuestInvitation.mockImplementation(async (args: any) => {
        await Promise.resolve();
        return {
          id: new UUID().attributes.value,
          tenantId: args.tenantId,
          email: args.email,
          token: args.token,
          linkExpiresAt: args.linkExpiresAt,
          accountExpiresAt: args.accountExpiresAt,
          purpose: args.purpose ?? 'guest',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: (args.createdBy as UUID)?.attributes?.value ?? new UUID().attributes.value,
          updatedBy: (args.updatedBy as UUID)?.attributes?.value ?? new UUID().attributes.value,
          isDeleted: false,
          roles: [],
          groups: [],
        } as any;
      });

      // Notifier: first resolves, second rejects
      mockInvitationNotifier.sendGuestInvitation
        .mockResolvedValueOnce(undefined as any)
        .mockRejectedValueOnce(new Error('SMTP down'));

      const payload = {
        tenantId: tenantId.attributes.value,
        emails,
        linkExpiresAt: new Date(Date.now() + 86400000).toISOString(),
        accountExpiresAt: new Date(Date.now() + 2 * 86400000).toISOString(),
        purpose: 'guest',
        createdBy: creator.attributes.value,
        updatedBy: updater.attributes.value,
      };

      const result = await invitationService.createGuestInvitations(payload as any);

      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalledTimes(2);
      expect(result.guestInvitations).toHaveLength(2);
      expect(result.invitationUrls).toEqual([
        { email: 'a@x.com', url: `${baseUrl}/guest-invite/${tokens[0].toString('hex')}` },
        { email: 'b@x.com', url: `${baseUrl}/guest-invite/${tokens[1].toString('hex')}` },
      ]);
      expect(mockInvitationNotifier.sendGuestInvitation).toHaveBeenCalledTimes(2);
    });
  });

  describe('getGuestInvitations', () => {
    it('maps repository response to service response', async () => {
      const tenantId = new UUID();
      const repoResult = {
        guestInvitations: [
          {
            id: new UUID().attributes.value,
            tenantId: tenantId.attributes.value,
            email: 'a@x.com',
            token: 'tok',
            linkExpiresAt: new Date('2025-01-01T00:00:00Z'),
            accountExpiresAt: new Date('2025-02-01T00:00:00Z'),
            purpose: 'guest',
            acceptedAt: null,
            acceptedUserId: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: new Date('2024-01-01T00:00:00Z'),
            updatedAt: new Date('2024-01-02T00:00:00Z'),
            createdBy: new UUID().attributes.value,
            updatedBy: new UUID().attributes.value,
            isDeleted: false,
            roles: [],
            groups: [],
          },
        ],
        total: 1,
      } as any;
      mockInvitationRepo.getGuestInvitations.mockResolvedValue(repoResult);

      const result = await invitationService.getGuestInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 2, limit: 10 },
      } as any);

      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: tenantId.attributes.value,
          pagination: { page: 2, limit: 10, offset: 10 },
        }),
      );
      expect(result.pagination).toEqual({ total: 1, page: 2, limit: 10 });
      expect(result.guestInvitations[0].email).toBe('a@x.com');
    });
  });

  describe('getUserInvitations', () => {
    it('maps repository response to service response', async () => {
      const tenantId = new UUID();
      const repoResult = {
        userInvitations: [
          {
            id: new UUID().attributes.value,
            tenantId: tenantId.attributes.value,
            purpose: 'invite-users',
            token: 'toku',
            targetAudience: 'users',
            expiresAt: new Date('2025-03-01T00:00:00Z'),
            revokedAt: null,
            revokedBy: null,
            lastUsedAt: null,
            createdAt: new Date('2024-01-01T00:00:00Z'),
            roles: [],
            groups: [],
          },
        ],
        total: 1,
      } as any;
      mockInvitationRepo.getUserInvitations.mockResolvedValue(repoResult);

      const query: UserInvitationRepoQuery = {
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 5 } as any,
      } as any;

      const result = await invitationService.getUserInvitations(query);

      expect(mockInvitationRepo.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({ pagination: { page: 1, limit: 5, offset: 0 } }),
      );
      expect(result.pagination).toEqual({ total: 1, page: 1, limit: 5 });
      expect(result.userInvitations[0].targetAudience).toBe('users');
    });
  });
  describe('extendInvitationExpiration', () => {
    it('throws if new expiration is not in the future', async () => {
      const now = new Date();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      await expect(
        invitationService.extendInvitationExpiration(now, [new UUID()], principal),
      ).rejects.toThrow(BadValueError);
      await expect(
        invitationService.extendInvitationExpiration(now, [new UUID()], principal),
      ).rejects.toThrow('New expiration date must be in the future');
    });

    it('throws if any invitation would be shortened', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const id1 = new UUID();
      const newDate = new Date(Date.now() + 3600_000); // +1h
      mockInvitationRepo.getInvitationById.mockResolvedValue({
        expiresAt: new Date(Date.now() + 7200_000),
      } as any);

      await expect(
        invitationService.extendInvitationExpiration(newDate, [id1], principal),
      ).rejects.toThrow(BadValueError);
      await expect(
        invitationService.extendInvitationExpiration(newDate, [id1], principal),
      ).rejects.toThrow('New expiration date must not be earlier than current expiration');
    });

    it('extends expiration for valid invitations', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const ids = [new UUID(), new UUID()];
      const newDate = new Date(Date.now() + 24 * 3600_000);
      // Existing invites with earlier dates
      mockInvitationRepo.getInvitationById
        .mockResolvedValueOnce({ expiresAt: new Date(Date.now() + 3600_000) } as any)
        .mockResolvedValueOnce({ expiresAt: new Date(Date.now() + 7200_000) } as any);

      await invitationService.extendInvitationExpiration(newDate, ids, principal);

      expect(mockInvitationRepo.extendInvitationExpiration).toHaveBeenCalledWith(
        newDate,
        ids,
        principal,
      );
    });
  });

  describe('getInvitationById', () => {
    it('authorizes and returns invitation details', async () => {
      const id = new UUID();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const invitation = { id: id.attributes.value, token: 't' } as any;
      mockInvitationRepo.getInvitationWithUsages.mockResolvedValue(invitation);

      const result = await invitationService.getInvitationById(id, principal, principal.tenantId);

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:users',
        expect.objectContaining({ uri: expect.stringContaining('/invitations/users') }),
      );
      expect(mockInvitationRepo.getInvitationWithUsages).toHaveBeenCalledWith(
        id,
        principal.tenantId,
      );
      expect(result).toEqual(invitation);
    });

    it('returns null when invitation not found', async () => {
      const id = new UUID();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      mockInvitationRepo.getInvitationWithUsages.mockResolvedValue(null);

      const result = await invitationService.getInvitationById(id, principal, principal.tenantId);
      expect(result).toBeNull();
    });
  });

  describe('getGuestInvitationById', () => {
    it('authorizes and returns guest invitation details', async () => {
      const id = new UUID();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const invitation = { id: id.attributes.value, token: 't' } as any;
      mockInvitationRepo.getGuestInvitationById.mockResolvedValue(invitation);

      const result = await invitationService.getGuestInvitationById(
        id,
        principal,
        principal.tenantId,
      );

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:guests',
        expect.objectContaining({ uri: expect.stringContaining('/invitations/guests') }),
      );
      expect(mockInvitationRepo.getGuestInvitationById).toHaveBeenCalledWith(
        id,
        principal.tenantId,
      );
      expect(result).toEqual(invitation);
    });

    it('returns null when guest invitation not found', async () => {
      const id = new UUID();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      mockInvitationRepo.getGuestInvitationById.mockResolvedValue(null);

      const result = await invitationService.getGuestInvitationById(
        id,
        principal,
        principal.tenantId,
      );
      expect(result).toBeNull();
    });
  });

  describe('revokeGuestInvitation', () => {
    it('authorizes, revokes and returns revoked invitations', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const ids = [new UUID(), new UUID()];
      const revoked = [{ id: ids[0].attributes.value }, { id: ids[1].attributes.value }];
      mockInvitationRepo.revokeGuestInvitation.mockResolvedValue(revoked as any);

      const result = await invitationService.revokeGuestInvitation(
        ids,
        principal,
        principal.tenantId,
      );

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:revoke',
        expect.objectContaining({ uri: expect.stringContaining('/invitations/guests/revoke') }),
      );
      expect(mockInvitationRepo.revokeGuestInvitation).toHaveBeenCalledWith(
        ids,
        principal.userId,
        principal.tenantId,
      );
      expect(result).toEqual(revoked);
    });

    it('throws when no invitations are revoked', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const ids = [new UUID()];
      mockInvitationRepo.revokeGuestInvitation.mockResolvedValue([] as any);

      await expect(
        invitationService.revokeGuestInvitation(ids, principal, principal.tenantId),
      ).rejects.toThrow(BadValueError);
      await expect(
        invitationService.revokeGuestInvitation(ids, principal, principal.tenantId),
      ).rejects.toThrow('No invitations were revoked. Please check the provided IDs.');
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
