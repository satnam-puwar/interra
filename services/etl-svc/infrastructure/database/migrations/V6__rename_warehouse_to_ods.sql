-- V6__rename_warehouse_to_ods.sql
-- Rename warehouse schema to ods (Operational Data Store)
-- An ODS is a unified entity hub for receiving ETL-integrated entities
-- and notifying downstream services about new or updated data

-- Rename the schema
ALTER SCHEMA warehouse RENAME TO ods;

-- Update comments to reflect new purpose
COMMENT ON SCHEMA ods IS 'Operational Data Store - unified entity hub for ETL-integrated entities';
COMMENT ON TABLE ods.entities IS 'Operational Data Store entities table - stores all ingested entities from integrations before syncing to target services';

-- Note: Indexes and constraints automatically follow the table when schema is renamed
