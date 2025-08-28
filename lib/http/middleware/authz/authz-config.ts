import type { Resource } from '@intterra/authz';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyRequest } from 'fastify';
import type { IAuthConfig } from './fastify-authz.types';

/**
 * Tenant ID must be 1-64 characters, alphanumeric, underscore, or hyphen.
 */
export const TENANT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function getTenantIdFromRequest(req: FastifyRequest): UUID | undefined {
  // Node/Fastify lower-cases header keys:
  const raw = req.headers['x-tenant-id'];
  if (typeof raw === 'string' && raw.trim() !== '') {
    const tenantId = raw.trim();
    // validate the value
    if (!TENANT_ID_REGEX.test(tenantId)) {
      throw new BadValueError('Invalid x-tenant-id');
    }

    // Validate UUID format
    try {
      return new UUID(tenantId);
    } catch {
      throw new BadValueError('Invalid x-tenant-id: must be a valid UUID');
    }
  }

  // Pull from the current user if this header is not found (principal may be absent)
  return req.principal?.tenantId;
}

export function describeResource(req: FastifyRequest, kind: string, service?: string): Resource {
  // If getTenantId is not defined, return tenant as undefined
  const tenantId = getTenantIdFromRequest(req);
  return {
    kind,
    tenant: tenantId?.attributes.value,
    service,
  };
}

export const defaultAuth: IAuthConfig = {
  allowAnonymous: false,
};

export const allowAnonymous: IAuthConfig = {
  ...defaultAuth,
  allowAnonymous: true,
};
