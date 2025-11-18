import { describe, it, beforeEach, expect, vi } from 'vitest';
import { User2FaService } from './user-2fa.service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type {
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
} from '@domain/interfaces/user-2fa-service';
import { BadValueError } from '@intterra/errors';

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
    sendEmailCode: ReturnType<typeof vi.fn>;
    generateTotpSecret: ReturnType<typeof vi.fn>;
    activate2Fa: ReturnType<typeof vi.fn>;
    deactivate2Fa: ReturnType<typeof vi.fn>;
  };
  let mockUserRepo: {
    getUserAuthId: ReturnType<typeof vi.fn>;
    getById: ReturnType<typeof vi.fn>;
  };
  let principal: Principal;

  beforeEach(() => {
    mockAuthz = {
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };
    mockRepo = {
      sendEmailCode: vi.fn(),
      generateTotpSecret: vi.fn(),
      activate2Fa: vi.fn(),
      deactivate2Fa: vi.fn(),
    };
    mockUserRepo = {
      getUserAuthId: vi.fn().mockResolvedValue(new UUID()),
      getById: vi.fn().mockResolvedValue({
        attributes: {
          authId: new UUID(),
        },
      }),
    };
    service = new User2FaService(mockAuthz as any, mockRepo as any, mockUserRepo as any);
    principal = createMockPrincipal();
  });

  describe('send2FaCode', () => {
    it('calls enforceOrThrow and sendEmailCode for email method', async () => {
      const authId = new UUID();
      mockUserRepo.getById.mockResolvedValue({
        attributes: {
          authId: authId,
        },
      });
      const body: User2FaRequest = {
        tenantId: principal.tenantId,
        userId: principal.userId,
        method: 'email',
        email: 'user@example.com',
      };
      mockRepo.sendEmailCode.mockResolvedValue({ message: '2FA code sent successfully. Please check your email.' });
      const result = await service.send2FaCode(principal, body);
      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        '2fa-activation-code:create',
        expect.objectContaining({ id: principal.userId.attributes.value }),
      );
      expect(mockUserRepo.getById).toHaveBeenCalledWith(body.userId);
      expect(mockRepo.sendEmailCode).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: body.tenantId,
          authId: authId,
          method: 'email',
          email: 'user@example.com',
        }),
      );
      expect(result).toEqual({ message: '2FA code sent successfully. Please check your email.' });
    });

    it('calls enforceOrThrow and generateTotpSecret for authenticator method', async () => {
      const body: User2FaRequest = {
        tenantId: principal.tenantId,
        userId: principal.userId,
        method: 'authenticator',
      };
      mockRepo.generateTotpSecret.mockResolvedValue({
        message: 'TOTP secret generated. Use the secret to set up your authenticator app.',
        secret: 'test-secret',
        secretBase32Encoded: 'test-secret-base32',
      });
      const result = await service.send2FaCode(principal, body);
      expect(mockAuthz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        '2fa-activation-code:create',
        expect.objectContaining({ id: principal.userId.attributes.value }),
      );
      expect(mockRepo.generateTotpSecret).toHaveBeenCalledWith(principal.tenantId.attributes.value);
      expect(result).toEqual({
        message: 'TOTP secret generated. Use the secret to set up your authenticator app.',
        secret: 'test-secret',
        secretBase32Encoded: 'test-secret-base32',
      });
    });

    it('throws BadValueError when email is missing for email method', async () => {
      const body = {
        tenantId: principal.tenantId,
        userId: principal.userId,
        method: 'email' as const,
        email: '',
      };
      await expect(service.send2FaCode(principal, body)).rejects.toThrow(BadValueError);
      await expect(service.send2FaCode(principal, body)).rejects.toThrow('Email is required for email method');
    });

    it('throws BadValueError when userId is null for email method', async () => {
      const body = {
        tenantId: principal.tenantId,
        userId: null as any,
        method: 'email' as const,
        email: 'user@example.com',
      };
      await expect(service.send2FaCode(principal, body)).rejects.toThrow(BadValueError);
      await expect(service.send2FaCode(principal, body)).rejects.toThrow('User ID is required');
    });
  });

  it('calls enforceOrThrow and activate2Fa for activate2Fa', async () => {
    const authId = new UUID();
    mockUserRepo.getById.mockResolvedValue({
      attributes: {
        authId: authId,
      },
    });
    const body: UserActivate2FaRequest = {
      tenantId: principal.tenantId,
      userId: principal.userId,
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
    expect(mockUserRepo.getById).toHaveBeenCalledWith(body.userId);
    expect(mockRepo.activate2Fa).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: body.tenantId,
        method: body.method,
        code: body.code,
        email: body.email,
        authId: authId,
      }),
    );
    expect(result).toEqual({ recoveryCodes: ['abc', 'def'] });
  });

  it('calls enforceOrThrow and deactivate2Fa for deactivate2Fa', async () => {
    const authId = new UUID();
    mockUserRepo.getById.mockResolvedValue({
      attributes: {
        authId: authId,
      },
    });
    const body: UserDeactivate2FaRequest = {
      tenantId: principal.tenantId,
      userId: principal.userId,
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
    expect(mockUserRepo.getById).toHaveBeenCalledWith(principal.userId);
    expect(mockRepo.deactivate2Fa).toHaveBeenCalledWith(
      expect.objectContaining({
        ...body,
        authId: authId,
      }),
    );
    expect(result).toBe('deactivated');
  });
});
