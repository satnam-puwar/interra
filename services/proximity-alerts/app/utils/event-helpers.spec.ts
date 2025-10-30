import { describe, it, expect } from 'vitest';
import { extractEventDataValue, createUUIDFromEventData } from './event-helpers';

describe('event-helpers', () => {
  it('extractEventDataValue handles string input', () => {
    expect(extractEventDataValue('abc')).toBe('abc');
  });

  it('extractEventDataValue handles attribute object', () => {
    expect(extractEventDataValue({ attributes: { value: 'xyz' } })).toBe('xyz');
  });

  it('extractEventDataValue returns empty string on unexpected shapes', () => {
    // @ts-expect-error intentional wrong type
    expect(extractEventDataValue(123)).toBe('');
  });

  it('createUUIDFromEventData returns UUID for valid values', () => {
    const uuidStr = '00000000-0000-4000-8000-000000000000';
    const u1 = createUUIDFromEventData(uuidStr);
    const u2 = createUUIDFromEventData({ attributes: { value: uuidStr } });
    expect(u1).not.toBeNull();
    expect(u2).not.toBeNull();
  });

  it('createUUIDFromEventData returns null for invalid values', () => {
    expect(createUUIDFromEventData('not-a-uuid')).toBeNull();
    // @ts-expect-error intentional wrong type
    expect(createUUIDFromEventData(123)).toBeNull();
  });
});
