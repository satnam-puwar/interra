import { describe, it, expect } from 'vitest';
import {
  transformGuestInvitationToDTO,
  transformGuestInvitationResponseToDTO,
  transformGuestInvitationListToDTO,
  transformGuestInvitationToDetailsDTO,
  transformIntoInvitationDetailsDTO,
  transformInvitationExportToDTO,
  transformGuestInvitationExportToDTO,
} from './invitation';
import { UUID } from '@intterra/shared-domain/value-objects';

// removed unused helper builders (makeRole / makeGroup) from this spec
describe('invitation DTO transformers', () => {
  it('transforms guest invitation with optional fields omitted', () => {
    const now = new Date('2025-01-01T00:00:00.000Z');
    const guest = {
      id: new UUID(),
      createdAt: now,
      updatedAt: now,
      createdBy: new UUID(),
      updatedBy: new UUID(),
      tenantId: new UUID(),
      email: 'test@example.com',
      token: 'tok-123',
      linkExpiresAt: new Date('2025-02-01T00:00:00.000Z'),
      accountExpiresAt: new Date('2025-03-01T00:00:00.000Z'),
      roles: [{ id: new UUID(), name: 'R', description: null }],
      groups: [{ id: new UUID(), name: 'G', description: null }],
    } as any;

    const dto = transformGuestInvitationToDTO(guest);

    expect(dto.id).toBe(guest.id.attributes.value);
    expect(dto.attributes.email).toBe('test@example.com');
    expect(dto.attributes.purpose).toBeUndefined();
    expect(dto.attributes.acceptedAt).toBeUndefined();
    expect(dto.attributes.roleIds.length).toBe(1);
    expect(dto.attributes.groupIds.length).toBe(1);
  });

  it('transforms guest invitation response with URLs', () => {
    const guest = {
      id: new UUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID(),
      updatedBy: new UUID(),
      tenantId: new UUID(),
      email: 'a@b.c',
      token: 't',
      linkExpiresAt: new Date(),
      accountExpiresAt: new Date(),
      roles: [{ id: new UUID(), name: 'R', description: null }],
      groups: [{ id: new UUID(), name: 'G', description: null }],
      purpose: 'hello',
      acceptedAt: new Date('2025-01-05T00:00:00.000Z'),
      acceptedUserId: { attributes: { value: new UUID().attributes.value } },
      revokedAt: null,
      revokedBy: null,
    } as any;

    const resp = transformGuestInvitationResponseToDTO({
      guestInvitations: [guest],
      invitationUrls: [{ email: 'a@b.c', url: 'https://x' }],
    });

    expect(resp.guestInvitations.length).toBe(1);
    expect(resp.invitationUrls[0].url).toBe('https://x');
  });

  it('computes status correctly for revoked/accepted/expired/pending', () => {
    const expiredGuest = {
      id: new UUID(),
      email: 'e',
      linkExpiresAt: new Date(0),
      accountExpiresAt: new Date(0),
      roles: [],
      groups: [],
    } as any;
    const acceptedGuest = {
      id: new UUID(),
      email: 'a',
      linkExpiresAt: new Date(Date.now() + 100000),
      accountExpiresAt: new Date(Date.now() + 100000),
      acceptedAt: new Date(),
      roles: [],
      groups: [],
    } as any;
    const revokedGuest = {
      id: new UUID(),
      email: 'r',
      linkExpiresAt: new Date(Date.now() + 100000),
      accountExpiresAt: new Date(Date.now() + 100000),
      revokedAt: new Date(),
      roles: [],
      groups: [],
    } as any;
    const pendingGuest = {
      id: new UUID(),
      email: 'p',
      linkExpiresAt: new Date(Date.now() + 100000),
      accountExpiresAt: new Date(Date.now() + 100000),
      roles: [],
      groups: [],
    } as any;

    const list = transformGuestInvitationListToDTO({
      guestInvitations: [revokedGuest, acceptedGuest, expiredGuest, pendingGuest],
      pagination: { total: 4, page: 1, limit: 10 },
      analytics: { totalInvitations: 4, pending: 1, accepted: 1, expired: 1 },
    } as any);

    const statuses = list.guestInvitations.map(g => g.attributes.status).sort();
    expect(statuses).toEqual(['accepted', 'expired', 'pending', 'revoked'].sort());
  });

  it('transforms guest invitation details including roles and groups', () => {
    const guest: any = {
      id: new UUID(),
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
      updatedAt: new Date('2025-01-02T00:00:00.000Z'),
      createdBy: new UUID(),
      updatedBy: new UUID(),
      tenantId: new UUID(),
      email: 'd@example.com',
      token: 'tok',
      linkExpiresAt: new Date('2025-02-01T00:00:00.000Z'),
      accountExpiresAt: new Date('2025-03-01T00:00:00.000Z'),
      purpose: 'hey',
      acceptedAt: new Date('2025-01-10T00:00:00.000Z'),
      acceptedUserId: { attributes: { value: new UUID().attributes.value } },
      revokedAt: null,
      revokedBy: null,
      roles: [
        {
          id: { attributes: { value: new UUID().attributes.value } },
          name: 'R',
          description: null,
        },
      ],
      groups: [
        {
          id: { attributes: { value: new UUID().attributes.value } },
          name: 'G',
          description: null,
        },
      ],
    };

    const dto = transformGuestInvitationToDetailsDTO(guest as any);

    expect(dto.id).toBe(guest.id.attributes.value);
    expect(dto.attributes.email).toBe('d@example.com');
    expect(dto.attributes.roles[0].id).toBe(guest.roles[0].id.attributes.value);
    expect(dto.attributes.groups[0].id).toBe(guest.groups[0].id.attributes.value);
  });

  it('transforms user invitation details and analytics correctly', () => {
    const now = new Date();
    const ui = {
      invitationDetails: {
        id: { attributes: { value: new UUID().attributes.value } },
        createdAt: now.toISOString(),
        createdBy: { attributes: { value: new UUID().attributes.value } },
        updatedBy: { attributes: { value: new UUID().attributes.value } },
        updatedAt: now.toISOString(),
        tenantId: { attributes: { value: new UUID().attributes.value } },
        purpose: 'purpose',
        token: 'tok',
        targetAudience: 'users',
        expiresAt: now.toISOString(),
        revokedAt: null,
        lastUsedAt: null,
        isDeleted: false,
        roles: [{ id: new UUID().attributes.value, name: 'R', description: null }],
        groups: [{ id: new UUID().attributes.value, name: 'G', description: null }],
      },
      analytics: { totalUsage: 1, lastUsedAt: now.toISOString(), daysLeftToExpire: 5 },
      recentUsages: [{ usedAt: now.toISOString(), location: null, count: 1 }],
    } as any;

    const dto = transformIntoInvitationDetailsDTO(ui as any);

    expect(dto.id).toBe(ui.invitationDetails.id.attributes.value);
    expect(dto.attributes.analytics.totalUsage).toBe(1);
    expect(dto.attributes.recentUsages[0].usedAt).toBe(new Date(ui.recentUsages[0].usedAt).toISOString());
  });

  it('transforms invitation export DTOs with role/group id arrays', () => {
    const now = new Date();
    const inv = {
      id: { attributes: { value: new UUID().attributes.value } },
      createdAt: now,
      updatedAt: now,
      isDeleted: false,
      attributes: {
        purpose: 'X',
        targetAudience: 'ANY_AUTHENTICATED_USER',
        expiresAt: now,
        revokedAt: null,
        lastUsedAt: null,
        roleIds: [{ attributes: { value: new UUID().attributes.value } }],
        groupIds: [{ attributes: { value: new UUID().attributes.value } }],
      },
    } as any;

    const exported = transformInvitationExportToDTO(inv as any);
    expect(exported).toHaveProperty('id');
    expect(Array.isArray(exported.roles)).toBe(true);
    expect(Array.isArray(exported.groups)).toBe(true);
    expect(typeof exported.roles![0]).toBe('string');
    expect(typeof exported.groups![0]).toBe('string');
  });

  it('transforms guest invitation export DTOs with role/group id arrays and optional fields', () => {
    const now = new Date();
    const guest = {
      id: { attributes: { value: new UUID().attributes.value } },
      createdAt: now,
      updatedAt: now,
      isDeleted: false,
      attributes: {
        email: 'g@example.com',
        linkExpiresAt: now,
        accountExpiresAt: now,
        roleIds: [{ attributes: { value: new UUID().attributes.value } }],
        groupIds: [{ attributes: { value: new UUID().attributes.value } }],
      },
    } as any;

    const exported = transformGuestInvitationExportToDTO(guest as any);
    expect(exported).toHaveProperty('email', 'g@example.com');
    expect(Array.isArray(exported.roles)).toBe(true);
    expect(Array.isArray(exported.groups)).toBe(true);
    expect(typeof exported.roles![0]).toBe('string');
    expect(typeof exported.groups![0]).toBe('string');
  });
});
