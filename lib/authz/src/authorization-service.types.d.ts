import type {UUID} from "@intterra/shared-domain/value-objects";

export type Principal = {
  authenticated: boolean;
  userId: UUID;
  tenantId: UUID;
};

export type AuthorizationGranularity = 'coarse' | 'fine';

/**
 * Resource represents an object to be protected by authorization.
 *
 * The index signature [k: string]: unknown allows arbitrary extra properties for flexibility,
 * but this weakens type safety. Prefer using discriminated unions for known resource "kind" values,
 * or make Resource generic (e.g., Resource<T = Record<string, unknown>>) so callers can supply the exact shape
 * for extra properties. Avoid using the index signature for sensitive or critical fields.
 */
export type Resource = {
  kind: string;
  id?: string;
  dom?: UUID | undefined;
  ownerId?: string;
  [k: string]: unknown;
};

export interface IAuthorizationService {
  can(principal: Principal, act: string, obj: Resource, level?: AuthorizationGranularity): Promise<boolean>;
  enforceOrThrow(principal: Principal, act: string, obj: Resource, level?: AuthorizationGranularity): Promise<void>;
}
