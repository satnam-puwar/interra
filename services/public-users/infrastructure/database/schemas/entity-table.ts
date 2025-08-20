import type { Generated } from 'kysely';

// EntityTable: Represents the base schema for database entities.
export interface EntityTable {
  id: Generated<string>; // Unique identifier for the entity, generated automatically.
  createdAt: Generated<Date>; // Timestamp indicating when the entity was created, generated automatically.
  updatedAt: Generated<Date>; // Timestamp indicating when the entity was last updated, generated automatically.
  createdBy: string; // UUID of the user who created this entity.
  updatedBy: string; // UUID of the user who last updated this entity.
}
