-- V1__init.sql: Initial schema for ETL service (no attachments)

CREATE SCHEMA IF NOT EXISTS etl;
CREATE SCHEMA IF NOT EXISTS warehouse;

-- Workflow configs
CREATE TABLE etl.workflow_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    type VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    temporal_workflow_id VARCHAR(255),
    schedule_id VARCHAR(255),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_run_at TIMESTAMPTZ,
    next_run_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_workflow_configs_tenant_name UNIQUE (tenant_id, name),
    CONSTRAINT chk_workflow_type CHECK (type IN ('built-in-integration', 'configurable-integration', 'scheduled-import'))
);

-- Warehouse incidents
CREATE TABLE warehouse.incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    external_id VARCHAR(255) NOT NULL,
    external_source VARCHAR(100) NOT NULL,
    incident_number VARCHAR(100) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL,
    location_address TEXT,
    location_latitude DOUBLE PRECISION,
    location_longitude DOUBLE PRECISION,
    occurred_at TIMESTAMPTZ NOT NULL,
    raw_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    synced_to_incident_svc BOOLEAN NOT NULL DEFAULT FALSE,
    synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_warehouse_incidents_external UNIQUE (tenant_id, external_source, external_id)
);

-- Sync log (only for incidents)
CREATE TABLE warehouse.sync_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(50) NOT NULL CHECK (entity_type = 'incident'),
    entity_id UUID NOT NULL,
    target_service VARCHAR(50) NOT NULL,
    sync_status VARCHAR(50) NOT NULL DEFAULT 'pending',
    error_message TEXT,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_workflow_configs_tenant_id ON etl.workflow_configs(tenant_id);
CREATE INDEX idx_workflow_configs_type ON etl.workflow_configs(type);
CREATE INDEX idx_workflow_configs_status ON etl.workflow_configs(status);
CREATE INDEX idx_workflow_configs_next_run_at ON etl.workflow_configs(next_run_at);
CREATE INDEX idx_warehouse_incidents_tenant_id ON warehouse.incidents(tenant_id);
CREATE INDEX idx_warehouse_incidents_external_source ON warehouse.incidents(external_source);
CREATE INDEX idx_warehouse_incidents_external_id ON warehouse.incidents(external_id);
CREATE INDEX idx_warehouse_incidents_synced ON warehouse.incidents(synced_to_incident_svc);
CREATE INDEX idx_warehouse_incidents_created_at ON warehouse.incidents(created_at);
