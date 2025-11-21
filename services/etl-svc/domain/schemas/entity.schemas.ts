/**
 * Entity Data Schemas
 *
 * TypeBox schemas for ODS entity data structures stored in the database.
 * These schemas are used for validation at the repository level.
 */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

// ===== Raw Entity Schema =====

/**
 * Raw entity schema - flexible structure from external sources.
 * We store data as-is without enforcing specific entity type schemas.
 */
export const rawEntitySchema = Type.Record(Type.String(), Type.Unknown());

export type RawEntity = Static<typeof rawEntitySchema>;

// ===== Transformed Entity Schema =====

/**
 * Transformed entity schema - data after applying mappings/transformations.
 * Also flexible to accommodate various entity structures.
 */
export const transformedEntitySchema = Type.Record(Type.String(), Type.Unknown());

export type TransformedEntity = Static<typeof transformedEntitySchema>;
