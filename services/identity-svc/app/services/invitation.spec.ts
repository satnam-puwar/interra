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
  UniqueConstraintViolationError,
} from '@intterra/errors';
let randomBytesMock: (size: number) => Buffer;
vi.mock('crypto', () => ({
  randomBytes: (size: number): Buffer => randomBytesMock(size),
}));

function mockInvitationRepo(): MockedObject<IInvitationRepository> {
  return {
    createInvitation: vi.fn(),
    createGuestInvitation: vi.fn(),
    getActiveGuestInvitationsByEmail: vi.fn(),
    getGuestInvitations: vi.fn(),
    getUserInvitations: vi.fn(),
    getInvitationById: vi.fn(),
    extendInvitationExpiration: vi.fn(),
    getInvitationWithUsages: vi.fn(),
    getGuestInvitationById: vi.fn(),
    revokeGuestInvitation: vi.fn(),
  } as any;
}

function mockRoleRepo(): MockedObject<IRoleRepository> {
  return {
    getRoleById: vi.fn(),
  } as any;
}

function mockGroupRepo(): MockedObject<IGroupRepository> {
  return {
    getById: vi.fn(),
  } as any;
}

function mockNotifier(): MockedObject<InvitationNotifier> {
  return {
    sendGuestInvitation: vi.fn(),
  } as any;
}

function mockAuthz(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  } as any;
}

describe('InvitationService', () => {
  let invitationRepo: MockedObject<IInvitationRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let groupRepo: MockedObject<IGroupRepository>;
  let notifier: MockedObject<InvitationNotifier>;
  let authz: MockedObject<IAuthorizationService>;
  let service: InvitationService;

  const baseUrl = 'https://invite.example.com';

  beforeEach(() => {
    process.env.INVITATION_BASE_URL = baseUrl;
    invitationRepo = mockInvitationRepo();
    roleRepo = mockRoleRepo();
    groupRepo = mockGroupRepo();
    notifier = mockNotifier();
    authz = mockAuthz();
    service = new InvitationService(invitationRepo, roleRepo, groupRepo, notifier, authz);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    it('throws ConfigurationError when INVITATION_BASE_URL is missing', () => {
      delete process.env.INVITATION_BASE_URL;
      expect(
        () => new InvitationService(invitationRepo, roleRepo, groupRepo, notifier, authz),
      ).toThrow(ConfigurationError);
      expect(
        () => new InvitationService(invitationRepo, roleRepo, groupRepo, notifier, authz),
      ).toThrow('INVITATION_BASE_URL environment variable is required');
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
      roleRepo.getRoleById.mockResolvedValue({} as any);
      groupRepo.getById.mockResolvedValue({} as any);

      // Mock token
      const tokenBuffer = Buffer.alloc(32, 1); // 32 bytes => 64 hex chars of '01'
      randomBytesMock = (): Buffer => tokenBuffer as any;

      // Mock repo create
      const created = { id: new UUID(), token: tokenBuffer.toString('hex') } as any;
      invitationRepo.createInvitation.mockResolvedValue(created);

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

      const result = await service.createInvitationLink(payload as any);

      expect(roleRepo.getRoleById).toHaveBeenCalledWith(tenantId, roleId);
      expect(groupRepo.getById).toHaveBeenCalledWith(groupId);
      expect(invitationRepo.createInvitation).toHaveBeenCalledWith(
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
      roleRepo.getRoleById.mockResolvedValue({} as any);
      groupRepo.getById.mockResolvedValue({} as any);

      // Active invitations for first email only
      invitationRepo.getActiveGuestInvitationsByEmail.mockImplementation((_, email) => {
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

      await expect(service.createGuestInvitations(payload as any)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
      await expect(service.createGuestInvitations(payload as any)).rejects.toThrow(
        'Active invitations already exist for: a@x.com',
      );
    });

    it('creates guest invitations, generates URLs and sends emails (with partial send failures)', async () => {
      const tenantId = new UUID();
      const creator = new UUID();
      const updater = new UUID();
      const emails = ['a@x.com', 'b@x.com'];

      // No duplicates
      invitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([] as any);

      // Token mocks - deterministic
      const tokens = [Buffer.alloc(32, 2), Buffer.alloc(32, 3)];
      let i = 0;
      randomBytesMock = (): Buffer => tokens[i++ % tokens.length] as any;

      // Repo createGuestInvitation mock
      invitationRepo.createGuestInvitation.mockImplementation(async (args: any) => {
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
      notifier.sendGuestInvitation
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

      const result = await service.createGuestInvitations(payload as any);

      expect(invitationRepo.createGuestInvitation).toHaveBeenCalledTimes(2);
      expect(result.guestInvitations).toHaveLength(2);
      expect(result.invitationUrls).toEqual([
        { email: 'a@x.com', url: `${baseUrl}/guest-invite/${tokens[0].toString('hex')}` },
        { email: 'b@x.com', url: `${baseUrl}/guest-invite/${tokens[1].toString('hex')}` },
      ]);
      expect(notifier.sendGuestInvitation).toHaveBeenCalledTimes(2);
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
      invitationRepo.getGuestInvitations.mockResolvedValue(repoResult);

      const result = await service.getGuestInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 2, limit: 10 },
      } as any);

      expect(invitationRepo.getGuestInvitations).toHaveBeenCalledWith(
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
      invitationRepo.getUserInvitations.mockResolvedValue(repoResult);

      const query: UserInvitationRepoQuery = {
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 5 } as any,
      } as any;

      const result = await service.getUserInvitations(query);

      expect(invitationRepo.getUserInvitations).toHaveBeenCalledWith(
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
        service.extendInvitationExpiration(now, [new UUID()], principal),
      ).rejects.toThrow(BadValueError);
      await expect(
        service.extendInvitationExpiration(now, [new UUID()], principal),
      ).rejects.toThrow('New expiration date must be in the future');
    });

    it('throws if any invitation would be shortened', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const id1 = new UUID();
      const newDate = new Date(Date.now() + 3600_000); // +1h
      invitationRepo.getInvitationById.mockResolvedValue({
        expiresAt: new Date(Date.now() + 7200_000),
      } as any);

      await expect(service.extendInvitationExpiration(newDate, [id1], principal)).rejects.toThrow(
        BadValueError,
      );
      await expect(service.extendInvitationExpiration(newDate, [id1], principal)).rejects.toThrow(
        'New expiration date must not be earlier than current expiration',
      );
    });

    it('extends expiration for valid invitations', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const ids = [new UUID(), new UUID()];
      const newDate = new Date(Date.now() + 24 * 3600_000);
      // Existing invites with earlier dates
      invitationRepo.getInvitationById
        .mockResolvedValueOnce({ expiresAt: new Date(Date.now() + 3600_000) } as any)
        .mockResolvedValueOnce({ expiresAt: new Date(Date.now() + 7200_000) } as any);

      await service.extendInvitationExpiration(newDate, ids, principal);

      expect(invitationRepo.extendInvitationExpiration).toHaveBeenCalledWith(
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
      invitationRepo.getInvitationWithUsages.mockResolvedValue(invitation);

      const result = await service.getInvitationById(id, principal);

      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:users',
        expect.objectContaining({ uri: expect.stringContaining('/invitations/users') }),
      );
      expect(invitationRepo.getInvitationWithUsages).toHaveBeenCalledWith(id, principal.tenantId);
      expect(result).toEqual(invitation);
    });

    it('returns null when invitation not found', async () => {
      const id = new UUID();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      invitationRepo.getInvitationWithUsages.mockResolvedValue(null);

      const result = await service.getInvitationById(id, principal);
      expect(result).toBeNull();
    });
  });

  describe('getGuestInvitationById', () => {
    it('authorizes and returns guest invitation details', async () => {
      const id = new UUID();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const invitation = { id: id.attributes.value, token: 't' } as any;
      invitationRepo.getGuestInvitationById.mockResolvedValue(invitation);

      const result = await service.getGuestInvitationById(id, principal);

      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:guests',
        expect.objectContaining({ uri: expect.stringContaining('/invitations/guests') }),
      );
      expect(invitationRepo.getGuestInvitationById).toHaveBeenCalledWith(id, principal.tenantId);
      expect(result).toEqual(invitation);
    });

    it('returns null when guest invitation not found', async () => {
      const id = new UUID();
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      invitationRepo.getGuestInvitationById.mockResolvedValue(null);

      const result = await service.getGuestInvitationById(id, principal);
      expect(result).toBeNull();
    });
  });

  describe('revokeGuestInvitation', () => {
    it('authorizes, revokes and returns revoked invitations', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const ids = [new UUID(), new UUID()];
      const revoked = [{ id: ids[0].attributes.value }, { id: ids[1].attributes.value }];
      invitationRepo.revokeGuestInvitation.mockResolvedValue(revoked as any);

      const result = await service.revokeGuestInvitation(ids, principal);

      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:revoke',
        expect.objectContaining({ uri: expect.stringContaining('/invitations/guests/revoke') }),
      );
      expect(invitationRepo.revokeGuestInvitation).toHaveBeenCalledWith(
        ids,
        principal.userId,
        principal.tenantId,
      );
      expect(result).toEqual(revoked);
    });

    it('throws when no invitations are revoked', async () => {
      const principal = { userId: new UUID(), tenantId: new UUID() } as any as Principal;
      const ids = [new UUID()];
      invitationRepo.revokeGuestInvitation.mockResolvedValue([] as any);

      await expect(service.revokeGuestInvitation(ids, principal)).rejects.toThrow(BadValueError);
      await expect(service.revokeGuestInvitation(ids, principal)).rejects.toThrow(
        'No invitations were revoked. Please check the provided IDs.',
      );
    });
  });
});
