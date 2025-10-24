/**
 * Type definitions for Kysely query results and database operations
 * Provides proper typing for database query results and operations
 */

import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database';

/**
 * Type-safe database client
 */
export type DatabaseClient = Kysely<ProximityDatabase>;

/**
 * Query result types that handle both snake_case and camelCase field names
 * This is useful when using CamelCasePlugin or similar transformations
 */
export type QueryResultWithCamelCase<T> = T & {
  // Common camelCase transformations
  createdAt?: T extends { created_at: infer U } ? U : never;
  updatedAt?: T extends { updated_at: infer U } ? U : never;
  incidentId?: T extends { incident_id: infer U } ? U : never;
  userId?: T extends { user_id: infer U } ? U : never;
  loiId?: T extends { loi_id: infer U } ? U : never;
  tenantId?: T extends { tenant_id: infer U } ? U : never;
  radiusMeters?: T extends { radius_meters: infer U } ? U : never;
  distanceMeters?: T extends { distance_meters: infer U } ? U : never;
  incidentCreationTimestamp?: T extends { incident_creation_timestamp: infer U } ? U : never;
  lastNotifiedAt?: T extends { last_notified_at: infer U } ? U : never;
  notificationCount?: T extends { notification_count: infer U } ? U : never;
  isInside?: T extends { is_inside: infer U } ? U : never;
  enteredAt?: T extends { entered_at: infer U } ? U : never;
};

/**
 * Helper type to extract field values from query results
 * Handles both snake_case and camelCase field names
 */
export type ExtractFieldValue<T, K extends string> =
  T extends Record<K, infer V>
    ? V
    : T extends Record<`${K}_${string}`, infer V>
      ? V
      : T extends Record<`${K}${string}`, infer V>
        ? V
        : never;

/**
 * Type-safe query result mapper
 * Maps database results to domain objects with proper field handling
 */
export class QueryResultMapper {
  /**
   * Extract a field value from a query result, handling both snake_case and camelCase
   */
  static extractField<T extends Record<string, unknown>, K extends string>(
    result: T,
    fieldName: K,
  ): ExtractFieldValue<T, K> | undefined {
    // Try camelCase first, then snake_case
    const camelCaseKey = this.toCamelCase(fieldName);
    const snakeCaseKey = this.toSnakeCase(fieldName);

    if (camelCaseKey in result) {
      return result[camelCaseKey] as ExtractFieldValue<T, K>;
    }
    if (snakeCaseKey in result) {
      return result[snakeCaseKey] as ExtractFieldValue<T, K>;
    }

    return undefined;
  }

  /**
   * Convert snake_case to camelCase
   */
  private static toCamelCase(str: string): string {
    return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  }

  /**
   * Convert camelCase to snake_case
   */
  private static toSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
  }
}

/**
 * Database operation result types
 */
export interface DatabaseOperationResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: Error;
  affectedRows?: number;
}

/**
 * Transaction context type
 */
export interface TransactionContext {
  execute<T>(callback: (trx: DatabaseClient) => Promise<T>): Promise<T>;
}
