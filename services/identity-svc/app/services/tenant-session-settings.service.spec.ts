import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { TenantSessionSettings } from '@domain/entities/tenant-session-settings';
import { TenantSessionSettingsService } from './tenant-session-settings.service';
import type { ITenantSessionSettingsRepository } from '@domain/interfaces/tenant-session-settings-repo';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import { Tenant } from '@domain/entities/tenant';
import {
  createMockAuthorizationService,
  createMockTenantRepository,
} from 'tests/fixtures';
import type { MockedObject } from 'vitest';

function createMockTenantSessionSettingsRepository(): MockedObject<ITenantSessionSettingsRepository> {
  return {
    getTenantSessionSettings: vi.fn(),
    save: vi.fn(),
  };
}

function createMockTenantSessionSettings(
  tenantId: UUID,
  overrides?: { maxConcurrentSessions?: number; maxInactivePeriodSeconds?: number },
): TenantSessionSettings {
  return TenantSessionSettings.create(
    {
      tenantId,
      maxConcurrentSessions: overrides?.maxConcurrentSessions ?? 5,
      maxInactivePeriodSeconds: overrides?.maxInactivePeriodSeconds ?? 3600,
    },
    {
      id: new UUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

function createMockTenant(tenantId: UUID): Tenant {
  return new Tenant(
    {
      name: 'Test Tenant',
      contactEmail: 'contact@test.com',
      contactNumber: '+1234567890',
      address: '123 Test St',
      isActive: true,
      isPublic: false,
      externalAuthId: new UUID(),
    },
    {
      id: tenantId,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

describe('TenantSessionSettingsService', () => {
  let authz: MockedObject<IAuthorizationService>;
  let tenantSessionSettingsRepo: MockedObject<ITenantSessionSettingsRepository>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let service: TenantSessionSettingsService;
  let principal: Principal;
  let tenantId: UUID;

  beforeEach(() => {
    authz = createMockAuthorizationService();
    tenantSessionSettingsRepo = createMockTenantSessionSettingsRepository();
    tenantRepo = createMockTenantRepository();
    service = new TenantSessionSettingsService(authz, tenantSessionSettingsRepo, tenantRepo);

    tenantId = new UUID();
    principal = {
      authenticated: true,
      userId: new UUID(),
      tenantId,
    } as Principal;
  });

  describe('getTenantSessionSettings', () => {
    it('should retrieve tenant session settings successfully', async () => {
      const settings = createMockTenantSessionSettings(tenantId);
      tenantSessionSettingsRepo.getTenantSessionSettings.mockResolvedValue(settings);

      const result = await service.getTenantSessionSettings(principal, tenantId);

      expect(result).toBe(settings);
      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'tenant-session-settings:get',
        {
          kind: 'tenant-session-settings',
          tenant: tenantId,
          service: 'identity',
          uri: `tenant/${tenantId.attributes.value}`,
        },
      );
      expect(tenantSessionSettingsRepo.getTenantSessionSettings).toHaveBeenCalledWith(tenantId);
    });

    it('should throw NotFoundError when settings do not exist', async () => {
      tenantSessionSettingsRepo.getTenantSessionSettings.mockResolvedValue(null);

      await expect(service.getTenantSessionSettings(principal, tenantId)).rejects.toThrow(
        NotFoundError,
      );
      await expect(service.getTenantSessionSettings(principal, tenantId)).rejects.toThrow(
        'No existing tenant session settings found for tenant',
      );

      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(tenantSessionSettingsRepo.getTenantSessionSettings).toHaveBeenCalledWith(tenantId);
    });

    it('should enforce authorization before retrieving settings', async () => {
      const settings = createMockTenantSessionSettings(tenantId);
      tenantSessionSettingsRepo.getTenantSessionSettings.mockResolvedValue(settings);
      authz.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getTenantSessionSettings(principal, tenantId)).rejects.toThrow('Unauthorized');

      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(tenantSessionSettingsRepo.getTenantSessionSettings).not.toHaveBeenCalled();
    });
  });

  describe('setTenantSessionSettings', () => {
    it('should create new settings when none exist', async () => {
      const request = {
        tenantId,
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      };
      const tenant = createMockTenant(tenantId);
      tenantRepo.getById.mockResolvedValue(tenant);
      tenantSessionSettingsRepo.getTenantSessionSettings.mockResolvedValue(null);

      const newSettings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      });
      tenantSessionSettingsRepo.save.mockResolvedValue(newSettings);

      const result = await service.setTenantSessionSettings(principal, request);

      expect(result).toBe(newSettings);
      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'tenant-session-settings:update',
        {
          kind: 'tenant-session-settings',
          tenant: tenantId,
          service: 'identity',
          uri: `tenant/${tenantId.attributes.value}`,
        },
      );
      expect(tenantRepo.getById).toHaveBeenCalledWith(tenantId);
      expect(tenantSessionSettingsRepo.getTenantSessionSettings).toHaveBeenCalledWith(tenantId);
      expect(tenantSessionSettingsRepo.save).toHaveBeenCalled();
    });

    it('should update existing settings', async () => {
      const request = {
        tenantId,
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      };
      const tenant = createMockTenant(tenantId);
      tenantRepo.getById.mockResolvedValue(tenant);

      const existingSettings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      });
      // Mock updateSettings method
      existingSettings.updateSettings = vi.fn();
      tenantSessionSettingsRepo.getTenantSessionSettings.mockResolvedValue(existingSettings);

      const updatedSettings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      });
      tenantSessionSettingsRepo.save.mockResolvedValue(updatedSettings);

      const result = await service.setTenantSessionSettings(principal, request);

      expect(result).toBe(updatedSettings);
      expect(tenantSessionSettingsRepo.getTenantSessionSettings).toHaveBeenCalledWith(tenantId);
      expect(existingSettings.updateSettings).toHaveBeenCalledWith(
        {
          maxConcurrentSessions: 10,
          maxInactivePeriodSeconds: 7200,
        },
        principal.userId,
      );
      expect(tenantSessionSettingsRepo.save).toHaveBeenCalledWith(existingSettings);
    });

    it('should throw NotFoundError when tenant does not exist', async () => {
      const request = {
        tenantId,
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      };
      tenantRepo.getById.mockResolvedValue(null);

      await expect(service.setTenantSessionSettings(principal, request)).rejects.toThrow(NotFoundError);
      await expect(service.setTenantSessionSettings(principal, request)).rejects.toThrow('Tenant not found');

      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(tenantRepo.getById).toHaveBeenCalledWith(tenantId);
      expect(tenantSessionSettingsRepo.getTenantSessionSettings).not.toHaveBeenCalled();
      expect(tenantSessionSettingsRepo.save).not.toHaveBeenCalled();
    });

    it('should enforce authorization before updating settings', async () => {
      const request = {
        tenantId,
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      };
      authz.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.setTenantSessionSettings(principal, request)).rejects.toThrow('Unauthorized');

      expect(authz.enforceOrThrow).toHaveBeenCalled();
      expect(tenantRepo.getById).not.toHaveBeenCalled();
      expect(tenantSessionSettingsRepo.getTenantSessionSettings).not.toHaveBeenCalled();
      expect(tenantSessionSettingsRepo.save).not.toHaveBeenCalled();
    });

    it('should handle partial updates correctly', async () => {
      const partialRequest = {
        tenantId,
        maxConcurrentSessions: 15,
        maxInactivePeriodSeconds: 3600, // Same value
      };
      const tenant = createMockTenant(tenantId);
      tenantRepo.getById.mockResolvedValue(tenant);

      const existingSettings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      });
      // Mock updateSettings method
      existingSettings.updateSettings = vi.fn();
      tenantSessionSettingsRepo.getTenantSessionSettings.mockResolvedValue(existingSettings);

      const updatedSettings = createMockTenantSessionSettings(tenantId, {
        maxConcurrentSessions: 15,
        maxInactivePeriodSeconds: 3600,
      });
      tenantSessionSettingsRepo.save.mockResolvedValue(updatedSettings);

      await service.setTenantSessionSettings(principal, partialRequest);

      expect(existingSettings.updateSettings).toHaveBeenCalledWith(
        {
          maxConcurrentSessions: 15,
          maxInactivePeriodSeconds: 3600,
        },
        principal.userId,
      );
    });

    it('should use principal userId when creating new settings', async () => {
      const request = {
        tenantId,
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      };
      const tenant = createMockTenant(tenantId);
      tenantRepo.getById.mockResolvedValue(tenant);
      tenantSessionSettingsRepo.getTenantSessionSettings.mockResolvedValue(null);

      const newSettings = createMockTenantSessionSettings(tenantId);
      tenantSessionSettingsRepo.save.mockResolvedValue(newSettings);

      await service.setTenantSessionSettings(principal, request);

      expect(tenantSessionSettingsRepo.save).toHaveBeenCalled();
      const savedCall = tenantSessionSettingsRepo.save.mock.calls[0][0] as TenantSessionSettings;
      expect(savedCall.createdBy.attributes.value).toBe(principal.userId.attributes.value);
      expect(savedCall.updatedBy.attributes.value).toBe(principal.userId.attributes.value);
    });
  });
});

