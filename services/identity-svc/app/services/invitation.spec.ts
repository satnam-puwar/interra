import { beforeEach, describe, expect, it, vi, type MockedObject } from 'vitest';
import { InvitationService } from './invitation';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IInvitationRepository } from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { InvitationNotifier } from '../notifications/invitation-notifier';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import {
  BadValueError,
  UniqueConstraintViolationError,
  ConfigurationError,
} from '@intterra/errors';

describe('InvitationService', () => {
  let mockInvitationRepo: MockedObject<IInvitationRepository> & Record<string, any>;
  let mockRoleRepo: MockedObject<IRoleRepository> & Record<string, any>;
  let mockGroupRepo: MockedObject<IGroupRepository> & Record<string, any>;
  let mockInvitationNotifier: MockedObject<InvitationNotifier> & Record<string, any>;
  let mockAuthz: MockedObject<IAuthorizationService> & Record<string, any>;
  let service: InvitationService;

  const BASE_URL = 'http://localhost:3000';

  beforeEach(() => {
    // Set required env
    process.env.INVITATION_BASE_URL = BASE_URL;

    // Reset/make fresh mocks
    mockInvitationRepo = {
      createInvitation: vi.fn(),
      createGuestInvitation: vi.fn(),
      getActiveGuestInvitationsByEmail: vi.fn(),
      getGuestInvitations: vi.fn(),
      getUserInvitations: vi.fn(),
      getInvitationWithUsages: vi.fn(),
      getGuestInvitationById: vi.fn(),
      revokeGuestInvitation: vi.fn(),
    } as any;

    mockRoleRepo = {
      getRoleById: vi.fn(),
    } as any;

    mockGroupRepo = {
      getById: vi.fn(),
    } as any;

    mockInvitationNotifier = {
      sendGuestInvitation: vi.fn(),
    } as any;

    mockAuthz = {
      can: vi.fn(),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    } as any;

    // no token mocking; we'll assert URL shape instead of exact token

    service = new InvitationService(
      mockInvitationRepo,
      mockRoleRepo,
      mockGroupRepo,
      mockInvitationNotifier,
      mockAuthz,
    );
  });

  describe('constructor', () => {
    it('throws ConfigurationError when INVITATION_BASE_URL is missing', () => {
      delete process.env.INVITATION_BASE_URL;
      expect(
        () =>
          new InvitationService(
            mockInvitationRepo,
            mockRoleRepo,
            mockGroupRepo,
            mockInvitationNotifier,
            mockAuthz,
          ),
      ).toThrow(ConfigurationError);
    });
  });

  describe('createInvitationLink', () => {
    it('creates invitation and returns url with generated token', async () => {
      const tenantId = new UUID();
      const userId = new UUID();

      mockRoleRepo.getRoleById.mockResolvedValue(undefined as any); // no roleIds in payload
      mockGroupRepo.getById.mockResolvedValue(undefined as any);

      const created = {
        id: new UUID().attributes.value,
        tenantId: tenantId.attributes.value,
        purpose: 'Team access',
        token: 'ab'.repeat(32), // since we mocked randomBytes
        targetAudience: 'MY_AGENCY_USERS' as const,
        expiresAt: new Date('2030-01-01T00:00:00.000Z'),
        revokedAt: null,
        revokedBy: null,
        lastUsedAt: null,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
        isDeleted: false,
        roleIds: [],
        groupIds: [],
        roles: [],
        groups: [],
      };
      mockInvitationRepo.createInvitation.mockResolvedValue(created);

      const res = await service.createInvitationLink({
        tenantId: tenantId.attributes.value,
        purpose: 'Team access',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2030-01-01T00:00:00.000Z',
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
        roleIds: [],
        groupIds: [],
      });

      expect(mockInvitationRepo.createInvitation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: expect.any(UUID),
          purpose: 'Team access',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date('2030-01-01T00:00:00.000Z'),
          createdBy: expect.any(UUID),
          updatedBy: expect.any(UUID),
          roleIds: [],
          groupIds: [],
          token: expect.any(String),
        }),
      );

      expect(res.invitationData).toEqual(created);
      expect(res.invitationUrl).toMatch(new RegExp(`^${BASE_URL}/invite/[A-Fa-f0-9]{64}$`));
    });

    it('validates roles and groups when provided', async () => {
      const tenantId = new UUID();
      const userId = new UUID();
      const roleId = new UUID();
      const groupId = new UUID();

      mockRoleRepo.getRoleById.mockResolvedValue({ id: roleId.attributes.value } as any);
      mockGroupRepo.getById.mockResolvedValue({ id: groupId.attributes.value } as any);
      mockInvitationRepo.createInvitation.mockResolvedValue({ token: 'ab'.repeat(32) } as any);

      await service.createInvitationLink({
        tenantId: tenantId.attributes.value,
        purpose: 'With roles/groups',
        targetAudience: 'EXTERNAL_INTERRA_USERS',
        expiresAt: new Date().toISOString(),
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
        roleIds: [roleId],
        groupIds: [groupId],
      });

      expect(mockRoleRepo.getRoleById).toHaveBeenCalledWith(tenantId, roleId);
      expect(mockGroupRepo.getById).toHaveBeenCalledWith(groupId);
    });
  });

  describe('createGuestInvitations', () => {
    it('creates guest invitations, sends emails, and returns URLs', async () => {
      const tenantId = new UUID();
      const userId = new UUID();
      const emails = ['guest1@example.com', 'guest2@example.com'];

      mockInvitationRepo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      mockInvitationRepo.createGuestInvitation
        .mockResolvedValueOnce({
          id: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          email: emails[0],
          token: 'ab'.repeat(32),
          linkExpiresAt: new Date('2030-01-01T00:00:00.000Z'),
          accountExpiresAt: new Date('2031-01-01T00:00:00.000Z'),
          purpose: 'G',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
          isDeleted: false,
          roles: [],
          groups: [],
        })
        .mockResolvedValueOnce({
          id: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          email: emails[1],
          token: 'ab'.repeat(32),
          linkExpiresAt: new Date('2030-01-01T00:00:00.000Z'),
          accountExpiresAt: new Date('2031-01-01T00:00:00.000Z'),
          purpose: 'G',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
          isDeleted: false,
          roles: [],
          groups: [],
        });

      mockInvitationNotifier.sendGuestInvitation.mockResolvedValue(undefined);

      const result = await service.createGuestInvitations({
        tenantId: tenantId.attributes.value,
        emails,
        linkExpiresAt: '2030-01-01T00:00:00.000Z',
        accountExpiresAt: '2031-01-01T00:00:00.000Z',
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
        roleIds: [],
        groupIds: [],
        purpose: 'G',
      });

      expect(mockInvitationRepo.getActiveGuestInvitationsByEmail).toHaveBeenCalledTimes(2);
      expect(mockInvitationRepo.createGuestInvitation).toHaveBeenCalledTimes(2);
      expect(mockInvitationNotifier.sendGuestInvitation).toHaveBeenCalledTimes(2);

      // Check URL mapping - shape and pattern only
      expect(result.invitationUrls).toHaveLength(2);
      expect(result.invitationUrls[0]).toEqual(
        expect.objectContaining({
          email: emails[0],
          url: expect.stringMatching(new RegExp(`^${BASE_URL}/guest-invite/[A-Fa-f0-9]{64}$`)),
        }),
      );
      expect(result.invitationUrls[1]).toEqual(
        expect.objectContaining({
          email: emails[1],
          url: expect.stringMatching(new RegExp(`^${BASE_URL}/guest-invite/[A-Fa-f0-9]{64}$`)),
        }),
      );
      expect(result.guestInvitations).toHaveLength(2);
    });

    it('throws UniqueConstraintViolationError for duplicate active invitations', async () => {
      const tenantId = new UUID();
      const userId = new UUID();
      mockInvitationRepo.getActiveGuestInvitationsByEmail
        .mockResolvedValueOnce([{} as any])
        .mockResolvedValueOnce([]);

      await expect(
        service.createGuestInvitations({
          tenantId: tenantId.attributes.value,
          emails: ['dup@example.com', 'ok@example.com'],
          linkExpiresAt: new Date().toISOString(),
          accountExpiresAt: new Date().toISOString(),
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
        }),
      ).rejects.toBeInstanceOf(UniqueConstraintViolationError);
    });
  });

  describe('getGuestInvitations', () => {
    it('returns mapped guest invitations with pagination and analytics', async () => {
      const tenantId = new UUID();
      const guest = {
        id: new UUID().attributes.value,
        tenantId: tenantId.attributes.value,
        email: 'g@example.com',
        token: 'tok',
        linkExpiresAt: new Date('2030-01-01T00:00:00.000Z'),
        accountExpiresAt: new Date('2031-01-01T00:00:00.000Z'),
        purpose: null,
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
        isDeleted: false,
        roles: [],
        groups: [],
      };
      mockInvitationRepo.getGuestInvitations.mockResolvedValue({
        guestInvitations: [guest],
        total: 1,
        analytics: { totalInvitations: 1, pending: 1, accepted: 0, expired: 0 },
      });

      const out = await service.getGuestInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 2, limit: 10 },
        // filters can be omitted or include allowed fields; tenantId is top-level in repoQuery
      } as any);

      // Ensure repo called with computed offset
      expect(mockInvitationRepo.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: tenantId.attributes.value,
          pagination: expect.objectContaining({ limit: 10, offset: 10 }),
        }),
      );

      expect(out.pagination).toEqual({ total: 1, page: 2, limit: 10 });
      expect(out.analytics).toEqual({ totalInvitations: 1, pending: 1, accepted: 0, expired: 0 });
      expect(out.guestInvitations[0].email).toBe('g@example.com');
    });
  });

  describe('getUserInvitations', () => {
    it('returns mapped user invitations with pagination and analytics', async () => {
      const tenantId = new UUID();
      const inv = {
        id: new UUID().attributes.value,
        tenantId: tenantId.attributes.value,
        purpose: 'P',
        token: 'tok',
        targetAudience: 'MY_AGENCY_USERS' as const,
        expiresAt: new Date('2030-01-01T00:00:00.000Z'),
        revokedAt: null,
        revokedBy: null,
        lastUsedAt: null,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        roles: [],
        groups: [],
      };

      mockInvitationRepo.getUserInvitations.mockResolvedValue({
        userInvitations: [inv],
        total: 1,
        analytics: {
          totalInvitations: 1,
          active: 1,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 1,
          totalUsers: 1,
        },
      });

      const out = await service.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 3, limit: 5 },
        filters: { tenantId: tenantId.attributes.value },
      } as any);

      expect(mockInvitationRepo.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({
          pagination: expect.objectContaining({ limit: 5, offset: 10 }),
        }),
      );
      expect(out.pagination).toEqual({ total: 1, page: 3, limit: 5 });
      expect(out.userInvitations[0].targetAudience).toBe('MY_AGENCY_USERS');
    });
  });

  describe('getInvitationById', () => {
    it('enforces authz and returns details when found', async () => {
      const id = new UUID();
      const principal: Principal = {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(),
      } as any;

      const details = {
        invitationDetails: {
          id: id.attributes.value,
          tenantId: principal.tenantId.attributes.value,
          purpose: 'X',
          token: 'tok',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(),
          revokedAt: null,
          lastUsedAt: null,
          createdAt: new Date(),
          isDeleted: false,
          roles: [],
          groups: [],
        },
        analytics: { totalUsage: 0, lastUsedAt: null, daysLeftToExpire: 1 },
        recentUsages: [],
      };
      mockInvitationRepo.getInvitationWithUsages.mockResolvedValue(details as any);

      const out = await service.getInvitationById(id, principal);
      expect(out).toEqual(details);
      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:users',
        expect.objectContaining({ kind: 'invitation' }),
      );
    });

    it('returns null when not found', async () => {
      mockInvitationRepo.getInvitationWithUsages.mockResolvedValue(null);
      const out = await service.getInvitationById(new UUID(), {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(),
      } as any);
      expect(out).toBeNull();
    });
  });

  describe('getGuestInvitationById', () => {
    it('enforces authz and returns details when found', async () => {
      const id = new UUID();
      const principal: Principal = {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(),
      } as any;

      const gi = {
        id: id.attributes.value,
        tenantId: principal.tenantId.attributes.value,
        email: 'g@example.com',
        token: 'tok',
        linkExpiresAt: new Date(),
        accountExpiresAt: new Date(),
        purpose: null,
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: principal.userId.attributes.value,
        updatedBy: principal.userId.attributes.value,
        isDeleted: false,
        roles: [],
        groups: [],
      };
      mockInvitationRepo.getGuestInvitationById.mockResolvedValue(gi as any);

      const out = await service.getGuestInvitationById(id, principal);
      expect(out).toEqual(gi);
      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:guests',
        expect.objectContaining({ kind: 'invitation' }),
      );
    });

    it('returns null when not found', async () => {
      mockInvitationRepo.getGuestInvitationById.mockResolvedValue(null);
      const out = await service.getGuestInvitationById(new UUID(), {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(),
      } as any);
      expect(out).toBeNull();
    });
  });

  describe('revokeGuestInvitation', () => {
    it('revokes invitations and returns enriched results', async () => {
      const ids = [new UUID(), new UUID()];
      const principal: Principal = {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(),
      } as any;

      const revoked = [
        {
          id: ids[0].attributes.value,
          tenantId: principal.tenantId.attributes.value,
          email: 'a@example.com',
          token: 'tok1',
          linkExpiresAt: new Date(),
          accountExpiresAt: new Date(),
          purpose: null,
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: new Date(),
          revokedBy: principal.userId.attributes.value,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: principal.userId.attributes.value,
          updatedBy: principal.userId.attributes.value,
          isDeleted: false,
          roles: [],
          groups: [],
        },
      ];
      mockInvitationRepo.revokeGuestInvitation.mockResolvedValue(revoked as any);

      const out = await service.revokeGuestInvitation(ids, principal);
      expect(out).toEqual(revoked);
      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'invitation:revoke',
        expect.objectContaining({ kind: 'invitation' }),
      );
      expect(mockInvitationRepo.revokeGuestInvitation).toHaveBeenCalledWith(
        ids,
        principal.userId,
        principal.tenantId,
      );
    });

    it('throws BadValueError when no invitations revoked', async () => {
      mockInvitationRepo.revokeGuestInvitation.mockResolvedValue([]);
      const principal: Principal = {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(),
      } as any;
      await expect(service.revokeGuestInvitation([new UUID()], principal)).rejects.toBeInstanceOf(
        BadValueError,
      );
    });
  });
});
