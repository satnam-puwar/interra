-- V4__add_missing_columns.sql
-- Add destination_service column and workflow tracking columns that are missing

-- Add destination_service column (if not exists)
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'etl' 
        AND table_name = 'integration_profiles' 
        AND column_name = 'destination_service'
    ) THEN
        -- Add the new column
        ALTER TABLE etl.integration_profiles 
            ADD COLUMN destination_service VARCHAR(50);
        
        -- Migrate data from destination to destination_service
        UPDATE etl.integration_profiles 
        SET destination_service = CASE
            WHEN destination = 'incident' THEN 'incident'
            WHEN destination = 'map_object' THEN 'cad'
            WHEN destination = 'fire_hydrant' THEN 'cad'
            WHEN destination = 'building_perimeter' THEN 'cad'
            ELSE destination
        END
        WHERE destination IS NOT NULL;
        
        -- Drop the old destination column
        ALTER TABLE etl.integration_profiles DROP COLUMN destination;
    END IF;
END $$;

-- Add workflow tracking columns if they don't exist
DO $$
BEGIN
    -- temporal_workflow_id
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'etl' 
        AND table_name = 'integration_profiles' 
        AND column_name = 'temporal_workflow_id'
    ) THEN
        ALTER TABLE etl.integration_profiles 
            ADD COLUMN temporal_workflow_id VARCHAR(255);
    END IF;

    -- temporal_schedule_id
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'etl' 
        AND table_name = 'integration_profiles' 
        AND column_name = 'temporal_schedule_id'
    ) THEN
        ALTER TABLE etl.integration_profiles 
            ADD COLUMN temporal_schedule_id VARCHAR(255);
    END IF;

    -- workflow_status
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'etl' 
        AND table_name = 'integration_profiles' 
        AND column_name = 'workflow_status'
    ) THEN
        ALTER TABLE etl.integration_profiles 
            ADD COLUMN workflow_status VARCHAR(20);
        
        -- Add check constraint
        ALTER TABLE etl.integration_profiles 
            ADD CONSTRAINT chk_workflow_status 
            CHECK (workflow_status IS NULL OR workflow_status IN ('active', 'paused', 'failed'));
    END IF;

    -- last_run_at
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'etl' 
        AND table_name = 'integration_profiles' 
        AND column_name = 'last_run_at'
    ) THEN
        ALTER TABLE etl.integration_profiles 
            ADD COLUMN last_run_at TIMESTAMPTZ;
    END IF;

    -- next_run_at
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'etl' 
        AND table_name = 'integration_profiles' 
        AND column_name = 'next_run_at'
    ) THEN
        ALTER TABLE etl.integration_profiles 
            ADD COLUMN next_run_at TIMESTAMPTZ;
    END IF;
END $$;

-- Drop old check constraint if it exists
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage 
        WHERE table_schema = 'etl' 
        AND table_name = 'integration_profiles' 
        AND constraint_name = 'chk_configurable_destination'
    ) THEN
        ALTER TABLE etl.integration_profiles DROP CONSTRAINT chk_configurable_destination;
    END IF;
END $$;

-- Add comment
COMMENT ON COLUMN etl.integration_profiles.destination_service IS 
  'Target service to receive synced entities. Options: attachment, cad, incident';
