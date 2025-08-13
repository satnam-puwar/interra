import { describe, it, expect } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('UUID Validation Test', () => {
  it('should accept valid UUID v4', () => {
    const validUuid = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
    expect(() => new UUID(validUuid)).not.toThrow();

    const uuid = new UUID(validUuid);
    expect(uuid.attributes.value).toBe(validUuid);
  });

  it('should throw error for invalid UUID format', () => {
    const invalidUuid = 'not-a-valid-uuid';
    expect(() => new UUID(invalidUuid)).toThrow();
  });

  it('should generate valid UUID when no parameter provided', () => {
    const uuid = new UUID();
    // Check that it follows UUID v4 pattern
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(uuidPattern.test(uuid.attributes.value)).toBe(true);
  });
});
