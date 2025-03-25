import { describe, it, expect } from 'vitest';
import { UUID } from './uuid';

describe('UUID', () => {
  const validUuidString = '123e4567-e89b-12d3-a456-426614174000';

  describe('constructor', () => {
    it('should create a new UUID with a valid UUID string', () => {
      const uuid = new UUID(validUuidString);
      expect(uuid.attributes.value).toBe(validUuidString);
    });

    it('should create a new uuid if constructor is empty', () => {
      const uuid = new UUID();
      expect(uuid.attributes.value).toBeDefined();
    });

    it('should throw an error for invalid UUID format', () => {
      expect(() => new UUID('invalid-uuid')).toThrow();
      expect(() => new UUID('123e4567-e89b-12d3-a456-42661417400')).toThrow(); // Too short
      expect(() => new UUID('123e4567-e89b-12d3-a456-4266141740000')).toThrow(); // Too long
      expect(() => new UUID('123e4567-e89b-12d3-a456-42661417400g')).toThrow(); // Invalid character
    });
  });
});
