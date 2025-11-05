import { describe, it, expect } from 'vitest';
import { CauseOfFire } from './cause-of-fire';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('CauseOfFire Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();

  describe('create', () => {
    it('should create a cause of fire with required fields', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
        },
        userId,
        userId,
      );

      expect(causeOfFire).toBeInstanceOf(CauseOfFire);
      expect(causeOfFire.attributes.tenantId).toBe(tenantId);
      expect(causeOfFire.attributes.value).toBe('Lightning');
      expect(causeOfFire.attributes.description).toBeUndefined();
      expect(causeOfFire.attributes.active).toBe(true);
      expect(causeOfFire.createdBy).toBe(userId);
      expect(causeOfFire.updatedBy).toBe(userId);
    });

    it('should create a cause of fire with description', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
          description: 'Fire caused by lightning strike',
        },
        userId,
        userId,
      );

      expect(causeOfFire.attributes.value).toBe('Lightning');
      expect(causeOfFire.attributes.description).toBe('Fire caused by lightning strike');
    });

    it('should create a cause of fire with active set to false', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Deprecated Cause',
          active: false,
        },
        userId,
        userId,
      );

      expect(causeOfFire.attributes.value).toBe('Deprecated Cause');
      expect(causeOfFire.attributes.active).toBe(false);
    });

    it('should default active to true when not specified', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
        },
        userId,
        userId,
      );

      expect(causeOfFire.attributes.active).toBe(true);
    });

    it('should trim cause value', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: '  Lightning  ',
        },
        userId,
        userId,
      );

      expect(causeOfFire.attributes.value).toBe('Lightning');
    });

    it('should handle null description', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
          description: undefined,
        },
        userId,
        userId,
      );

      expect(causeOfFire.attributes.description).toBeUndefined();
    });

    it('should throw error when value is empty', () => {
      expect(() =>
        CauseOfFire.create(
          {
            tenantId,
            value: '',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
      expect(() =>
        CauseOfFire.create(
          {
            tenantId,
            value: '',
          },
          userId,
          userId,
        ),
      ).toThrow('Cause of fire value cannot be empty or null');
    });

    it('should throw error when value is only whitespace', () => {
      expect(() =>
        CauseOfFire.create(
          {
            tenantId,
            value: '   ',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
    });
  });

  describe('updateValue', () => {
    it('should update cause of fire value', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = causeOfFire.updatedAt;
      causeOfFire.updateValue('New Value', userId);

      expect(causeOfFire.attributes.value).toBe('New Value');
      expect(causeOfFire.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(causeOfFire.updatedBy).toBe(userId);
    });

    it('should trim new value', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      causeOfFire.updateValue('  New Value  ', userId);
      expect(causeOfFire.attributes.value).toBe('New Value');
    });

    it('should throw error when new value is empty', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      expect(() => causeOfFire.updateValue('', userId)).toThrow(BadValueError);
      expect(() => causeOfFire.updateValue('', userId)).toThrow(
        'Cause of fire value cannot be empty or null',
      );
    });

    it('should throw error when new value is only whitespace', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      expect(() => causeOfFire.updateValue('   ', userId)).toThrow(BadValueError);
    });
  });

  describe('updateDescription', () => {
    it('should update cause of fire description', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
          description: 'Old description',
        },
        userId,
        userId,
      );

      causeOfFire.updateDescription('New description', userId);
      expect(causeOfFire.attributes.description).toBe('New description');
    });

    it('should allow setting description to null', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
          description: 'Old description',
        },
        userId,
        userId,
      );

      causeOfFire.updateDescription(undefined, userId);
      expect(causeOfFire.attributes.description).toBeUndefined();
    });

    it('should update updatedAt timestamp', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = causeOfFire.updatedAt;
      causeOfFire.updateDescription('New description', userId);
      expect(causeOfFire.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
    });
  });

  describe('updateActive', () => {
    it('should set active to true', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
          active: false,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = causeOfFire.updatedAt;
      causeOfFire.updateActive(true, userId);

      expect(causeOfFire.attributes.active).toBe(true);
      expect(causeOfFire.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(causeOfFire.updatedBy).toBe(userId);
    });

    it('should set active to false', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
          active: true,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = causeOfFire.updatedAt;
      causeOfFire.updateActive(false, userId);

      expect(causeOfFire.attributes.active).toBe(false);
      expect(causeOfFire.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(causeOfFire.updatedBy).toBe(userId);
    });

    it('should handle updating to the same active state', () => {
      const causeOfFire = CauseOfFire.create(
        {
          tenantId,
          value: 'Lightning',
          active: true,
        },
        userId,
        userId,
      );

      causeOfFire.updateActive(true, userId);
      expect(causeOfFire.attributes.active).toBe(true);
    });
  });
});
