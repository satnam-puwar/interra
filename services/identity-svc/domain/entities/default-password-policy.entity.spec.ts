import { describe, it, expect } from 'vitest';
import { DefaultPasswordPolicy } from './default-password-policy.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('DefaultPasswordPolicy Entity', () => {
  const creator = new UUID();

  describe('create', () => {
    it('creates a default password policy with valid attributes', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy).toBeInstanceOf(DefaultPasswordPolicy);
      expect(policy.attributes.minLength).toBe(8);
      expect(policy.attributes.maxLength).toBe(128);
      expect(policy.attributes.requireUppercase).toBe(true);
      expect(policy.attributes.requireLowercase).toBe(true);
      expect(policy.attributes.requireNumber).toBe(true);
      expect(policy.attributes.requireSpecialChar).toBe(false);
      expect(policy.attributes.history.enabled).toBe(false);
      expect(policy.attributes.maxAge.enabled).toBe(false);
      expect(policy.attributes.minAge.enabled).toBe(false);
      expect(policy.attributes.requireChangeOnFirstLogin).toBe(false);

      // metadata
      expect(policy.createdBy.attributes.value).toBe(creator.attributes.value);
      expect(policy.updatedBy.attributes.value).toBe(creator.attributes.value);
      expect(policy.createdAt).toBeInstanceOf(Date);
      expect(policy.updatedAt).toBeInstanceOf(Date);
    });

    it('creates a policy with all features enabled', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 10,
          maxLength: 64,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: true,
          history: { enabled: true, count: 5 },
          maxAge: { enabled: true, days: 90 },
          minAge: { enabled: true, days: 1 },
          requireChangeOnFirstLogin: true,
        },
        creator,
        creator,
      );

      expect(policy.attributes.history.enabled).toBe(true);
      if (policy.attributes.history.enabled) {
        expect(policy.attributes.history.count).toBe(5);
      }
      expect(policy.attributes.maxAge.enabled).toBe(true);
      if (policy.attributes.maxAge.enabled) {
        expect(policy.attributes.maxAge.days).toBe(90);
      }
      expect(policy.attributes.minAge.enabled).toBe(true);
      if (policy.attributes.minAge.enabled) {
        expect(policy.attributes.minAge.days).toBe(1);
      }
      expect(policy.attributes.requireChangeOnFirstLogin).toBe(true);
    });

    it('throws BadValueError when minLength is less than 8', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 7,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: false },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow(BadValueError);
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 7,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: false },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Minimum password length must be at least 8');
    });

    it('throws BadValueError when maxLength is less than minLength', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 10,
            maxLength: 8,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: false },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow(BadValueError);
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 10,
            maxLength: 8,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: false },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Password maximum length should be more than minimum length');
    });

    it('throws BadValueError when history count is less than 1 when enabled', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: true, count: 0 },
            maxAge: { enabled: false },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Password history count should be at least 1 when history enforcement is enabled');
    });

    it('throws BadValueError when history count exceeds 24', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: true, count: 25 },
            maxAge: { enabled: false },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Password history count cannot exceed 24 when enabled');
    });

    it('throws BadValueError when maxAge days is less than 1 when enabled', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: true, days: 0 },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Maximum password age must be at least 1 day when enabled');
    });

    it('throws BadValueError when maxAge days exceeds 365', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: true, days: 366 },
            minAge: { enabled: false },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Maximum password age cannot exceed 365 days when enabled');
    });

    it('throws BadValueError when minAge days is less than 1 when enabled', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: false },
            minAge: { enabled: true, days: 0 },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Minimum password age must be at least 1 day when enabled');
    });

    it('throws BadValueError when minAge days exceeds 90', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: false },
            minAge: { enabled: true, days: 91 },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Minimum password age cannot exceed 90 days when enabled');
    });

    it('throws BadValueError when minAge is >= maxAge when both enabled', () => {
      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: true, days: 30 },
            minAge: { enabled: true, days: 30 },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Maximum validity days of a password must be greater than minimum validity days');

      expect(() =>
        DefaultPasswordPolicy.create(
          {
            minLength: 8,
            maxLength: 128,
            requireUppercase: false,
            requireLowercase: false,
            requireNumber: false,
            requireSpecialChar: false,
            history: { enabled: false },
            maxAge: { enabled: true, days: 30 },
            minAge: { enabled: true, days: 35 },
            requireChangeOnFirstLogin: false,
          },
          creator,
          creator,
        ),
      ).toThrow('Maximum validity days of a password must be greater than minimum validity days');
    });
  });

  describe('update', () => {
    it('updates minLength and maxLength successfully', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );
      const prevUpdatedAt = policy.updatedAt;

      policy.update({ minLength: 12, maxLength: 64 }, actor);

      expect(policy.attributes.minLength).toBe(12);
      expect(policy.attributes.maxLength).toBe(64);
      expect(policy.updatedBy.attributes.value).toBe(actor.attributes.value);
      expect(policy.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());
    });

    it('updates boolean requirements successfully', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      policy.update(
        {
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: true,
          requireChangeOnFirstLogin: true,
        },
        actor,
      );

      expect(policy.attributes.requireUppercase).toBe(false);
      expect(policy.attributes.requireLowercase).toBe(false);
      expect(policy.attributes.requireNumber).toBe(false);
      expect(policy.attributes.requireSpecialChar).toBe(true);
      expect(policy.attributes.requireChangeOnFirstLogin).toBe(true);
    });

    it('updates history settings successfully', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      policy.update({ history: { enabled: true, count: 10 } }, actor);

      expect(policy.attributes.history.enabled).toBe(true);
      if (policy.attributes.history.enabled) {
        expect(policy.attributes.history.count).toBe(10);
      }
    });

    it('updates maxAge settings successfully', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      policy.update({ maxAge: { enabled: true, days: 120 } }, actor);

      expect(policy.attributes.maxAge.enabled).toBe(true);
      if (policy.attributes.maxAge.enabled) {
        expect(policy.attributes.maxAge.days).toBe(120);
      }
    });

    it('updates minAge settings successfully', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      policy.update({ minAge: { enabled: true, days: 7 } }, actor);

      expect(policy.attributes.minAge.enabled).toBe(true);
      if (policy.attributes.minAge.enabled) {
        expect(policy.attributes.minAge.days).toBe(7);
      }
    });

    it('disables history by setting enabled to false', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: true, count: 5 },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      policy.update({ history: { enabled: false } }, actor);

      expect(policy.attributes.history.enabled).toBe(false);
    });

    it('updates partial attributes without affecting others', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: true, count: 5 },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      // Only update minLength
      policy.update({ minLength: 10 }, actor);

      expect(policy.attributes.minLength).toBe(10);
      expect(policy.attributes.maxLength).toBe(128); // unchanged
      expect(policy.attributes.requireUppercase).toBe(true); // unchanged
      expect(policy.attributes.history.enabled).toBe(true); // unchanged
      if (policy.attributes.history.enabled) {
        expect(policy.attributes.history.count).toBe(5); // unchanged
      }
    });

    it('throws BadValueError when update would make minLength < 8', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(() => policy.update({ minLength: 7 }, actor)).toThrow(BadValueError);
      expect(() => policy.update({ minLength: 7 }, actor)).toThrow('Minimum password length must be at least 8');
    });

    it('throws BadValueError when update would make maxLength < minLength', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 10,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(() => policy.update({ maxLength: 8 }, actor)).toThrow(BadValueError);
      expect(() => policy.update({ maxLength: 8 }, actor)).toThrow(
        'Password maximum length should be more than minimum length',
      );
    });

    it('throws BadValueError when update would set invalid history count', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(() => policy.update({ history: { enabled: true, count: 0 } }, actor)).toThrow(
        'Password history count should be at least 1 when history enforcement is enabled',
      );
      expect(() => policy.update({ history: { enabled: true, count: 25 } }, actor)).toThrow(
        'Password history count cannot exceed 24 when enabled',
      );
    });

    it('throws BadValueError when update would set invalid maxAge days', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(() => policy.update({ maxAge: { enabled: true, days: 0 } }, actor)).toThrow(
        'Maximum password age must be at least 1 day when enabled',
      );
      expect(() => policy.update({ maxAge: { enabled: true, days: 366 } }, actor)).toThrow(
        'Maximum password age cannot exceed 365 days when enabled',
      );
    });

    it('throws BadValueError when update would set invalid minAge days', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(() => policy.update({ minAge: { enabled: true, days: 0 } }, actor)).toThrow(
        'Minimum password age must be at least 1 day when enabled',
      );
      expect(() => policy.update({ minAge: { enabled: true, days: 91 } }, actor)).toThrow(
        'Minimum password age cannot exceed 90 days when enabled',
      );
    });

    it('throws BadValueError when update would make minAge >= maxAge', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: true, days: 90 },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(() => policy.update({ minAge: { enabled: true, days: 90 } }, actor)).toThrow(
        'Maximum validity days of a password must be greater than minimum validity days',
      );

      // Test with maxAge = 50 and minAge = 50 (equal, so should also fail)
      const policy2 = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: true, days: 50 },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(() => policy2.update({ minAge: { enabled: true, days: 50 } }, actor)).toThrow(
        'Maximum validity days of a password must be greater than minimum validity days',
      );
    });

    it('updates metadata fields correctly', () => {
      const actor = new UUID();
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: true,
          requireLowercase: true,
          requireNumber: true,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      const originalCreatedBy = policy.createdBy;
      const originalCreatedAt = policy.createdAt;
      const originalUpdatedBy = policy.updatedBy;

      policy.update({ minLength: 10 }, actor);

      // createdBy and createdAt should not change
      expect(policy.createdBy.attributes.value).toBe(originalCreatedBy.attributes.value);
      expect(policy.createdAt.getTime()).toBe(originalCreatedAt.getTime());

      // updatedBy should change to actor
      expect(policy.updatedBy.attributes.value).toBe(actor.attributes.value);
      expect(policy.updatedBy.attributes.value).not.toBe(originalUpdatedBy.attributes.value);

      // updatedAt should be updated
      expect(policy.updatedAt.getTime()).toBeGreaterThanOrEqual(originalCreatedAt.getTime());
    });
  });

  describe('edge cases', () => {
    it('allows exactly 8 characters for minLength', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.minLength).toBe(8);
    });

    it('allows maxLength equal to minLength + 1', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 9,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.maxLength).toBe(9);
    });

    it('allows history count of exactly 1', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: true, count: 1 },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.history.enabled).toBe(true);
      if (policy.attributes.history.enabled) {
        expect(policy.attributes.history.count).toBe(1);
      }
    });

    it('allows history count of exactly 24', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: true, count: 24 },
          maxAge: { enabled: false },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.history.enabled).toBe(true);
      if (policy.attributes.history.enabled) {
        expect(policy.attributes.history.count).toBe(24);
      }
    });

    it('allows maxAge of exactly 1 day', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: true, days: 1 },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.maxAge.enabled).toBe(true);
      if (policy.attributes.maxAge.enabled) {
        expect(policy.attributes.maxAge.days).toBe(1);
      }
    });

    it('allows maxAge of exactly 365 days', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: true, days: 365 },
          minAge: { enabled: false },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.maxAge.enabled).toBe(true);
      if (policy.attributes.maxAge.enabled) {
        expect(policy.attributes.maxAge.days).toBe(365);
      }
    });

    it('allows minAge of exactly 1 day', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: true, days: 1 },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.minAge.enabled).toBe(true);
      if (policy.attributes.minAge.enabled) {
        expect(policy.attributes.minAge.days).toBe(1);
      }
    });

    it('allows minAge of exactly 90 days', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: false },
          minAge: { enabled: true, days: 90 },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.minAge.enabled).toBe(true);
      if (policy.attributes.minAge.enabled) {
        expect(policy.attributes.minAge.days).toBe(90);
      }
    });

    it('allows minAge = maxAge - 1 when both enabled', () => {
      const policy = DefaultPasswordPolicy.create(
        {
          minLength: 8,
          maxLength: 128,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false },
          maxAge: { enabled: true, days: 90 },
          minAge: { enabled: true, days: 89 },
          requireChangeOnFirstLogin: false,
        },
        creator,
        creator,
      );

      expect(policy.attributes.maxAge.enabled).toBe(true);
      expect(policy.attributes.minAge.enabled).toBe(true);
      if (policy.attributes.maxAge.enabled && policy.attributes.minAge.enabled) {
        expect(policy.attributes.maxAge.days).toBe(90);
        expect(policy.attributes.minAge.days).toBe(89);
      }
    });
  });
});
