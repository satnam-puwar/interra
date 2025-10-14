import { describe, it, expect, beforeEach, vi } from 'vitest';
import { InvitationService } from './invitation';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  BadValueError,
  ConfigurationError,
  UniqueConstraintViolationError,
} from '@intterra/errors';

// Minimal types for mocks to avoid importing full domains
interface MockInvitationRepo {
  createInvitation: ReturnType<typeof vi.fn>;
  createGuestInvitation: ReturnType<typeof vi.fn>;
  getActiveGuestInvitationsByEmail: ReturnType<typeof vi.fn>;
  getGuestInvitations: ReturnType<typeof vi.fn>;
  getUserInvitations: ReturnType<typeof vi.fn>;
  getInvitationById: ReturnType<typeof vi.fn>;
  extendInvitationExpiration: ReturnType<typeof vi.fn>;
  revokeInvitations: ReturnType<typeof vi.fn>;
  deleteInvitations: ReturnType<typeof vi.fn>;
  getInvitationWithUsages: ReturnType<typeof vi.fn>;
  getGuestInvitationById: ReturnType<typeof vi.fn>;
  revokeGuestInvitation: ReturnType<typeof vi.fn>;
}

interface MockRoleRepo {
  getRoleById: ReturnType<typeof vi.fn>;
}
interface MockGroupRepo {
  getById: ReturnType<typeof vi.fn>;
}
interface MockNotifier {
  sendGuestInvitation: ReturnType<typeof vi.fn>;
}
interface MockAuthz {
  enforceOrThrow: ReturnType<typeof vi.fn>;
}
function buildService(
  mocks?: Partial<{
    repo: MockInvitationRepo;
    roleRepo: MockRoleRepo;
    groupRepo: MockGroupRepo;
    notifier: MockNotifier;
    authz: MockAuthz;
  }>,
): {
  svc: InvitationService;
  repo: MockInvitationRepo;
  roleRepo: MockRoleRepo;
  groupRepo: MockGroupRepo;
  notifier: MockNotifier;
  authz: MockAuthz;
} {
  const repo: MockInvitationRepo = {
    createInvitation: vi.fn(),
    createGuestInvitation: vi.fn(),
    getActiveGuestInvitationsByEmail: vi.fn(),
    getGuestInvitations: vi.fn(),
    getUserInvitations: vi.fn(),
    getInvitationById: vi.fn(),
    extendInvitationExpiration: vi.fn(),
    revokeInvitations: vi.fn(),
    deleteInvitations: vi.fn(),
    getInvitationWithUsages: vi.fn(),
    getGuestInvitationById: vi.fn(),
    revokeGuestInvitation: vi.fn(),
    ...(mocks?.repo ?? ({} as any)),
  } as any;
  const roleRepo: MockRoleRepo = {
    getRoleById: vi.fn(),
    ...(mocks?.roleRepo ?? ({} as any)),
  } as any;
  const groupRepo: MockGroupRepo = {
    getById: vi.fn(),
    ...(mocks?.groupRepo ?? ({} as any)),
  } as any;
  const notifier: MockNotifier = {
    sendGuestInvitation: vi.fn(),
    ...(mocks?.notifier ?? ({} as any)),
  } as any;
  const authz: MockAuthz = {
    enforceOrThrow: vi.fn(),
    ...(mocks?.authz ?? ({} as any)),
  } as any;

  // Default env
  process.env.INVITATION_BASE_URL = 'https://example.com';

  const svc = new InvitationService(
    repo as any,
    roleRepo as any,
    groupRepo as any,
    notifier as any,
    authz as any,
  );

  return { svc, repo, roleRepo, groupRepo, notifier, authz };
}

function futureDate(days = 1): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}
function pastDate(days = 1): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

describe('InvitationService', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  // createInvitationLink
  describe('createInvitationLink', () => {
    it('creates invitation and returns URL', async () => {
      const { svc, repo, roleRepo, groupRepo } = buildService();
      const tenantId = new UUID();
      const createdBy = new UUID();
      const updatedBy = new UUID();
      // roles/groups exist
      roleRepo.getRoleById.mockResolvedValue({ id: 'r1' });
      groupRepo.getById.mockResolvedValue({ id: 'g1' });
      repo.createInvitation.mockResolvedValue({
        id: 'inv1',
        token: 'tok',
        tenantId: tenantId.attributes.value,
        purpose: 'p',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: new Date(futureDate()),
        revokedAt: null,
        revokedBy: null,
        lastUsedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: createdBy.attributes.value,
        updatedBy: updatedBy.attributes.value,
        isDeleted: false,
        roleIds: [],
        groupIds: [],
      });

      const result = await svc.createInvitationLink({
        tenantId: tenantId.attributes.value,
        purpose: 'p',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: futureDate(),
        createdBy: createdBy.attributes.value,
        updatedBy: updatedBy.attributes.value,
        roleIds: [new UUID()],
        groupIds: [new UUID()],
      } as any);

      expect(repo.createInvitation).toHaveBeenCalled();
      expect(result.invitationData.id).toBe('inv1');
      expect(result.invitationUrl).toContain('/invite/');
    });

    it('throws when env base URL missing', () => {
      delete process.env.INVITATION_BASE_URL;
      // Construct service without using buildService (which sets the env back)
      const repo = {};
      const roleRepo = {};
      const groupRepo = {};
      const notifier = { sendGuestInvitation: vi.fn() };
      const authz = { enforceOrThrow: vi.fn() };
      expect(
        () =>
          new InvitationService(
            repo as any,
            roleRepo as any,
            groupRepo as any,
            notifier as any,
            authz as any,
          ),
      ).toThrow(ConfigurationError);
    });

    it('requires non-empty roleIds and groupIds', async () => {
      const { svc } = buildService();
      const common = {
        tenantId: new UUID().attributes.value,
        purpose: 'p',
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: futureDate(),
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      } as any;
      await expect(
        svc.createInvitationLink({ ...common, roleIds: [], groupIds: [new UUID()] }),
      ).rejects.toThrow(BadValueError);
      await expect(
        svc.createInvitationLink({ ...common, roleIds: [new UUID()], groupIds: [] }),
      ).rejects.toThrow(BadValueError);
    });

    it('validates expiresAt future date', async () => {
      const { svc } = buildService();
      const common = {
        tenantId: new UUID().attributes.value,
        purpose: 'p',
        targetAudience: 'MY_AGENCY_USERS',
        createdBy: new UUID(),
        updatedBy: new UUID(),
        roleIds: [new UUID()],
        groupIds: [new UUID()],
      } as any;
      await expect(
        svc.createInvitationLink({ ...common, expiresAt: 'not-a-date' }),
      ).rejects.toThrow(BadValueError);
      await expect(svc.createInvitationLink({ ...common, expiresAt: pastDate() })).rejects.toThrow(
        BadValueError,
      );
    });
  });

  // createGuestInvitations
  describe('createGuestInvitations', () => {
    it('creates for multiple emails, returns urls and sends notifier', async () => {
      const { svc, repo, roleRepo, groupRepo, notifier } = buildService();
      roleRepo.getRoleById.mockResolvedValue({ id: 'r1' });
      groupRepo.getById.mockResolvedValue({ id: 'g1' });
      repo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      repo.createGuestInvitation.mockImplementation(({ email }) => ({
        id: `gid-${email}`,
        email,
        token: 'tok',
        linkExpiresAt: new Date(futureDate()),
        accountExpiresAt: new Date(futureDate(7)),
        purpose: 'p',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
        isDeleted: false,
        tenantId: new UUID().attributes.value,
        roles: [],
        groups: [],
      }));
      notifier.sendGuestInvitation.mockResolvedValue(undefined);

      const payload = {
        tenantId: new UUID().attributes.value,
        emails: ['a@x.com', 'b@x.com'],
        linkExpiresAt: futureDate(),
        accountExpiresAt: futureDate(7),
        purpose: 'p',
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
        roleIds: [new UUID()],
        groupIds: [new UUID()],
      } as any;
      const resp = await svc.createGuestInvitations(payload);

      expect(repo.createGuestInvitation).toHaveBeenCalledTimes(2);
      expect(resp.guestInvitations).toHaveLength(2);
      expect(resp.invitationUrls).toHaveLength(2);
      expect(notifier.sendGuestInvitation).toHaveBeenCalledTimes(2);
    });

    it('throws for empty roleIds or groupIds', async () => {
      const { svc } = buildService();
      const common = {
        tenantId: new UUID().attributes.value,
        emails: ['a@x.com'],
        linkExpiresAt: futureDate(),
        accountExpiresAt: futureDate(7),
        purpose: 'p',
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      } as any;
      await expect(
        svc.createGuestInvitations({ ...common, roleIds: [], groupIds: [new UUID()] }),
      ).rejects.toThrow(BadValueError);
      await expect(
        svc.createGuestInvitations({ ...common, roleIds: [new UUID()], groupIds: [] }),
      ).rejects.toThrow(BadValueError);
    });

    it('throws on duplicate active invitations per email', async () => {
      const { svc, repo, roleRepo, groupRepo } = buildService();
      roleRepo.getRoleById.mockResolvedValue({ id: 'r1' });
      groupRepo.getById.mockResolvedValue({ id: 'g1' });
      repo.getActiveGuestInvitationsByEmail.mockResolvedValue([{}]);
      const common = {
        tenantId: new UUID().attributes.value,
        emails: ['a@x.com', 'b@x.com'],
        linkExpiresAt: futureDate(),
        accountExpiresAt: futureDate(7),
        purpose: 'p',
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
        roleIds: [new UUID()],
        groupIds: [new UUID()],
      } as any;
      await expect(svc.createGuestInvitations(common)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
    });

    it('validates link/account expiration dates', async () => {
      const { svc, roleRepo, groupRepo, repo } = buildService();
      roleRepo.getRoleById.mockResolvedValue({ id: 'r1' });
      groupRepo.getById.mockResolvedValue({ id: 'g1' });
      repo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      const common = {
        tenantId: new UUID().attributes.value,
        emails: ['a@x.com'],
        purpose: 'p',
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
        roleIds: [new UUID()],
        groupIds: [new UUID()],
      } as any;
      await expect(
        svc.createGuestInvitations({
          ...common,
          linkExpiresAt: 'nope',
          accountExpiresAt: futureDate(7),
        }),
      ).rejects.toThrow(BadValueError);
      await expect(
        svc.createGuestInvitations({
          ...common,
          linkExpiresAt: pastDate(),
          accountExpiresAt: futureDate(7),
        }),
      ).rejects.toThrow(BadValueError);
      await expect(
        svc.createGuestInvitations({
          ...common,
          linkExpiresAt: futureDate(),
          accountExpiresAt: 'nope',
        }),
      ).rejects.toThrow(BadValueError);
      await expect(
        svc.createGuestInvitations({
          ...common,
          linkExpiresAt: futureDate(),
          accountExpiresAt: pastDate(),
        }),
      ).rejects.toThrow(BadValueError);
    });

    it('continues sending when notifier fails for one email', async () => {
      const { svc, repo, roleRepo, groupRepo, notifier } = buildService();
      roleRepo.getRoleById.mockResolvedValue({ id: 'r1' });
      groupRepo.getById.mockResolvedValue({ id: 'g1' });
      repo.getActiveGuestInvitationsByEmail.mockResolvedValue([]);
      repo.createGuestInvitation.mockImplementation(({ email }) => ({
        id: `gid-${email}`,
        email,
        token: 'tok',
        linkExpiresAt: new Date(futureDate()),
        accountExpiresAt: new Date(futureDate(7)),
        purpose: 'p',
        acceptedAt: null,
        acceptedUserId: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
        isDeleted: false,
        tenantId: new UUID().attributes.value,
        roles: [],
        groups: [],
      }));
      notifier.sendGuestInvitation.mockRejectedValueOnce(new Error('smtp failed'));
      notifier.sendGuestInvitation.mockResolvedValue(undefined);

      const payload = {
        tenantId: new UUID().attributes.value,
        emails: ['a@x.com', 'b@x.com'],
        linkExpiresAt: futureDate(),
        accountExpiresAt: futureDate(7),
        purpose: 'p',
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
        roleIds: [new UUID()],
        groupIds: [new UUID()],
      } as any;
      const resp = await svc.createGuestInvitations(payload);

      expect(resp.guestInvitations).toHaveLength(2);
      expect(notifier.sendGuestInvitation).toHaveBeenCalledTimes(2);
    });
  });

  // getGuestInvitations
  describe('getGuestInvitations', () => {
    it('maps query and returns service response', async () => {
      const { svc, repo } = buildService();
      const now = new Date();
      repo.getGuestInvitations.mockResolvedValue({
        guestInvitations: [
          {
            id: 'g1',
            tenantId: 't',
            email: 'e',
            token: 'tok',
            linkExpiresAt: now,
            accountExpiresAt: now,
            purpose: 'p',
            acceptedAt: null,
            acceptedUserId: null,
            revokedAt: null,
            revokedBy: null,
            createdAt: now,
            updatedAt: now,
            createdBy: 'u',
            updatedBy: 'u',
            isDeleted: false,
            roles: [],
            groups: [],
          },
        ],
        total: 1,
        analytics: { totalInvitations: 1, pending: 1, accepted: 0, expired: 0 },
      });

      const resp = await svc.getGuestInvitations({
        tenantId: 't',
        pagination: { page: 2, limit: 10 },
        sort: { field: 'email', direction: 'asc' },
        filters: { status: ['pending'] },
        search: 'p',
      });

      // Verify offset calculation
      expect(repo.getGuestInvitations).toHaveBeenCalledWith(
        expect.objectContaining({ pagination: expect.objectContaining({ offset: 10 }) }),
      );
      expect(resp.pagination.total).toBe(1);
      expect(resp.analytics.pending).toBe(1);
      expect(resp.guestInvitations[0].email).toBe('e');
    });
  });

  // getUserInvitations
  describe('getUserInvitations', () => {
    it('maps query and returns service response', async () => {
      const { svc, repo } = buildService();
      const now = new Date();
      repo.getUserInvitations.mockResolvedValue({
        userInvitations: [
          {
            id: 'u1',
            tenantId: 't',
            purpose: 'p',
            token: 'tok',
            targetAudience: 'MY_AGENCY_USERS',
            expiresAt: now,
            revokedAt: null,
            revokedBy: null,
            lastUsedAt: null,
            createdAt: now,
            roles: [],
            groups: [],
          },
        ],
        total: 1,
        analytics: {
          totalInvitations: 1,
          active: 1,
          revoked: 0,
          expired: 0,
          expiring: 0,
          unused: 1,
          totalUsers: 0,
        },
      });

      const resp = await svc.getUserInvitations({
        tenantId: 't',
        pagination: { page: 1, limit: 10 },
        sort: { field: 'createdAt', direction: 'desc' },
        filters: { status: ['pending'] },
        search: 'p',
      } as any);

      expect(repo.getUserInvitations).toHaveBeenCalledWith(
        expect.objectContaining({ pagination: expect.objectContaining({ offset: 0 }) }),
      );
      expect(resp.analytics.active).toBe(1);
      expect(resp.userInvitations[0].purpose).toBe('p');
    });
  });

  // extendInvitationExpiration
  describe('extendInvitationExpiration', () => {
    it('throws if new date is not in the future', async () => {
      const { svc } = buildService();
      const ids = [new UUID()];
      await expect(
        svc.extendInvitationExpiration(
          new Date(Date.now() - 1000),
          ids as any,
          { userId: new UUID() } as any,
        ),
      ).rejects.toThrow(BadValueError);
    });

    it('throws if trying to shorten expiration', async () => {
      const { svc, repo } = buildService();
      const current = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const newExp = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      repo.getInvitationById.mockResolvedValueOnce({ expiresAt: current } as any);
      await expect(
        svc.extendInvitationExpiration(newExp, [new UUID()] as any, { userId: new UUID() } as any),
      ).rejects.toThrow(BadValueError);
    });

    it('delegates to repo when valid', async () => {
      const { svc, repo } = buildService();
      const newExp = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      repo.getInvitationById.mockResolvedValue({
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      } as any);
      await svc.extendInvitationExpiration(
        newExp,
        [new UUID()] as any,
        { userId: new UUID() } as any,
      );
      expect(repo.extendInvitationExpiration).toHaveBeenCalled();
    });
  });

  // revokeInvitations
  describe('revokeInvitations', () => {
    it('enforces, validates, and delegates', async () => {
      const { svc, repo, authz } = buildService();
      const tenantId = new UUID();
      repo.getInvitationById.mockResolvedValue({} as any);
      await svc.revokeInvitations([new UUID()] as any, tenantId, { userId: new UUID() } as any);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(repo.revokeInvitations).toHaveBeenCalled();
    });
  });

  // deleteInvitations
  describe('deleteInvitations', () => {
    it('enforces, validates, and delegates', async () => {
      const { svc, repo, authz } = buildService();
      const tenantId = new UUID();
      repo.getInvitationById.mockResolvedValue({} as any);
      await svc.deleteInvitations([new UUID()] as any, tenantId, { userId: new UUID() } as any);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(repo.deleteInvitations).toHaveBeenCalled();
    });
  });

  // getInvitationById
  describe('getInvitationById', () => {
    it('enforces and returns null when not found', async () => {
      const { svc, repo, authz } = buildService();
      repo.getInvitationWithUsages.mockResolvedValue(null);
      const res = await svc.getInvitationById(
        new UUID(),
        { userId: new UUID() } as any,
        new UUID(),
      );
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(res).toBeNull();
    });

    it('returns invitation when found', async () => {
      const { svc, repo } = buildService();
      repo.getInvitationWithUsages.mockResolvedValue({ id: 'x' } as any);
      const res = await svc.getInvitationById(
        new UUID(),
        { userId: new UUID() } as any,
        new UUID(),
      );
      expect(res).toEqual({ id: 'x' });
    });
  });

  // getGuestInvitationById
  describe('getGuestInvitationById', () => {
    it('enforces and returns null when not found', async () => {
      const { svc, repo, authz } = buildService();
      repo.getGuestInvitationById.mockResolvedValue(null);
      const res = await svc.getGuestInvitationById(
        new UUID(),
        { userId: new UUID() } as any,
        new UUID(),
      );
      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(res).toBeNull();
    });

    it('returns invitation when found', async () => {
      const { svc, repo } = buildService();
      repo.getGuestInvitationById.mockResolvedValue({ id: 'g' } as any);
      const res = await svc.getGuestInvitationById(
        new UUID(),
        { userId: new UUID() } as any,
        new UUID(),
      );
      expect(res).toEqual({ id: 'g' });
    });
  });

  // revokeGuestInvitation
  describe('revokeGuestInvitation', () => {
    it('throws BadValueError when none revoked', async () => {
      const { svc, repo, authz } = buildService();
      repo.revokeGuestInvitation.mockResolvedValue([]);
      await expect(
        svc.revokeGuestInvitation([new UUID()], { userId: new UUID() } as any, new UUID()),
      ).rejects.toThrow(BadValueError);
      expect(authz.enforceOrThrow).toHaveBeenCalled();
    });

    it('returns revoked invitations when any revoked', async () => {
      const { svc, repo } = buildService();
      repo.revokeGuestInvitation.mockResolvedValue([{ id: 'g1' }] as any);
      const res = await svc.revokeGuestInvitation(
        [new UUID()],
        { userId: new UUID() } as any,
        new UUID(),
      );
      expect(res).toEqual([{ id: 'g1' }]);
    });
  });
});
