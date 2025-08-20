import { UUID } from '@intterra/shared-domain/value-objects';

export interface PaginationQuery {
  page?: number;
  limit?: number;
}

export function validatePagination(pagination?: PaginationQuery): void {
  if (!pagination) return;

  if (pagination.page !== undefined && pagination.page < 1) {
    pagination.page = 1;
  }

  if (pagination.limit !== undefined && pagination.limit < 1) {
    pagination.limit = 20;
  }

  if (pagination.limit !== undefined && pagination.limit > 100) {
    pagination.limit = 100; // Max limit for performance
  }
}

export function validateUUIDs(ids: string[], entityName: string): void {
  const invalidIds = ids.filter(id => {
    try {
      new UUID(id);
      return false;
    } catch {
      return true;
    }
  });

  if (invalidIds.length > 0) {
    throw new Error(`Invalid ${entityName} IDs: ${invalidIds.join(', ')}`);
  }
}
