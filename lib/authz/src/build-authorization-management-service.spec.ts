import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildCasbinAuthorizationManagementService } from './build-authorization-management-service';
import { CasbinAuthorizationManagementService } from './casbin-authorization-management-service';
import * as buildEnforcerModule from './build-enforcer';

vi.mock('./casbin-authorization-management-service', () => ({
  CasbinAuthorizationManagementService: vi.fn(),
}));

describe('buildCasbinAuthorizationManagementService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should use provided enforcer and return a CasbinAuthorizationManagementService', async () => {
    const fakeEnforcer = {} as any;
    const fakeService = {};
    (CasbinAuthorizationManagementService as any).mockReturnValue(fakeService);

    const result = await buildCasbinAuthorizationManagementService(fakeEnforcer);
    expect(CasbinAuthorizationManagementService).toHaveBeenCalledWith(fakeEnforcer);
    expect(result).toBe(fakeService);
  });

  it('should call buildEnforcer if enforcer is not provided', async () => {
    const fakeEnforcer = {} as any;
    const fakeService = {};
    vi.spyOn(buildEnforcerModule, 'buildEnforcer').mockResolvedValue(fakeEnforcer);
    (CasbinAuthorizationManagementService as any).mockReturnValue(fakeService);

    const result = await buildCasbinAuthorizationManagementService();
    expect(buildEnforcerModule.buildEnforcer).toHaveBeenCalled();
    expect(CasbinAuthorizationManagementService).toHaveBeenCalledWith(fakeEnforcer);
    expect(result).toBe(fakeService);
  });
});
