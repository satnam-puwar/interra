import { ConfigurationError, ForbiddenError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Principal, Resource } from './authorization-service.types';
import { CasbinAuthorizationService } from './casbin-authorization-service';
import { buildEnforcer } from './build-enforcer';

const TEST_TENANT = '67498291-cd19-4d59-a9a9-826c467812de';
const TEST_USER_ID_1 = 'a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d';
const TEST_USER_ID_2 = '550e8400-e29b-41d4-a716-446655440000';
const SERVICE_NAME = 'identity';

// Mocks for types
const user1Id = new UUID(TEST_USER_ID_1);
const user2Id = new UUID(TEST_USER_ID_2);
const tenant1Id = new UUID(TEST_TENANT);
const mockPrincipal: Principal = {
  authenticated: true,
  userId: user1Id,
  tenantId: tenant1Id,
};
const mockResource = { kind: 'resource-kind', service: SERVICE_NAME };

const mockEnforcer = (): {
  enforce: ReturnType<typeof vi.fn>;
  getRolesForUser: ReturnType<typeof vi.fn>;
} => ({
  enforce: vi.fn(),
  getRolesForUser: vi.fn(),
});

describe('CasbinAuthorizationService', () => {
  let enforcer: ReturnType<typeof mockEnforcer>;
  let service: CasbinAuthorizationService;

  beforeEach(() => {
    enforcer = mockEnforcer();
    service = new CasbinAuthorizationService(enforcer as any);
  });

  describe('getEnforcementContext', () => {
    it('returns correct context for coarse', () => {
      const ctx = CasbinAuthorizationService.getEnforcementContext('coarse');
      expect(ctx).toBeInstanceOf(Object);
      expect(ctx).toHaveProperty('rType', 'r2');
      expect(ctx).toHaveProperty('pType', 'p2');
      expect(ctx).toHaveProperty('eType', 'e2');
      expect(ctx).toHaveProperty('mType', 'm2');
    });

    it('returns correct context for fine', () => {
      const ctx = CasbinAuthorizationService.getEnforcementContext('fine');
      expect(ctx).toBeInstanceOf(Object);
      expect(ctx).toHaveProperty('rType', 'r');
      expect(ctx).toHaveProperty('pType', 'p');
      expect(ctx).toHaveProperty('eType', 'e');
      expect(ctx).toHaveProperty('mType', 'm');
    });

    it('throws for unknown level', () => {
      expect(() => CasbinAuthorizationService.getEnforcementContext('invalid' as any)).toThrow(
        ConfigurationError,
      );
    });
  });

  describe('can', () => {
    it('returns true if enforcer returns true', async () => {
      enforcer.enforce.mockResolvedValue(true);
      const result = await service.can(mockPrincipal as any, 'read', mockResource as any);
      expect(result).toBe(true);
    });

    it('returns false if enforcer returns false', async () => {
      enforcer.enforce.mockResolvedValue(false);
      const result = await service.can(mockPrincipal as any, 'read', mockResource as any);
      expect(result).toBe(false);
    });

    it('throws ConfigurationError if enforcer returns non-boolean', async () => {
      enforcer.enforce.mockResolvedValue('not-boolean');
      await expect(service.can(mockPrincipal as any, 'read', mockResource as any)).rejects.toThrow(
        ConfigurationError,
      );
    });

    it('throws ConfigurationError if unknown level is provided', async () => {
      await expect(
        service.can(mockPrincipal as any, 'read', mockResource as any, 'invalid' as any),
      ).rejects.toThrow(ConfigurationError);
    });
  });

  describe('canCoarse', () => {
    it('throws ConfigurationError if principal attributes are missing', async () => {
      await expect(service.canCoarse({} as any, 'read', mockResource as any)).rejects.toThrow(
        ConfigurationError,
      );
    });

    it('throws ConfigurationError if resource kind is missing', async () => {
      const badResource = { ...mockResource, kind: '' };
      await expect(
        service.canCoarse(mockPrincipal as any, 'read', badResource as any),
      ).rejects.toThrow(ConfigurationError);
    });

    it('throws ConfigurationError if resource service is missing', async () => {
      const badResource = { ...mockResource, service: '' };
      await expect(
        service.canCoarse(mockPrincipal as any, 'read', badResource as any),
      ).rejects.toThrow(ConfigurationError);
    });

    it('throws ConfigurationError if enforcer returns non-boolean for a role', async () => {
      enforcer.getRolesForUser = vi.fn().mockResolvedValue(['role1']);
      enforcer.enforce.mockResolvedValue('not-boolean');
      await expect(
        service.canCoarse(mockPrincipal as any, 'read', {
          ...mockResource,
          kind: 'kind',
          service: 'svc',
          tenant: 'tenant',
        } as any),
      ).rejects.toThrow(ConfigurationError);
    });
  });

  describe('canFine', () => {
    it('throws ConfigurationError if principal attributes are missing', async () => {
      await expect(service.canFine({} as any, 'read', mockResource as any)).rejects.toThrow(
        ConfigurationError,
      );
    });
    it('throws ConfigurationError if resource service is missing', async () => {
      const badResource = { ...mockResource, service: '' };
      await expect(
        service.canFine(mockPrincipal as any, 'read', badResource as any),
      ).rejects.toThrow(ConfigurationError);
    });
    it('throws ConfigurationError if enforcer returns non-boolean', async () => {
      enforcer.enforce.mockResolvedValue('not-boolean');
      await expect(
        service.canFine(mockPrincipal as any, 'read', mockResource as any),
      ).rejects.toThrow(ConfigurationError);
    });
  });

  describe('enforceOrThrow', () => {
    it('does not throw if can returns true', async () => {
      vi.spyOn(service, 'can').mockResolvedValue(true);
      await expect(
        service.enforceOrThrow(mockPrincipal as any, 'read', mockResource as any),
      ).resolves.not.toThrow();
    });
    it('throws ForbiddenError if can returns false', async () => {
      vi.spyOn(service, 'can').mockResolvedValue(false);
      await expect(
        service.enforceOrThrow(mockPrincipal as any, 'read', mockResource as any),
      ).rejects.toThrow(ForbiddenError);
    });
  });

  describe('CasbinAuthorizationService (integration)', () => {
    let service: CasbinAuthorizationService;

    beforeEach(async () => {
      const enforcer = await buildEnforcer();
      service = new CasbinAuthorizationService(enforcer);
    });

    it('allows Group Admin to create a group (coarse)', async () => {
      // This user is assigned Group Admin in your policy.csv
      const principal: Principal = {
        authenticated: true,
        userId: user1Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = { kind: 'group', tenant: TEST_TENANT, service: SERVICE_NAME };
      const allowed = await service.can(principal, 'group.create', resource, 'coarse');
      expect(allowed).toBe(true);
    });

    it('allows Group Admin to create a group (fine)', async () => {
      // This user is assigned Group Admin in your policy.csv
      const principal: Principal = {
        authenticated: true,
        userId: user1Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = {
        kind: 'group',
        tenant: TEST_TENANT,
        service: SERVICE_NAME,
        uri: `tenant/${tenant1Id.attributes.value}/group`,
        name: 'Test Group',
      };
      const allowed = await service.can(principal, 'group.create', resource, 'fine');
      expect(allowed).toBe(true);
    });

    it('denies Group Viewer to create a group (coarse)', async () => {
      // Not assigned Group Admin/Manager, only Viewer
      const principal: Principal = {
        authenticated: true,
        userId: user2Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = { kind: 'group', tenant: TEST_TENANT, service: SERVICE_NAME };
      const allowed = await service.can(principal, 'group.create', resource, 'coarse');
      expect(allowed).toBe(false);
    });

    it('denies Group Viewer to create a group (fine)', async () => {
      // Not assigned Group Admin/Manager, only Viewer
      const principal: Principal = {
        authenticated: true,
        userId: user2Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = {
        kind: 'group',
        tenant: TEST_TENANT,
        service: SERVICE_NAME,
        uri: `tenant/${tenant1Id.attributes.value}/group`,
        name: 'Test Group',
      };
      const allowed = await service.can(principal, 'group.read', resource, 'fine');
      expect(allowed).toBe(false);
    });

    it('throws ForbiddenError if not allowed (enforceOrThrow) for coarse', async () => {
      const principal: Principal = {
        authenticated: true,
        userId: user2Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = { kind: 'group', tenant: TEST_TENANT, service: SERVICE_NAME };
      await expect(
        service.enforceOrThrow(principal, 'group.create', resource, 'coarse'),
      ).rejects.toThrowError(/not authorized/i);
    });

    it('throws ForbiddenError if not allowed (enforceOrThrow) for fine', async () => {
      const principal: Principal = {
        authenticated: true,
        userId: user2Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = {
        kind: 'group',
        tenant: TEST_TENANT,
        service: SERVICE_NAME,
        uri: `tenant/${tenant1Id.attributes.value}/group`,
        name: 'Test Group',
      };
      await expect(
        service.enforceOrThrow(principal, 'group.create', resource, 'fine'),
      ).rejects.toThrowError(/not authorized/i);
    });

    it('throws ForbiddenError if not allowed (enforceOrThrow) for coarse', async () => {
      const principal: Principal = {
        authenticated: true,
        userId: user2Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = { kind: 'group', tenant: TEST_TENANT, service: SERVICE_NAME };
      await expect(
        service.enforceOrThrow(principal, 'group.read', resource, 'coarse'),
      ).rejects.toThrowError(/not authorized/i);
    });

    it('throws ForbiddenError if not allowed (enforceOrThrow) for fine', async () => {
      const principal: Principal = {
        authenticated: true,
        userId: user2Id,
        tenantId: tenant1Id,
      };
      const resource: Resource = {
        kind: 'group',
        tenant: TEST_TENANT,
        service: SERVICE_NAME,
        uri: `tenant/${tenant1Id.attributes.value}/group`,
        name: 'Test Group',
      };
      await expect(
        service.enforceOrThrow(principal, 'group.read', resource, 'fine'),
      ).rejects.toThrowError(/not authorized/i);
    });
  });
});
