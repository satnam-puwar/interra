import { describe, it, beforeEach, expect, vi } from 'vitest';
import { User2FaService } from './user-2fa.service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type {
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
} from '@domain/interfaces/user-2fa-service';

function createMockPrincipal(): Principal {
  return {
    authenticated: true,
    userId: new UUID(),
    tenantId: new UUID(),
  };
}

describe('User2FaService', () => {
  let service: User2FaService;
  let mockAuthz: { enforceOrThrow: ReturnType<typeof vi.fn> };
  let mockRepo: {
    send2FaCode: ReturnType<typeof vi.fn>;
    activate2Fa: ReturnType<typeof vi.fn>;
    deactivate2Fa: ReturnType<typeof vi.fn>;
  };
  let principal: Principal;

  beforeEach(() => {
    mockAuthz = {
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };
    mockRepo = {
      send2FaCode: vi.fn(),
      activate2Fa: vi.fn(),
      deactivate2Fa: vi.fn(),
    };
    service = new User2FaService(mockAuthz as any, mockRepo as any);
    principal = createMockPrincipal();
  });

  it('calls enforceOrThrow and send2FaCode for send2FaCode', async () => {
    const body: User2FaRequest = {
      tenantId: principal.tenantId.attributes
        .value as `${string}-${string}-${string}-${string}-${string}`,
      userId: principal.userId.attributes
        .value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'user@example.com',
    };
    mockRepo.send2FaCode.mockResolvedValue('ok');
    const result = await service.send2FaCode(principal, body);
    expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
      principal,
      '2fa-activation-code:create',
      expect.objectContaining({ id: principal.userId.attributes.value }),
    );
    expect(mockRepo.send2FaCode).toHaveBeenCalledWith(body);
    expect(result).toBe('ok');
  });

  it('calls enforceOrThrow and activate2Fa for activate2Fa', async () => {
    const body: UserActivate2FaRequest = {
      tenantId: principal.tenantId.attributes
        .value as `${string}-${string}-${string}-${string}-${string}`,
      userId: principal.userId.attributes
        .value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      email: 'user@example.com',
      code: '123456',
    };
    mockRepo.activate2Fa.mockResolvedValue({ recoveryCodes: ['abc', 'def'] });
    const result = await service.activate2Fa(principal, body);
    expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
      principal,
      '2fa-activation:create',
      expect.objectContaining({ id: principal.userId.attributes.value }),
    );
    expect(mockRepo.activate2Fa).toHaveBeenCalledWith(body);
    expect(result).toEqual({ recoveryCodes: ['abc', 'def'] });
  });

  it('calls enforceOrThrow and deactivate2Fa for deactivate2Fa', async () => {
    const body: UserDeactivate2FaRequest = {
      tenantId: principal.tenantId.attributes
        .value as `${string}-${string}-${string}-${string}-${string}`,
      userId: principal.userId.attributes
        .value as `${string}-${string}-${string}-${string}-${string}`,
      method: 'email',
      code: '123456',
    };
    mockRepo.deactivate2Fa.mockResolvedValue('deactivated');
    const result = await service.deactivate2Fa(principal, body);
    expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
      principal,
      '2fa-deactivation:delete',
      expect.objectContaining({ id: principal.userId.attributes.value }),
    );
    expect(mockRepo.deactivate2Fa).toHaveBeenCalledWith(body);
    expect(result).toBe('deactivated');
  });
});
