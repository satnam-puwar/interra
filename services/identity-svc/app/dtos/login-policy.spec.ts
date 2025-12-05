import { describe, it, expect } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';
import { transformLoginPolicyToDTO } from './login-policy';

const tenantId = new UUID('22222222-2222-4222-8222-222222222222');
const actorId = new UUID('11111111-1111-4111-8111-111111111111');

describe('transformLoginPolicyToDTO', () => {
  it('serializes TenantLoginPolicy into API DTO shape', () => {
    const entity = TenantLoginPolicy.create(
      {
        tenantId,
        maxFailedAttempts: 5,
        lockConfiguration: {
          duration: 30,
          durationUnit: 'MINUTES',
        },
        loginPolicyName: 'default-policy-name',
        loginPolicyDescription: 'Test description',
      },
      {
        createdBy: actorId,
        updatedBy: actorId,
      },
    );

    const dto = transformLoginPolicyToDTO(entity);

    expect(dto.id).toBe(entity.id.attributes.value);
    expect(dto.createdAt).toBe(entity.createdAt.toISOString());
    expect(dto.updatedAt).toBe(entity.updatedAt.toISOString());
    expect(dto.createdBy).toBe(entity.createdBy.attributes.value);
    expect(dto.updatedBy).toBe(entity.updatedBy.attributes.value);

    expect(dto.attributes.tenantId).toBe(tenantId.attributes.value);
    expect(dto.attributes.maxFailedAttempts).toBe(5);
    expect(dto.attributes.lockConfiguration).toEqual({ duration: 30, durationUnit: 'MINUTES' });
    expect(dto.attributes.loginPolicyName).toBe('default-policy-name');
    expect(dto.attributes.loginPolicyDescription).toBe('Test description');
  });
});
