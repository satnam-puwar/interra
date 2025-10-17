import { describe, it, expect } from 'vitest';
import { IncidentStatus } from './incident-status';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('IncidentStatus Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();

  describe('create', () => {
    it('should create an incident status with required fields', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Active',
        },
        userId,
        userId,
      );

      expect(incidentStatus).toBeInstanceOf(IncidentStatus);
      expect(incidentStatus.attributes.tenantId).toBe(tenantId);
      expect(incidentStatus.attributes.value).toBe('Active');
      expect(incidentStatus.attributes.active).toBe(true);
      expect(incidentStatus.createdBy).toBe(userId);
      expect(incidentStatus.updatedBy).toBe(userId);
    });

    it('should create an incident status with active set to false', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Inactive',
          active: false,
        },
        userId,
        userId,
      );

      expect(incidentStatus.attributes.value).toBe('Inactive');
      expect(incidentStatus.attributes.active).toBe(false);
    });

    it('should default active to true when not specified', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Active',
        },
        userId,
        userId,
      );

      expect(incidentStatus.attributes.active).toBe(true);
    });

    it('should trim status value', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: '  Active  ',
        },
        userId,
        userId,
      );

      expect(incidentStatus.attributes.value).toBe('Active');
    });

    it('should throw error when value is empty', () => {
      expect(() =>
        IncidentStatus.create(
          {
            tenantId,
            value: '',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
      expect(() =>
        IncidentStatus.create(
          {
            tenantId,
            value: '',
          },
          userId,
          userId,
        ),
      ).toThrow('Incident status value cannot be empty');
    });

    it('should throw error when value is only whitespace', () => {
      expect(() =>
        IncidentStatus.create(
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
    it('should activate an inactive incident status', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Status',
          active: false,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentStatus.updatedAt;
      incidentStatus.activate(userId);

      expect(incidentStatus.attributes.active).toBe(true);
      expect(incidentStatus.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentStatus.updatedBy).toBe(userId);
    });

    it('should handle activating an already active incident status', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Status',
          active: true,
        },
        userId,
        userId,
      );

      incidentStatus.activate(userId);
      expect(incidentStatus.attributes.active).toBe(true);
    });
  });

  describe('deactivate', () => {
    it('should deactivate an active incident status', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Status',
          active: true,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentStatus.updatedAt;
      incidentStatus.deactivate(userId);

      expect(incidentStatus.attributes.active).toBe(false);
      expect(incidentStatus.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentStatus.updatedBy).toBe(userId);
    });

    it('should handle deactivating an already inactive incident status', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Status',
          active: false,
        },
        userId,
        userId,
      );

      incidentStatus.deactivate(userId);
      expect(incidentStatus.attributes.active).toBe(false);
    });
  });

  describe('updateValue', () => {
    it('should update incident status value', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incidentStatus.updatedAt;
      incidentStatus.updateValue('New Value', userId);

      expect(incidentStatus.attributes.value).toBe('New Value');
      expect(incidentStatus.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(incidentStatus.updatedBy).toBe(userId);
    });

    it('should trim new value', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      incidentStatus.updateValue('  New Value  ', userId);
      expect(incidentStatus.attributes.value).toBe('New Value');
    });

    it('should throw error when new value is empty', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      expect(() => incidentStatus.updateValue('', userId)).toThrow(BadValueError);
      expect(() => incidentStatus.updateValue('', userId)).toThrow(
        'Incident status value cannot be empty',
      );
    });

    it('should throw error when new value is only whitespace', () => {
      const incidentStatus = IncidentStatus.create(
        {
          tenantId,
          value: 'Old Value',
        },
        userId,
        userId,
      );

      expect(() => incidentStatus.updateValue('   ', userId)).toThrow(BadValueError);
    });
  });
});
