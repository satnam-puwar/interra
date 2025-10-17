import { describe, it, expect } from 'vitest';
import {
  getTenantIdFromRequest,
  describeResource,
  TENANT_ID_REGEX,
  defaultAuth,
  allowAnonymous,
} from './authz-config';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('TENANT_ID_REGEX', () => {
  it('should match valid tenant IDs', () => {
    expect(TENANT_ID_REGEX.test('tenant_1')).toBe(true);
    expect(TENANT_ID_REGEX.test('tenant-1')).toBe(true);
    expect(TENANT_ID_REGEX.test('A1_b2-C3')).toBe(true);
    expect(TENANT_ID_REGEX.test('a'.repeat(64))).toBe(true);
  });

  it('should not match invalid tenant IDs', () => {
    expect(TENANT_ID_REGEX.test('')).toBe(false);
    expect(TENANT_ID_REGEX.test('a'.repeat(65))).toBe(false);
    expect(TENANT_ID_REGEX.test('invalid!')).toBe(false);
    expect(TENANT_ID_REGEX.test('space id')).toBe(false);
  });
});

describe('getTenantIdFromRequest', () => {
  const validUuid = '123e4567-e89b-12d3-a456-426614174000';
  const mockUUID = new UUID(validUuid);

  it('should return UUID from valid x-tenant-id header', () => {
    const req: any = { headers: { 'x-tenant-id': validUuid } };
    expect(getTenantIdFromRequest(req)).toEqual(mockUUID);
  });

  it('should trim and accept valid x-tenant-id header', () => {
    const req: any = { headers: { 'x-tenant-id': `  ${validUuid}  ` } };
    expect(getTenantIdFromRequest(req)).toEqual(mockUUID);
  });

  it('should throw BadValueError for invalid tenant id format', () => {
    const req: any = { headers: { 'x-tenant-id': 'invalid!' } };
    expect(() => getTenantIdFromRequest(req)).toThrow(BadValueError);
  });

  it('should throw BadValueError for non-UUID tenant id', () => {
    const req: any = { headers: { 'x-tenant-id': 'not-a-uuid' } };
    expect(() => getTenantIdFromRequest(req)).toThrow(BadValueError);
  });

  it('should return tenantId from principal if header is missing', () => {
    const req: any = { headers: {}, principal: { tenantId: mockUUID } };
    expect(getTenantIdFromRequest(req)).toEqual(mockUUID);
  });

  it('should return undefined if no header and no principal', () => {
    const req: any = { headers: {} };
    expect(getTenantIdFromRequest(req)).toBeUndefined();
  });

  it('should accept first non-empty value when x-tenant-id is an array', () => {
    const otherUuid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const req: any = { headers: { 'x-tenant-id': [' ', otherUuid, 'ignored'] } };
    const result = getTenantIdFromRequest(req);
    expect(result).toBeInstanceOf(UUID);
    expect((result as UUID).attributes.value).toBe(otherUuid);
  });
});

describe('describeResource', () => {
  const validUuid = '123e4567-e89b-12d3-a456-426614174000';
  it('should describe resource with tenant and service', () => {
    const req: any = { headers: { 'x-tenant-id': validUuid } };
    const res = describeResource(req, 'thing', 'svc');
    expect(res).toEqual({ kind: 'thing', tenant: new UUID(validUuid), service: 'svc' });
  });

  it('should describe resource with tenant and no service', () => {
    const req: any = { headers: { 'x-tenant-id': validUuid } };
    const res = describeResource(req, 'thing');
    expect(res).toEqual({ kind: 'thing', tenant: new UUID(validUuid), service: undefined });
  });

  it('should describe resource with undefined tenant', () => {
    const req: any = { headers: {} };
    const res = describeResource(req, 'thing');
    expect(res).toEqual({ kind: 'thing', tenant: undefined, service: undefined });
  });
});

describe('defaultAuth and allowAnonymous', () => {
  it('should have allowAnonymous false in defaultAuth', () => {
    expect(defaultAuth.allowAnonymous).toBe(false);
  });
  it('should have allowAnonymous true in allowAnonymous', () => {
    expect(allowAnonymous.allowAnonymous).toBe(true);
  });
});
