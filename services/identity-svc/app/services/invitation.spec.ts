import { User } from '@domain/entities';
import type { IInvitationNotifier, IOauth2Repository, ITenantRepository, IUserRepository } from '@domain/interfaces';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type {
  GetGuestInvitationById,
  GuestInvitationRepoResult,
  IInvitationRepository,
  UserInvitationRepoResult,
} from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import {
  BadValueError,
  ConfigurationError,
  ForbiddenError,
  NotFoundError,
  UniqueConstraintViolationError,
  UnprocessableEntityError,
} from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAuthorizationService,
  createMockGroupRepository,
  createMockInvitationNotifier,
  createMockInvitationRepository,
  createMockOauth2Repository,
  createMockRoleRepository,
  createMockTenantRepository,
  createMockUserRepository,
} from 'tests/fixtures';
import { afterEach, beforeEach, describe, expect, it, vi, type MockedObject } from 'vitest';
import { InvitationService } from './invitation';
import type { IInvitationService } from '@domain/interfaces/invitation-service';

// Deterministic tokens for readability
vi.mock('crypto', () => ({
  randomBytes: (size: number): Buffer => Buffer.from('a'.repeat(size * 2), 'hex'),
}));

describe('InvitationService', () => {
  const tenantId = new UUID();
  const actorId = new UUID();
  const principal: Principal = { userId: actorId, tenantId } as any;
  const baseUrl = 'https://example.test';
  const agencyUrl = 'https://agency.test';

  let invitationRepo: MockedObject<IInvitationRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let groupRepo: MockedObject<IGroupRepository>;
  let notifier: MockedObject<IInvitationNotifier>;
  let authz: MockedObject<IAuthorizationService>;
  let externalAuth: MockedObject<IOauth2Repository>;
  let userRepo: MockedObject<IUserRepository>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let service: IInvitationService;

  beforeEach(() => {
    process.env.INVITATION_BASE_URL = baseUrl;
    process.env.AGENCY_URL = agencyUrl;

    invitationRepo = createMockInvitationRepository();
    // Ensure getActiveGuestInvitationsByEmail returns an empty array by default (DB returns [] when no rows)
    (invitationRepo.getActiveGuestInvitationsByEmail as any).mockResolvedValue([]);
    // Ensure new repo helpers exist on the mock so individual tests can override them
    (invitationRepo.getGuestInvitationByEmailToken as any) = vi.fn();
    (invitationRepo.markEmailTokenVerified as any) = vi.fn();
    roleRepo = createMockRoleRepository();
    groupRepo = createMockGroupRepository();
    notifier = createMockInvitationNotifier();
    authz = createMockAuthorizationService();
    externalAuth = createMockOauth2Repository();
    userRepo = createMockUserRepository();
    // Ensure userRepo provides assignment methods expected by InvitationService
    (userRepo.assignRolesToUser as any) = vi.fn().mockResolvedValue(undefined);
    (userRepo.assignGroupsToUser as any) = vi.fn().mockResolvedValue(undefined);
    tenantRepo = createMockTenantRepository();
    service = new InvitationService(
      invitationRepo as any,
      roleRepo as any,
      groupRepo as any,
      notifier as any,
      authz as any,
      externalAuth as any,
      userRepo as any,
      tenantRepo as any,
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('throws ConfigurationError when INVITATION_BASE_URL is missing', () => {
    delete process.env.INVITATION_BASE_URL;
    expect(
      () =>
        new InvitationService(
          invitationRepo as any,
          roleRepo as any,
          groupRepo as any,
          notifier as any,
          authz as any,
          externalAuth as any,
          userRepo as any,
          tenantRepo as any,
        ),
    ).toThrow(ConfigurationError);
  });

  describe('createInvitationLink', () => {
    it('creates a link and returns invitation with URL', async () => {
      const roleId = new UUID();
      const groupId = new UUID();
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: roleId } });
      (groupRepo.getById as any).mockResolvedValue({ id: groupId });

      const token = 'a'.repeat(64);
      const expiresAt = new Date(Date.now() + 3600_000);
      const invitationData = {
        id: new UUID().attributes.value,
        tenantId: tenantId.attributes.value,
        purpose: 'P',
        token,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt,
        revokedAt: null,
        revokedBy: null,
        lastUsedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: actorId.attributes.value,
        updatedBy: actorId.attributes.value,
        isDeleted: false,
        roleIds: [roleId],
        groupIds: [groupId],
      };
      (invitationRepo.createInvitation as any).mockResolvedValue(invitationData);

      const res = await service.createInvitationLink({
        tenantId: tenantId.attributes.value,
        purpose: 'P',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt,
        createdBy: actorId.attributes.value,
        updatedBy: actorId.attributes.value,
        roleIds: [roleId],
        groupIds: [groupId],
      } as any);

      expect(invitationRepo.createInvitation).toHaveBeenCalled();
      expect(res.invitationData.token).toBe(token);
      expect(res.invitationUrl).toBe(`${baseUrl}/invite/${token}`);
    });

    it('validates required roleIds and groupIds', async () => {
      const future = new Date(Date.now() + 3600_000);
      await expect(
        service.createInvitationLink({
          tenantId: tenantId.attributes.value,
          purpose: 'X',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: future,
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [],
          groupIds: [new UUID()],
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);

      await expect(
        service.createInvitationLink({
          tenantId: tenantId.attributes.value,
          purpose: 'X',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: future,
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [new UUID()],
          groupIds: [],
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);
    });

    it('validates expiresAt must be future date', async () => {
      await expect(
        service.createInvitationLink({
          tenantId: tenantId.attributes.value,
          purpose: 'X',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() - 1000),
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [new UUID()],
          groupIds: [new UUID()],
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);
    });

    it('throws NotFoundError when roles or groups are missing', async () => {
      (roleRepo.getRoleById as any).mockResolvedValueOnce(null);
      const future = new Date(Date.now() + 1000 * 60);
      await expect(
        service.createInvitationLink({
          tenantId: tenantId.attributes.value,
          purpose: 'X',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: future,
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [new UUID()],
          groupIds: [new UUID()],
        } as any),
      ).rejects.toBeInstanceOf(NotFoundError);

      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: new UUID() } });
      (groupRepo.getById as any).mockResolvedValueOnce(null);
      await expect(
        service.createInvitationLink({
          tenantId: tenantId.attributes.value,
          purpose: 'X',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: future,
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [new UUID()],
          groupIds: [new UUID()],
        } as any),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('createGuestInvitations', () => {
    it('creates invitations for multiple emails and sends notifications', async () => {
      const roleId = new UUID();
      const groupId = new UUID();
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: roleId } });
      (groupRepo.getById as any).mockResolvedValue({ id: groupId });

      const linkExpiresAt = new Date(Date.now() + 3600_000);
      const accountExpiresAt = new Date(Date.now() + 86400_000);
      (invitationRepo.saveMany as any).mockImplementation((items: any[]) =>
        items.map(item => ({
          id: new UUID().attributes.value,
          tenantId: item.tenantId.attributes.value,
          email: item.email,
          token: item.token,
          linkExpiresAt: item.linkExpiresAt,
          accountExpiresAt: item.accountExpiresAt,
          purpose: item.purpose,
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: item.createdBy.attributes.value,
          updatedBy: item.updatedBy.attributes.value,
          isDeleted: false,
          roles: [],
          groups: [],
        })),
      );

      const res = await service.createGuestInvitations({
        tenantId: tenantId.attributes.value,
        emails: ['a@example.com', 'b@example.com'],
        purpose: 'Guest',
        linkExpiresAt,
        accountExpiresAt,
        createdBy: actorId.attributes.value,
        updatedBy: actorId.attributes.value,
        roleIds: [roleId],
        groupIds: [groupId],
      } as any);

      expect(res.guestInvitations).toHaveLength(2);
      expect(res.invitationUrls).toHaveLength(2);
      expect(notifier.sendGuestInvitation).toHaveBeenCalledTimes(2);
      for (const { email, url } of res.invitationUrls) {
        expect(url.startsWith(`${baseUrl}/guest-invite/`)).toBe(true);
        expect(['a@example.com', 'b@example.com']).toContain(email);
      }
    });

    it('throws on duplicate active invitations for emails', async () => {
      const roleId = new UUID();
      const groupId = new UUID();
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: roleId } });
      (groupRepo.getById as any).mockResolvedValue({ id: groupId });
      (invitationRepo.getActiveGuestInvitationsByEmail as any)
        .mockResolvedValueOnce([{ id: 'x' }])
        .mockResolvedValueOnce([]);
      const future = new Date(Date.now() + 3600_000);
      await expect(
        service.createGuestInvitations({
          tenantId: tenantId.attributes.value,
          emails: ['dupe@example.com', 'ok@example.com'],
          purpose: 'Guest',
          linkExpiresAt: future,
          accountExpiresAt: new Date(Date.now() + 86400_000),
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [new UUID()],
          groupIds: [new UUID()],
        } as any),
      ).rejects.toBeInstanceOf(UniqueConstraintViolationError);
    });

    it('validates link/account expiry and non-empty roleIds/groupIds', async () => {
      const roleId = new UUID();
      const groupId = new UUID();
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: roleId } });
      (groupRepo.getById as any).mockResolvedValue({ id: groupId });

      await expect(
        service.createGuestInvitations({
          tenantId: tenantId.attributes.value,
          emails: ['a@example.com'],
          purpose: 'Guest',
          linkExpiresAt: new Date(Date.now() - 1000),
          accountExpiresAt: new Date(Date.now() + 86400_000),
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [roleId],
          groupIds: [groupId],
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);

      await expect(
        service.createGuestInvitations({
          tenantId: tenantId.attributes.value,
          emails: ['a@example.com'],
          purpose: 'Guest',
          linkExpiresAt: new Date(Date.now() + 86400_000),
          accountExpiresAt: new Date(Date.now() - 1000),
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [roleId],
          groupIds: [groupId],
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);

      const future = new Date(Date.now() + 86400_000);
      await expect(
        service.createGuestInvitations({
          tenantId: tenantId.attributes.value,
          emails: ['a@example.com'],
          purpose: 'Guest',
          linkExpiresAt: future,
          accountExpiresAt: future,
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [],
          groupIds: [new UUID()],
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);

      await expect(
        service.createGuestInvitations({
          tenantId: tenantId.attributes.value,
          emails: ['a@example.com'],
          purpose: 'Guest',
          linkExpiresAt: future,
          accountExpiresAt: future,
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [new UUID()],
          groupIds: [],
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);
    });

    it('continues sending when a notification fails', async () => {
      (notifier.sendGuestInvitation as any)
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('smtp failed'));

      const roleId = new UUID();
      const groupId = new UUID();
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: roleId } });
      (groupRepo.getById as any).mockResolvedValue({ id: groupId });

      (invitationRepo.saveMany as any).mockResolvedValue([
        {
          id: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          email: 'a@example.com',
          token: 't1',
          linkExpiresAt: new Date(Date.now() + 3600_000),
          accountExpiresAt: new Date(Date.now() + 86400_000),
          purpose: 'Guest',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          isDeleted: false,
          roles: [],
          groups: [],
        },
        {
          id: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          email: 'b@example.com',
          token: 't2',
          linkExpiresAt: new Date(Date.now() + 3600_000),
          accountExpiresAt: new Date(Date.now() + 86400_000),
          purpose: 'Guest',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          isDeleted: false,
          roles: [],
          groups: [],
        },
      ]);

      await expect(
        service.createGuestInvitations({
          tenantId: tenantId.attributes.value,
          emails: ['a@example.com', 'b@example.com'],
          purpose: 'Guest',
          linkExpiresAt: new Date(Date.now() + 3600_000),
          accountExpiresAt: new Date(Date.now() + 86400_000),
          createdBy: actorId.attributes.value,
          updatedBy: actorId.attributes.value,
          roleIds: [roleId],
          groupIds: [groupId],
        } as any),
      ).resolves.toBeDefined();
      expect(notifier.sendGuestInvitation).toHaveBeenCalledTimes(2);
    });
  });

  it('getGuestInvitations maps result and computes offset', async () => {
    const repoResult: GuestInvitationRepoResult = {
      guestInvitations: [
        {
          id: new UUID(),
          tenantId: tenantId,
          email: 'g@example.com',
          token: 'tok',
          linkExpiresAt: new Date(),
          accountExpiresAt: new Date(),
          purpose: 'Guest',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: actorId,
          updatedBy: actorId,
          isDeleted: false,
          roles: [],
          groups: [],
        },
      ],
      total: 1,
      analytics: { totalInvitations: 1, pending: 1, accepted: 0, expired: 0 },
    };
    (invitationRepo.getGuestInvitations as any).mockResolvedValue(repoResult);

    const res = await service.getGuestInvitations({
      tenantId: tenantId.attributes.value,
      pagination: { page: 2, limit: 1 },
    } as any);

    expect(invitationRepo.getGuestInvitations).toHaveBeenCalledWith(
      expect.objectContaining({ pagination: expect.objectContaining({ offset: 1 }) }),
    );
    expect(res.pagination.total).toBe(1);
    expect(res.analytics.totalInvitations).toBe(1);
  });

  it('getUserInvitations maps result and computes offset', async () => {
    const repoResult: UserInvitationRepoResult = {
      userInvitations: [
        {
          id: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'U',
          token: 'utok',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(),
          revokedAt: null,
          revokedBy: null,
          lastUsedAt: null,
          createdAt: new Date(),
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
    (invitationRepo.getUserInvitations as any).mockResolvedValue(repoResult);

    const res = await service.getUserInvitations({
      tenantId: tenantId.attributes.value,
      pagination: { page: 1, limit: 10 },
    } as any);

    expect(invitationRepo.getUserInvitations).toHaveBeenCalledWith(
      expect.objectContaining({ pagination: expect.objectContaining({ offset: 0 }) }),
    );
    expect(res.pagination.total).toBe(1);
    expect(res.analytics.totalInvitations).toBe(1);
  });

  describe('extendInvitationExpiration', () => {
    it('throws if new date is not in the future', async () => {
      await expect(
        service.extendInvitationExpiration(new Date(Date.now() - 1000), [new UUID()], principal),
      ).rejects.toBeInstanceOf(BadValueError);
    });

    it('throws if shortening any invitation expiry', async () => {
      const id = new UUID();
      (invitationRepo.getInvitationById as any).mockResolvedValue({
        expiresAt: new Date(Date.now() + 10_000),
      });
      await expect(
        service.extendInvitationExpiration(new Date(Date.now() + 1000), [id], principal),
      ).rejects.toBeInstanceOf(BadValueError);
    });

    it('throws NotFound when any id is invalid', async () => {
      (invitationRepo.getInvitationById as any).mockResolvedValueOnce(null);
      await expect(
        service.extendInvitationExpiration(new Date(Date.now() + 60_000), [new UUID()], principal),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('delegates to repo on success', async () => {
      const id = new UUID();
      (invitationRepo.getInvitationById as any).mockResolvedValue({
        expiresAt: new Date(Date.now() + 1000),
      });
      await service.extendInvitationExpiration(new Date(Date.now() + 60_000), [id], principal);
      expect(invitationRepo.extendInvitationExpiration).toHaveBeenCalled();
    });
  });

  describe('revoke/delete invitations', () => {
    it('revokeInvitations authorizes, validates, and calls repo', async () => {
      (invitationRepo.getInvitationById as any).mockResolvedValue({ id: 'x' });
      await service.revokeInvitations([new UUID()], tenantId, principal);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(invitationRepo.revokeInvitations).toHaveBeenCalledWith(expect.any(Array), tenantId, principal.userId);
    });

    it('deleteInvitations authorizes, validates, and calls repo', async () => {
      (invitationRepo.getInvitationById as any).mockResolvedValue({ id: 'x' });
      await service.deleteInvitations([new UUID()], tenantId, principal);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(invitationRepo.deleteInvitations).toHaveBeenCalled();
    });

    it('revokeInvitations throws NotFoundError when any id is invalid', async () => {
      (invitationRepo.getInvitationById as any).mockResolvedValueOnce(null);
      await expect(service.revokeInvitations([new UUID()], tenantId, principal)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('deleteInvitations throws NotFoundError when any id is invalid', async () => {
      (invitationRepo.getInvitationById as any).mockResolvedValueOnce(null);
      await expect(service.deleteInvitations([new UUID()], tenantId, principal)).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('getGuestInvitationByToken', () => {
    it('returns null when repo returns null', async () => {
      (invitationRepo.getGuestInvitationByToken as any).mockResolvedValue(null);
      const res = await service.getGuestInvitationByToken('tok');
      expect(res).toBeNull();
    });
    it('maps token, email, agency from repo', async () => {
      (invitationRepo.getGuestInvitationByToken as any).mockResolvedValue({
        token: 'tok',
        email: 'e@example.com',
        agency: 'Agency',
        id: new UUID(),
      });
      const res = await service.getGuestInvitationByToken('tok');
      expect(res).toEqual({ token: 'tok', email: 'e@example.com', agency: 'Agency' });
    });
  });

  describe('verifyGuestInvitationToken', () => {
    it('returns true when repository verifies token as valid', async () => {
      // repo should first return invitation details then mark token verified
      (invitationRepo.getGuestInvitationByEmailToken as any).mockResolvedValueOnce({
        token: 'valid-token',
        revokedAt: null,
        linkExpiresAt: new Date(Date.now() + 10000),
        accountExpiresAt: new Date(Date.now() + 20000),
        acceptedAt: new Date(),
      });
      (invitationRepo.markEmailTokenVerified as any).mockResolvedValueOnce(true);

      const res = await service.verifyGuestInvitationToken('valid-token');
      expect(res).toBe(true);
      expect(invitationRepo.getGuestInvitationByEmailToken).toHaveBeenCalledWith('valid-token');
      expect(invitationRepo.markEmailTokenVerified).toHaveBeenCalledWith('valid-token');
    });

    it('returns false when repository markEmailTokenVerified returns false', async () => {
      (invitationRepo.getGuestInvitationByEmailToken as any).mockResolvedValueOnce({
        token: 'bad-token',
        revokedAt: null,
        linkExpiresAt: new Date(Date.now() + 10000),
        accountExpiresAt: new Date(Date.now() + 20000),
        acceptedAt: new Date(),
      });
      (invitationRepo.markEmailTokenVerified as any).mockResolvedValueOnce(false);

      const res = await service.verifyGuestInvitationToken('bad-token');
      expect(res).toBe(false);
      expect(invitationRepo.getGuestInvitationByEmailToken).toHaveBeenCalledWith('bad-token');
      expect(invitationRepo.markEmailTokenVerified).toHaveBeenCalledWith('bad-token');
    });

    it('propagates errors thrown by the repository', async () => {
      (invitationRepo.getGuestInvitationByEmailToken as any).mockResolvedValueOnce({
        token: 'err-token',
        revokedAt: null,
        linkExpiresAt: new Date(Date.now() + 10000),
        accountExpiresAt: new Date(Date.now() + 20000),
        acceptedAt: new Date(),
      });
      (invitationRepo.markEmailTokenVerified as any).mockRejectedValueOnce(new Error('db fail'));
      await expect(service.verifyGuestInvitationToken('err-token')).rejects.toThrow('db fail');
    });
  });

  describe('acceptGuestInvitation', () => {
    const enrichedBase = (): any => ({
      id: new UUID(),
      tenantId: tenantId.attributes.value,
      email: 'guest@example.com',
      token: 'tok',
      linkExpiresAt: new Date(Date.now() + 3600_000),
      accountExpiresAt: new Date(Date.now() + 86400_000),
      purpose: 'Guest',
      acceptedAt: null,
      acceptedUserId: null,
      revokedAt: null,
      revokedBy: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: actorId,
      updatedBy: actorId,
      isDeleted: false,
      roles: [{ id: new UUID() }],
      groups: [{ id: new UUID() }],
    });

    it('throws NotFound when token is invalid', async () => {
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue(null);
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('validates email match, link expiry, accepted, revoked cases', async () => {
      // email mismatch
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue(enrichedBase());
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'notmatch@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(BadValueError);

      // expired
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue({
        ...enrichedBase(),
        linkExpiresAt: new Date(Date.now() - 1000),
      });
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(UnprocessableEntityError);

      // already accepted
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue({
        ...enrichedBase(),
        acceptedAt: new Date(),
      });
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(UnprocessableEntityError);

      // revoked
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue({
        ...enrichedBase(),
        revokedAt: new Date(),
      });
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('requires AGENCY_URL environment variable', async () => {
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue(enrichedBase());
      delete process.env.AGENCY_URL;
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(ConfigurationError);
    });

    it('ensures email/username uniqueness', async () => {
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue(enrichedBase());
      (userRepo.getByEmail as any).mockResolvedValueOnce({ id: 'u' });
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(UniqueConstraintViolationError);

      (userRepo.getByEmail as any).mockResolvedValueOnce(null);
      (userRepo.getByUsername as any).mockResolvedValueOnce({ id: 'u' });
      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toBeInstanceOf(UniqueConstraintViolationError);
    });

    it('creates external user, internal user, marks acceptance, and sends verification', async () => {
      const enriched = enrichedBase();
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue(enriched);
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: 'r' } });
      (groupRepo.getById as any).mockResolvedValue({ id: 'g' });

      const faTenantUUID = new UUID();
      (tenantRepo.getById as any).mockResolvedValue({
        attributes: { externalAuthId: faTenantUUID.attributes.value },
      } as any);
      const externalId = new UUID();
      (externalAuth.createAuthExternalUser as any).mockResolvedValue({
        authId: externalId,
      } as any);

      const fakeUser = {
        id: new UUID(),
        attributes: { email: 'guest@example.com' },
        setGroups: vi.fn(),
      } as any;
      vi.spyOn(User, 'create').mockReturnValue(fakeUser);

      await service.acceptGuestInvitation('tok', {
        email: 'guest@example.com',
        username: 'guest',
        password: 'P@ssw0rd!',
        firstName: 'A',
        lastName: 'B',
      } as any);

      expect(externalAuth.createAuthExternalUser).toHaveBeenCalled();
      const [[createAuthArg]] = externalAuth.createAuthExternalUser.mock.calls;
      expect(createAuthArg.tenantId).toBe(faTenantUUID.attributes.value);
      expect(userRepo.save).toHaveBeenCalledWith(fakeUser);
      expect(invitationRepo.markGuestInvitationAsAccepted).toHaveBeenCalled();
      expect(notifier.sendGuestUserEmailVerification).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'guest@example.com' }),
      );
      expect(fakeUser.setGroups).toHaveBeenCalled();
    });

    it('rolls back external and internal user if failure occurs after creation', async () => {
      const enriched = enrichedBase();
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue(enriched);
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: 'r' } });
      (groupRepo.getById as any).mockResolvedValue({ id: 'g' });

      const faTenantUUID = new UUID();
      (tenantRepo.getById as any).mockResolvedValue({
        attributes: { externalAuthId: faTenantUUID.attributes.value },
      } as any);
      const externalId = new UUID();
      (externalAuth.createAuthExternalUser as any).mockResolvedValue({
        authId: externalId,
      } as any);

      const fakeUser = {
        id: new UUID(),
        attributes: { email: 'guest@example.com' },
        setGroups: vi.fn(),
      } as any;
      vi.spyOn(User, 'create').mockReturnValue(fakeUser);

      (invitationRepo.markGuestInvitationAsAccepted as any).mockRejectedValue(new Error('mark failed'));

      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).rejects.toThrowError(/Failed to accept invitation/);

      expect(externalAuth.createAuthExternalUser).toHaveBeenCalled();
      expect(externalAuth.deleteAuthExternalUser).toHaveBeenCalled();
      expect(userRepo.delete).toHaveBeenCalledWith(fakeUser.id);
    });

    it('does not throw if email verification sending fails', async () => {
      const enriched = enrichedBase();
      (invitationRepo.verifyGuestTokenAndGetDetails as any).mockResolvedValue(enriched);
      (roleRepo.getRoleById as any).mockResolvedValue({ role: { id: 'r' } });
      (groupRepo.getById as any).mockResolvedValue({ id: 'g' });

      const faTenantUUID = new UUID();
      (tenantRepo.getById as any).mockResolvedValue({
        attributes: { externalAuthId: faTenantUUID.attributes.value },
      } as any);

      (externalAuth.createAuthExternalUser as any).mockResolvedValue({
        authId: new UUID().attributes.value,
      });

      const fakeUser = {
        id: new UUID(),
        attributes: { email: 'guest@example.com' },
        setGroups: vi.fn(),
      } as any;
      vi.spyOn(User, 'create').mockReturnValue(fakeUser);

      (notifier.sendGuestUserEmailVerification as any).mockRejectedValue(new Error('smtp down'));

      await expect(
        service.acceptGuestInvitation('tok', {
          email: 'guest@example.com',
          username: 'guest',
          password: 'P@ssw0rd!',
          firstName: 'A',
          lastName: 'B',
        } as any),
      ).resolves.toBeUndefined();
      expect(invitationRepo.markGuestInvitationAsAccepted).toHaveBeenCalled();
    });
  });

  describe('getInvitationById', () => {
    it('authorizes and returns invitation details when found', async () => {
      const id = new UUID();
      (invitationRepo.getInvitationWithUsages as any).mockResolvedValue({ id });
      const res = await service.getInvitationById(id, principal, tenantId);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(res).toBeDefined();
    });

    it('returns null when not found', async () => {
      const id = new UUID();
      (invitationRepo.getInvitationWithUsages as any).mockResolvedValue(null);
      const res = await service.getInvitationById(id, principal, tenantId);
      expect(res).toBeNull();
    });
  });

  describe('getGuestInvitationById', () => {
    it('authorizes and returns invitation when found', async () => {
      const id = new UUID();
      (invitationRepo.getGuestInvitationById as any).mockResolvedValue({ id });
      const res = await service.getGuestInvitationById(id, principal, tenantId);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(res).toBeDefined();
    });

    it('returns null when not found', async () => {
      const id = new UUID();
      (invitationRepo.getGuestInvitationById as any).mockResolvedValue(null);
      const res = await service.getGuestInvitationById(id, principal, tenantId);
      expect(res).toBeNull();
    });
  });

  describe('revokeGuestInvitation', () => {
    it('authorizes, revokes, and validates empty result', async () => {
      (invitationRepo.revokeGuestInvitation as any).mockResolvedValue([{ id: 'x' }]);
      const ok = await service.revokeGuestInvitation([new UUID()], principal, tenantId);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(Array.isArray(ok)).toBe(true);

      (invitationRepo.revokeGuestInvitation as any).mockResolvedValueOnce([]);
      await expect(service.revokeGuestInvitation([new UUID()], principal, tenantId)).rejects.toBeInstanceOf(
        BadValueError,
      );
    });
  });

  describe('extendGuestInvitationExpiry', () => {
    it('extends link expiry for provided ids', async () => {
      const id = new UUID();
      const date = new Date(Date.now() + 3600_000);
      const newExpiry = new Date(Date.now() + 3800_000);
      // Mock repo to return the invitation(s) for the provided ids
      invitationRepo.getGuestInvitationsById = vi.fn().mockResolvedValue([
        {
          id,
          linkExpiresAt: date.toISOString(),
          accountExpiresAt: null,
          revokedAt: null,
          acceptedAt: null,
        },
      ]) as any;

      await service.extendGuestInvitationExpiry([id], newExpiry, principal, principal.tenantId);
      expect(invitationRepo.saveMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'update',
            id: id,
            patch: expect.objectContaining({
              linkExpiresAt: newExpiry,
              updatedBy: principal.userId,
            }),
          }),
        ]),
      );
    });

    it('extends account expiry for provided ids', async () => {
      const id = new UUID();
      const date = new Date(Date.now() + 3600_000);
      const newExpiry = new Date(Date.now() + 3800_000);
      invitationRepo.getGuestInvitationsById = vi.fn().mockResolvedValue([
        {
          id,
          linkExpiresAt: date.toISOString(),
          accountExpiresAt: newExpiry.toISOString(),
          revokedAt: null,
          acceptedAt: null,
        },
      ]) as any;

      await service.extendGuestInvitationExpiry([id], newExpiry, principal, principal.tenantId);
      expect(invitationRepo.saveMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'update',
            id: id,
            patch: expect.objectContaining({
              linkExpiresAt: newExpiry,
              updatedBy: principal.userId,
            }),
          }),
        ]),
      );
    });

    it('throws NotFoundError when provided ids do not match repo results', async () => {
      invitationRepo.getGuestInvitationsById = vi.fn().mockResolvedValue([]) as any;
      const id = new UUID();
      const date = new Date(Date.now() + 3600_000);
      await expect(
        service.extendGuestInvitationExpiry([id], date, principal, principal.tenantId),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('deleteGuestInvitations', () => {
    it('calls repository with correct params', async () => {
      const id = new UUID();
      // Mock repo lookup so the service thinks the invitation exists and is not deleted
      invitationRepo.getGuestInvitationsById.mockResolvedValue([
        { id } as Partial<GetGuestInvitationById> as GetGuestInvitationById,
      ]);
      await service.deleteGuestInvitations([id], principal, principal.tenantId);
      expect(invitationRepo.deleteGuestInvitations).toHaveBeenCalledWith([id], principal.userId, principal.tenantId);
    });
  });

  describe('query building with optional parameters', () => {
    it('builds query with filters in getGuestInvitations', async () => {
      const repoResult = {
        guestInvitations: [],
        total: 0,
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };
      (invitationRepo.getGuestInvitations as any).mockResolvedValue(repoResult);

      await service.getGuestInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10 },
        filters: { status: 'pending' },
      } as any);

      expect(invitationRepo.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: { status: 'pending' },
        }),
      );
    });

    it('builds query with sort in getGuestInvitations', async () => {
      const repoResult = {
        guestInvitations: [],
        total: 0,
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };
      (invitationRepo.getGuestInvitations as any).mockResolvedValue(repoResult);

      await service.getGuestInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10 },
        sort: { field: 'createdAt', direction: 'desc' },
      } as any);

      expect(invitationRepo.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          sort: { field: 'createdAt', direction: 'desc' },
        }),
      );
    });

    it('builds query with search in getGuestInvitations', async () => {
      const repoResult = {
        guestInvitations: [],
        total: 0,
        analytics: { totalInvitations: 0, pending: 0, accepted: 0, expired: 0 },
      };
      (invitationRepo.getGuestInvitations as any).mockResolvedValue(repoResult);

      await service.getGuestInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10 },
        search: 'test@example.com',
      } as any);

      expect(invitationRepo.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'test@example.com',
        }),
      );
    });

    it('builds query with filters in getUserInvitations', async () => {
      const repoResult = {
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
      };
      (invitationRepo.getUserInvitations as any).mockResolvedValue(repoResult);

      await service.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10 },
        filters: { status: 'active' },
      } as any);

      expect(invitationRepo.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: { status: 'active' },
        }),
      );
    });

    it('builds query with sort in getUserInvitations', async () => {
      const repoResult = {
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
      };
      (invitationRepo.getUserInvitations as any).mockResolvedValue(repoResult);

      await service.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10 },
        sort: { field: 'expiresAt', direction: 'asc' },
      } as any);

      expect(invitationRepo.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          sort: { field: 'expiresAt', direction: 'asc' },
        }),
      );
    });

    it('builds query with search in getUserInvitations', async () => {
      const repoResult = {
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
      };
      (invitationRepo.getUserInvitations as any).mockResolvedValue(repoResult);

      await service.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10 },
        search: 'invitation',
      } as any);

      expect(invitationRepo.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'invitation',
        }),
      );
    });
  });

  describe('acceptInvitation', () => {
    it('updates last used, creates usage record and assigns roles/groups', async () => {
      const token = 'tok-123';
      const invitationId = new UUID().attributes.value;
      // return a valid invitation from repo
      (invitationRepo.getUserInvitationByToken as any).mockResolvedValue({
        id: invitationId,
        attributes: {
          tenantId,
          revokedAt: null,
          expiresAt: new Date(Date.now() + 10000),
          targetAudience: 'ANY_AUTHENTICATED_USER',
          roleIds: [new UUID()],
          groupIds: [new UUID()],
        },
      });

      await service.acceptInvitation(token, principal, tenantId);

      expect(invitationRepo.getUserInvitationByToken).toHaveBeenCalledWith(token);
      // service now calls useInvitation on the invitation repo
      expect(invitationRepo.useInvitation).toHaveBeenCalledWith(expect.any(String), principal.userId);
      // roles/groups are assigned via the user repository
      expect(userRepo.assignRolesToUser).toHaveBeenCalledWith(principal.userId, expect.any(Array));
      expect(userRepo.assignGroupsToUser).toHaveBeenCalledWith(principal.userId, expect.any(Array));
    });
    it('throws NotFoundError when invitation is not found', async () => {
      (invitationRepo.getUserInvitationByToken as any).mockResolvedValue(null);
      await expect(service.acceptInvitation('bad-token', principal, tenantId)).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('exportInvitations / exportGuestInvitations', () => {
    it('exports user invitations and returns decorated array', async () => {
      const inviteDate = new Date();
      const roleId = new UUID();
      const groupId = new UUID();
      (invitationRepo.getAllInvitationsForTenant as any).mockResolvedValueOnce([
        {
          id: new UUID().attributes.value,
          purpose: 'P',
          token: 't',
          targetAudience: 'ANY_AUTHENTICATED_USER',
          expiresAt: inviteDate,
          revokedAt: null,
          lastUsedAt: null,
          createdAt: inviteDate,
          updatedAt: inviteDate,
          roleIds: [roleId],
          groupIds: [groupId],
        },
      ]);
      (roleRepo.getRolesPaginated as any).mockResolvedValue([
        { id: { attributes: { value: roleId.attributes.value } }, attributes: { name: 'R' } },
      ]);
      (groupRepo.getByTenantId as any).mockResolvedValue([
        { id: { attributes: { value: groupId.attributes.value } }, attributes: { name: 'G' } },
      ]);

      const res = await service.exportInvitations(tenantId, principal);
      expect(Array.isArray(res)).toBe(true);
      // service returns domain-shaped invitations; roles/groups should be arrays
      expect(res[0]).toEqual(
        expect.objectContaining({
          purpose: 'P',
          targetAudience: 'ANY_AUTHENTICATED_USER',
          roleIds: expect.any(Array),
          groupIds: expect.any(Array),
        }),
      );
      expect(invitationRepo.getAllInvitationsForTenant).toHaveBeenCalledWith(tenantId);
    });

    it('returns empty array when no user invitations found', async () => {
      (invitationRepo.getAllInvitationsForTenant as any).mockResolvedValueOnce([]);
      const res = await service.exportInvitations(tenantId, principal);
      expect(Array.isArray(res)).toBe(true);
      expect(res).toHaveLength(0);
    });

    it('exports guest invitations and returns decorated array', async () => {
      const inviteDate = new Date();
      const roleId = new UUID();
      const groupId = new UUID();
      (invitationRepo.getAllGuestInvitationsForTenant as any).mockResolvedValueOnce([
        {
          id: new UUID(),
          email: 'g@e.com',
          purpose: 'Guest',
          token: 'gt',
          linkExpiresAt: inviteDate,
          accountExpiresAt: inviteDate,
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          createdAt: inviteDate,
          updatedAt: inviteDate,
          roles: [{ id: { attributes: { value: roleId.attributes.value } }, attributes: { name: 'R' } }],
          groups: [{ id: { attributes: { value: groupId.attributes.value } }, attributes: { name: 'G' } }],
        },
      ]);
      (roleRepo.getRolesPaginated as any).mockResolvedValue([
        { id: { attributes: { value: roleId.attributes.value } }, attributes: { name: 'R' } },
      ]);
      (groupRepo.getByTenantId as any).mockResolvedValue([
        { id: { attributes: { value: groupId.attributes.value } }, attributes: { name: 'G' } },
      ]);

      const res = await service.exportGuestInvitations(tenantId, principal);
      expect(Array.isArray(res)).toBe(true);
      // guest invitations should include role/group id arrays on the domain object
      expect(res[0]).toEqual(
        expect.objectContaining({
          email: 'g@e.com',
          roles: expect.any(Array),
          groups: expect.any(Array),
        }),
      );
      expect(invitationRepo.getAllGuestInvitationsForTenant).toHaveBeenCalledWith(tenantId);
    });

    it('returns empty array when no guest invitations found', async () => {
      (invitationRepo.getAllGuestInvitationsForTenant as any).mockResolvedValueOnce([]);
      const res = await service.exportGuestInvitations(tenantId, principal);
      expect(Array.isArray(res)).toBe(true);
      expect(res).toHaveLength(0);
    });
  });
});
