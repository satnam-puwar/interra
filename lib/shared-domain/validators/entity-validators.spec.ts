import { describe, it, expect } from 'vitest';
import { validateIds } from './entity-validators';
import { UUID } from '../value-objects';
import { NotFoundError } from '../../errors';

describe('validateIds', () => {
  describe('when ids are empty or undefined', () => {
    it('should return without error when ids is undefined', () => {
      expect(() => validateIds(undefined as any, [], 'Test')).not.toThrow();
    });

    it('should return without error when ids is empty array', () => {
      expect(() => validateIds([], [], 'Test')).not.toThrow();
    });
  });

  describe('when entities is null or undefined', () => {
    it('should throw NotFoundError when entities is null', () => {
      const ids = [new UUID('123e4567-e89b-12d3-a456-426614174000')];
      expect(() => validateIds(ids, null as any, 'Test')).toThrow(NotFoundError);
      expect(() => validateIds(ids, null as any, 'Test')).toThrow(
        'Test entities are required for validation',
      );
    });

    it('should throw NotFoundError when entities is undefined', () => {
      const ids = [new UUID('123e4567-e89b-12d3-a456-426614174000')];
      expect(() => validateIds(ids, undefined as any, 'Test')).toThrow(NotFoundError);
      expect(() => validateIds(ids, undefined as any, 'Test')).toThrow(
        'Test entities are required for validation',
      );
    });
  });

  describe('when ids and entities count mismatch', () => {
    it('should throw NotFoundError when more ids than entities', () => {
      const ids = [
        new UUID('123e4567-e89b-12d3-a456-426614174000'),
        new UUID('123e4567-e89b-12d3-a456-426614174001'),
      ];
      const entities = [{ id: '1' }];

      expect(() => validateIds(ids, entities, 'Role')).toThrow(NotFoundError);
      expect(() => validateIds(ids, entities, 'Role')).toThrow(
        'Mismatch between Role IDs count and entities count',
      );
    });

    it('should throw NotFoundError when fewer ids than entities', () => {
      const ids = [new UUID('123e4567-e89b-12d3-a456-426614174000')];
      const entities = [{ id: '1' }, { id: '2' }];

      expect(() => validateIds(ids, entities, 'Group')).toThrow(NotFoundError);
      expect(() => validateIds(ids, entities, 'Group')).toThrow(
        'Mismatch between Group IDs count and entities count',
      );
    });
  });

  describe('when some entities are null or missing', () => {
    it('should throw NotFoundError with single missing entity', () => {
      const ids = [new UUID('123e4567-e89b-12d3-a456-426614174000')];
      const entities = [null];

      expect(() => validateIds(ids, entities, 'Role')).toThrow(NotFoundError);
      expect(() => validateIds(ids, entities, 'Role')).toThrow(
        'Role not found: 123e4567-e89b-12d3-a456-426614174000',
      );
    });

    it('should throw NotFoundError with multiple missing entities', () => {
      const ids = [
        new UUID('123e4567-e89b-12d3-a456-426614174000'),
        new UUID('123e4567-e89b-12d3-a456-426614174001'),
        new UUID('123e4567-e89b-12d3-a456-426614174002'),
      ];
      const entities = [{ id: '1' }, null, null];

      expect(() => validateIds(ids, entities, 'User')).toThrow(NotFoundError);
      expect(() => validateIds(ids, entities, 'User')).toThrow(
        'User not found: 123e4567-e89b-12d3-a456-426614174001, 123e4567-e89b-12d3-a456-426614174002',
      );
    });

    it('should throw NotFoundError with mixed valid and missing entities', () => {
      const ids = [
        new UUID('123e4567-e89b-12d3-a456-426614174000'),
        new UUID('123e4567-e89b-12d3-a456-426614174001'),
      ];
      const entities = [{ id: '1' }, null];

      expect(() => validateIds(ids, entities, 'Permission')).toThrow(NotFoundError);
      expect(() => validateIds(ids, entities, 'Permission')).toThrow(
        'Permission not found: 123e4567-e89b-12d3-a456-426614174001',
      );
    });
  });

  describe('when all entities are valid', () => {
    it('should not throw error when all entities exist', () => {
      const ids = [
        new UUID('123e4567-e89b-12d3-a456-426614174000'),
        new UUID('123e4567-e89b-12d3-a456-426614174001'),
      ];
      const entities = [{ id: '1' }, { id: '2' }];

      expect(() => validateIds(ids, entities, 'Role')).not.toThrow();
    });

    it('should not throw error with single valid entity', () => {
      const ids = [new UUID('123e4567-e89b-12d3-a456-426614174000')];
      const entities = [{ id: '1' }];

      expect(() => validateIds(ids, entities, 'Group')).not.toThrow();
    });
  });

  describe('error message formatting', () => {
    it('should use correct entity type in error messages', () => {
      const ids = [new UUID('123e4567-e89b-12d3-a456-426614174000')];
      const entities = [null];

      expect(() => validateIds(ids, entities, 'CustomEntity')).toThrow(
        'CustomEntity not found: 123e4567-e89b-12d3-a456-426614174000',
      );
    });

    it('should format multiple missing IDs correctly', () => {
      const ids = [
        new UUID('123e4567-e89b-12d3-a456-426614174000'),
        new UUID('456e7890-e89b-12d3-a456-426614174001'),
        new UUID('789e0123-e89b-12d3-a456-426614174002'),
      ];
      const entities = [null, null, null];

      expect(() => validateIds(ids, entities, 'TestType')).toThrow(
        'TestType not found: 123e4567-e89b-12d3-a456-426614174000, 456e7890-e89b-12d3-a456-426614174001, 789e0123-e89b-12d3-a456-426614174002',
      );
    });
  });
});
