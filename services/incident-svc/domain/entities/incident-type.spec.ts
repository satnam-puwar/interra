import { describe, it, expect } from 'vitest';
import { IncidentType } from './incident-type';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('IncidentType Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();

  describe('create', () => {
    it('should create an incident type with required fields', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
        },
        userId,
        userId,
      );

      expect(incidentType).toBeInstanceOf(IncidentType);
      expect(incidentType.attributes.tenantId).toBe(tenantId);
      expect(incidentType.attributes.value).toBe('Wildfire');
      expect(incidentType.attributes.description).toBeNull();
      expect(incidentType.attributes.active).toBe(true);
      expect(incidentType.createdBy).toBe(userId);
      expect(incidentType.updatedBy).toBe(userId);
    });

    it('should create an incident type with description', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          description: 'A fire that spreads through vegetation',
        },
        userId,
        userId,
      );

      expect(incidentType.attributes.value).toBe('Wildfire');
      expect(incidentType.attributes.description).toBe('A fire that spreads through vegetation');
    });

    it('should create an incident type with active set to false', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Deprecated Type',
          active: false,
        },
        userId,
        userId,
      );

      expect(incidentType.attributes.value).toBe('Deprecated Type');
      expect(incidentType.attributes.active).toBe(false);
    });

    it('should default active to true when not specified', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
        },
        userId,
        userId,
      );

      expect(incidentType.attributes.active).toBe(true);
    });

    it('should trim type value', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: '  Wildfire  ',
        },
        userId,
        userId,
      );

      expect(incidentType.attributes.value).toBe('Wildfire');
    });

    it('should handle null description', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          description: null,
        },
        userId,
        userId,
      );

      expect(incidentType.attributes.description).toBeNull();
    });

    it('should throw error when value is empty', () => {
      expect(() =>
        IncidentType.create(
          {
            tenantId,
            value: '',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
      expect(() =>
        IncidentType.create(
          {
            tenantId,
            value: '',
          },
          userId,
          userId,
        ),
      ).toThrow('Incident type value cannot be empty');
    });

    it('should throw error when value is only whitespace', () => {
      expect(() =>
        IncidentType.create(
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

  describe('activate', () => {
    it('should activate an inactive incident type', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          active: false,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentType.updatedAt;
      incidentType.activate(userId);

      expect(incidentType.attributes.active).toBe(true);
      expect(incidentType.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentType.updatedBy).toBe(userId);
    });

    it('should handle activating an already active incident type', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          active: true,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentType.updatedAt;
      incidentType.activate(userId);

      expect(incidentType.attributes.active).toBe(true);
      expect(incidentType.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentType.updatedBy).toBe(userId);
    });
  });

  describe('deactivate', () => {
    it('should deactivate an active incident type', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          active: true,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentType.updatedAt;
      incidentType.deactivate(userId);

      expect(incidentType.attributes.active).toBe(false);
      expect(incidentType.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentType.updatedBy).toBe(userId);
    });

    it('should handle deactivating an already inactive incident type', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          active: false,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentType.updatedAt;
      incidentType.deactivate(userId);

      expect(incidentType.attributes.active).toBe(false);
      expect(incidentType.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentType.updatedBy).toBe(userId);
    });
  });

  describe('updateValue', () => {
    it('should update incident type value', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentType.updatedAt;
      incidentType.updateValue('New Value', userId);

      expect(incidentType.attributes.value).toBe('New Value');
      expect(incidentType.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentType.updatedBy).toBe(userId);
    });

    it('should trim new value', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      incidentType.updateValue('  New Value  ', userId);
      expect(incidentType.attributes.value).toBe('New Value');
    });

    it('should throw error when new value is empty', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      expect(() => incidentType.updateValue('', userId)).toThrow(BadValueError);
      expect(() => incidentType.updateValue('', userId)).toThrow(
        'Incident type value cannot be empty',
      );
    });

    it('should throw error when new value is only whitespace', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      expect(() => incidentType.updateValue('   ', userId)).toThrow(BadValueError);
    });
  });

  describe('updateDescription', () => {
    it('should update incident type description', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          description: 'Old description',
        },
        userId,
        userId,
      );

      incidentType.updateDescription('New description', userId);
      expect(incidentType.attributes.description).toBe('New description');
    });

    it('should allow setting description to null', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
          description: 'Old description',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentType.updatedAt;
      incidentType.updateDescription(null, userId);

      expect(incidentType.attributes.description).toBeNull();
      expect(incidentType.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentType.updatedBy).toBe(userId);
    });

    it('should update updatedAt timestamp', () => {
      const incidentType = IncidentType.create(
        {
          tenantId,
          value: 'Wildfire',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentType.updatedAt;
      incidentType.updateDescription('New description', userId);
      expect(incidentType.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
    });
  });
});
