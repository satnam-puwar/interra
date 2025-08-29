import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CasbinAuthorizationManagementService } from './casbin-authorization-management-service';
import type { Enforcer } from 'casbin';

describe('CasbinAuthorizationManagementService', () => {
  let enforcer: Enforcer;
  let service: CasbinAuthorizationManagementService;

  beforeEach(() => {
    enforcer = {
      addNamedGroupingPolicy: vi.fn().mockResolvedValue(true),
      removeNamedGroupingPolicy: vi.fn().mockResolvedValue(true),
      addNamedPolicy: vi.fn().mockResolvedValue(true),
      removeNamedPolicy: vi.fn().mockResolvedValue(true),
    } as unknown as Enforcer;
    service = new CasbinAuthorizationManagementService(enforcer);
  });

  it('addUserToGroup calls enforcer.addNamedGroupingPolicy', async () => {
    await service.addUserToGroup('user', 'tenant', 'group');
    expect(enforcer.addNamedGroupingPolicy).toHaveBeenCalledWith('g', 'user', 'group', 'tenant');
  });

  it('removeUserFromGroup calls enforcer.removeNamedGroupingPolicy', async () => {
    await service.removeUserFromGroup('user', 'tenant', 'group');
    expect(enforcer.removeNamedGroupingPolicy).toHaveBeenCalledWith('g', 'user', 'group', 'tenant');
  });

  it('createFineGrainedPolicy calls enforcer.addNamedPolicy', async () => {
    await service.createFineGrainedPolicy('tenant', 'subject', '/resource', 'read', 'svc');
    expect(enforcer.addNamedPolicy).toHaveBeenCalledWith(
      'p',
      'tenant',
      'subject',
      '/resource',
      'read',
      'svc',
    );
  });

  it('deleteFineGrainedPolicy calls enforcer.removeNamedPolicy', async () => {
    await service.deleteFineGrainedPolicy('tenant', 'subject', '/resource', 'read', 'svc');
    expect(enforcer.removeNamedPolicy).toHaveBeenCalledWith(
      'p',
      'tenant',
      'subject',
      '/resource',
      'read',
      'svc',
    );
  });

  it('createCoarseGrainedPolicy calls enforcer.addNamedPolicy', async () => {
    await service.createCoarseGrainedPolicy('tenant', 'role', 'kind', 'write', 'svc');
    expect(enforcer.addNamedPolicy).toHaveBeenCalledWith(
      'p2',
      'tenant',
      'role',
      'kind',
      'write',
      'svc',
    );
  });

  it('deleteCoarseGrainedPolicy calls enforcer.removeNamedPolicy', async () => {
    await service.deleteCoarseGrainedPolicy('tenant', 'role', 'kind', 'write', 'svc');
    expect(enforcer.removeNamedPolicy).toHaveBeenCalledWith(
      'p2',
      'tenant',
      'role',
      'kind',
      'write',
      'svc',
    );
  });
});
