import { describe, it, expect } from 'vitest';
import { validatePagination, validateUUIDs, type PaginationQuery } from './utils';

describe('validatePagination', () => {
  it('should not modify valid pagination values', () => {
    const pagination: PaginationQuery = { page: 5, limit: 20 };
    validatePagination(pagination);
    expect(pagination.page).toBe(5);
    expect(pagination.limit).toBe(20);
  });

  it('should handle undefined pagination', () => {
    expect(() => validatePagination(undefined)).not.toThrow();
  });

  it('should handle empty pagination object', () => {
    const pagination: PaginationQuery = {};
    validatePagination(pagination);
    expect(pagination.page).toBeUndefined();
    expect(pagination.limit).toBeUndefined();
  });

  it('should set page to 1 when less than 1', () => {
    const pagination: PaginationQuery = { page: 0 };
    validatePagination(pagination);
    expect(pagination.page).toBe(1);
  });

  it('should set page to 1 when negative', () => {
    const pagination: PaginationQuery = { page: -5 };
    validatePagination(pagination);
    expect(pagination.page).toBe(1);
  });

  it('should set limit to 20 when less than 1', () => {
    const pagination: PaginationQuery = { limit: 0 };
    validatePagination(pagination);
    expect(pagination.limit).toBe(20);
  });

  it('should set limit to 20 when negative', () => {
    const pagination: PaginationQuery = { limit: -10 };
    validatePagination(pagination);
    expect(pagination.limit).toBe(20);
  });

  it('should cap limit at 100 when greater than 100', () => {
    const pagination: PaginationQuery = { limit: 500 };
    validatePagination(pagination);
    expect(pagination.limit).toBe(100);
  });

  it('should allow limit of exactly 100', () => {
    const pagination: PaginationQuery = { limit: 100 };
    validatePagination(pagination);
    expect(pagination.limit).toBe(100);
  });

  it('should handle both page and limit needing correction', () => {
    const pagination: PaginationQuery = { page: -1, limit: 200 };
    validatePagination(pagination);
    expect(pagination.page).toBe(1);
    expect(pagination.limit).toBe(100);
  });

  it('should allow valid boundary values', () => {
    const pagination: PaginationQuery = { page: 1, limit: 1 };
    validatePagination(pagination);
    expect(pagination.page).toBe(1);
    expect(pagination.limit).toBe(1);
  });

  it('should only define page if provided', () => {
    const pagination: PaginationQuery = { page: 5 };
    validatePagination(pagination);
    expect(pagination.page).toBe(5);
    expect(pagination.limit).toBeUndefined();
  });

  it('should only define limit if provided', () => {
    const pagination: PaginationQuery = { limit: 50 };
    validatePagination(pagination);
    expect(pagination.page).toBeUndefined();
    expect(pagination.limit).toBe(50);
  });
});

describe('validateUUIDs', () => {
  it('should not throw for valid UUIDs', () => {
    const validIds = ['550e8400-e29b-41d4-a716-446655440000', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'];
    expect(() => validateUUIDs(validIds, 'user')).not.toThrow();
  });

  it('should not throw for empty array', () => {
    expect(() => validateUUIDs([], 'user')).not.toThrow();
  });

  it('should throw error for invalid UUID', () => {
    const invalidIds = ['not-a-uuid'];
    expect(() => validateUUIDs(invalidIds, 'user')).toThrow('Invalid user IDs: not-a-uuid');
  });

  it('should throw error for multiple invalid UUIDs', () => {
    const invalidIds = ['invalid-1', 'invalid-2', 'invalid-3'];
    expect(() => validateUUIDs(invalidIds, 'tenant')).toThrow('Invalid tenant IDs: invalid-1, invalid-2, invalid-3');
  });

  it('should throw error when mixed with valid UUIDs', () => {
    const mixedIds = [
      '550e8400-e29b-41d4-a716-446655440000',
      'not-valid',
      '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
      'also-invalid',
    ];
    expect(() => validateUUIDs(mixedIds, 'incident')).toThrow('Invalid incident IDs: not-valid, also-invalid');
  });

  it('should include entity name in error message', () => {
    const invalidIds = ['bad-id'];
    expect(() => validateUUIDs(invalidIds, 'attachment')).toThrow('Invalid attachment IDs: bad-id');
  });

  it('should handle empty string as invalid UUID', () => {
    const invalidIds = [''];
    expect(() => validateUUIDs(invalidIds, 'user')).toThrow('Invalid user IDs: ');
  });

  it('should handle null-like strings as invalid', () => {
    const invalidIds = ['null', 'undefined'];
    expect(() => validateUUIDs(invalidIds, 'resource')).toThrow('Invalid resource IDs: null, undefined');
  });

  it('should validate UUIDs with different versions', () => {
    const validIds = [
      '00000000-0000-0000-0000-000000000000', // Nil UUID
      '550e8400-e29b-41d4-a716-446655440000', // v4
      '6ba7b810-9dad-11d1-80b4-00c04fd430c8', // v1
    ];
    expect(() => validateUUIDs(validIds, 'entity')).not.toThrow();
  });

  it('should reject UUIDs with incorrect format', () => {
    const invalidIds = [
      '550e8400-e29b-41d4-a716-44665544000', // Too short
      '550e8400-e29b-41d4-a716-4466554400000', // Too long
      '550e8400e29b41d4a716446655440000', // Missing dashes
    ];
    expect(() => validateUUIDs(invalidIds, 'item')).toThrow();
  });
});
