import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthConfig } from './fastify-authz.types';

/**
 * Tenant ID must be 1-64 characters, alphanumeric, underscore, or hyphen.
 */
export const TENANT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export const defaultAuth: IAuthConfig = {
  allowAnonymous: false,
  getTenantId(req) {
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

    // pull from the current user if this header is not found
    return req.principal.tenantId;
  },

  resourceBase(req) {
    // If getTenantId is not defined, return dom as undefined
    const tenantId = typeof this.getTenantId === 'function' ? this.getTenantId(req) : undefined;
    return { dom: tenantId };
  },
};

export const allowAnonymous: IAuthConfig = {
  ...defaultAuth,
  allowAnonymous: true,
};
