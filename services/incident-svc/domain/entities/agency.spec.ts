import { describe, it, expect } from 'vitest';
import { Agency } from './agency';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('Agency Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();

  describe('create', () => {
    it('should create an agency with required fields', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Fire Department',
        },
        userId,
        userId,
      );

      expect(agency).toBeInstanceOf(Agency);
      expect(agency.attributes.tenantId).toBe(tenantId);
      expect(agency.attributes.name).toBe('Fire Department');
      expect(agency.attributes.description).toBeNull();
      expect(agency.createdBy).toBe(userId);
      expect(agency.updatedBy).toBe(userId);
    });

    it('should create an agency with description', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Fire Department',
          description: 'Local fire department agency',
        },
        userId,
        userId,
      );

      expect(agency.attributes.name).toBe('Fire Department');
      expect(agency.attributes.description).toBe('Local fire department agency');
    });

    it('should trim agency name', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: '  Fire Department  ',
        },
        userId,
        userId,
      );

      expect(agency.attributes.name).toBe('Fire Department');
    });

    it('should handle null description', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Fire Department',
          description: null,
        },
        userId,
        userId,
      );

      expect(agency.attributes.description).toBeNull();
    });

    it('should throw error when name is empty', () => {
      expect(() =>
        Agency.create(
          {
            tenantId,
            name: '',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
      expect(() =>
        Agency.create(
          {
            tenantId,
            name: '',
          },
          userId,
          userId,
        ),
      ).toThrow('Agency name cannot be empty');
    });

    it('should throw error when name is only whitespace', () => {
      expect(() =>
        Agency.create(
          {
            tenantId,
            name: '   ',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
    });
  });

  describe('updateName', () => {
    it('should update agency name', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = agency.updatedAt;
      agency.updateName('New Name', userId);

      expect(agency.attributes.name).toBe('New Name');
      expect(agency.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(agency.updatedBy).toBe(userId);
    });

    it('should trim new name', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      agency.updateName('  New Name  ', userId);
      expect(agency.attributes.name).toBe('New Name');
    });

    it('should throw error when new name is empty', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      expect(() => agency.updateName('', userId)).toThrow(BadValueError);
      expect(() => agency.updateName('', userId)).toThrow('Agency name cannot be empty');
    });

    it('should throw error when new name is only whitespace', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      expect(() => agency.updateName('   ', userId)).toThrow(BadValueError);
    });
  });

  describe('updateDescription', () => {
    it('should update agency description', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Fire Department',
          description: 'Old description',
        },
        userId,
        userId,
      );

      agency.updateDescription('New description', userId);
      expect(agency.attributes.description).toBe('New description');
    });

    it('should allow setting description to null', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Fire Department',
          description: 'Old description',
        },
        userId,
        userId,
      );

      agency.updateDescription(null, userId);
      expect(agency.attributes.description).toBeNull();
    });

    it('should update updatedAt timestamp', () => {
      const agency = Agency.create(
        {
          tenantId,
          name: 'Fire Department',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = agency.updatedAt;
      agency.updateDescription('New description', userId);
      expect(agency.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
    });
  });
});
