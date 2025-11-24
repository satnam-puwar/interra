-- Fix ODS entities unique constraint for ON CONFLICT support
-- The partial index doesn't work with Kysely's ON CONFLICT, so we add a regular unique constraint

-- Add a regular unique constraint that ON CONFLICT can reference
ALTER TABLE "ods"."entities"
ADD CONSTRAINT uq_ods_entities_integration_external_id
UNIQUE (integration_id, external_id);

-- The partial index (idx_ods_entities_integration_external_id_unique) still exists
-- and will be used for queries with WHERE is_deleted = FALSE
-- The new constraint will be used for ON CONFLICT operations

