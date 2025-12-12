import { describe, it, expect } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { TenantLoginPolicy } from './tenant-login-policy';
import { BadValueError } from '@intterra/errors';

const tenantId = new UUID('22222222-2222-4222-8222-222222222222');
const actorId = new UUID('11111111-1111-4111-8111-111111111111');

describe('TenantLoginPolicy entity', () => {
  it('creates a valid entity', () => {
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

    expect(entity.tenantId).toEqual(tenantId);
    expect(entity.maxFailedAttempts).toBe(5);
    expect(entity.lockConfiguration).toEqual({ duration: 30, durationUnit: 'MINUTES' });
    expect(entity.loginPolicyName).toBe('default-policy-name');
    expect(entity.loginPolicyDescription).toBe('Test description');
  });

  it('throws when creating with invalid values', () => {
    expect(() =>
      TenantLoginPolicy.create(
        {
          tenantId,
          maxFailedAttempts: 1,
          lockConfiguration: {
            duration: 30,
            durationUnit: 'MINUTES',
          },
          loginPolicyName: 'bad-policy',
        },
        {
          createdBy: actorId,
          updatedBy: actorId,
        },
      ),
    ).toThrow(BadValueError);

    expect(() =>
      TenantLoginPolicy.create(
        {
          tenantId,
          maxFailedAttempts: 5,
          lockConfiguration: {
            duration: 0,
            durationUnit: 'MINUTES',
          },
          loginPolicyName: 'bad-policy',
        },
        {
          createdBy: actorId,
          updatedBy: actorId,
        },
      ),
    ).toThrow(BadValueError);
  });

  it('updates policy with valid values', () => {
    const entity = TenantLoginPolicy.create(
      {
        tenantId,
        maxFailedAttempts: 5,
        lockConfiguration: {
          duration: 30,
          durationUnit: 'MINUTES',
        },
        loginPolicyName: 'default-policy-name',
      },
      {
        createdBy: actorId,
        updatedBy: actorId,
      },
    );

    const originalUpdatedAt = entity.updatedAt;

    entity.updatePolicy(
      10,
      {
        duration: 60,
        durationUnit: 'HOURS',
      },
      actorId,
    );

    expect(entity.maxFailedAttempts).toBe(10);
    expect(entity.lockConfiguration).toEqual({ duration: 60, durationUnit: 'HOURS' });
    expect(entity.updatedAt.getTime()).toBeGreaterThanOrEqual(originalUpdatedAt.getTime());
  });

  it('throws when updating with invalid values', () => {
    const entity = TenantLoginPolicy.create(
      {
        tenantId,
        maxFailedAttempts: 5,
        lockConfiguration: {
          duration: 30,
          durationUnit: 'MINUTES',
        },
        loginPolicyName: 'default-policy-name',
      },
      {
        createdBy: actorId,
        updatedBy: actorId,
      },
    );

    expect(() =>
      entity.updatePolicy(
        1,
        {
          duration: 30,
          durationUnit: 'MINUTES',
        },
        actorId,
      ),
    ).toThrow(BadValueError);

    expect(() =>
      entity.updatePolicy(
        5,
        {
          duration: 0,
          durationUnit: 'MINUTES',
        },
        actorId,
      ),
    ).toThrow(BadValueError);

    expect(() =>
      entity.updatePolicy(
        5,
        {
          duration: 30,
          // @ts-expect-error - testing runtime validation of invalid unit
          durationUnit: 'INVALID',
        },
        actorId,
      ),
    ).toThrow(BadValueError);
  });
});
