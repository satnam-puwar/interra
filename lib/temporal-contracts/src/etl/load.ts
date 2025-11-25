/**
 * Load Activity - Ingest to ODS
 *
 * Implemented by: etl-svc
 * Task Queue: etl-task-queue
 *
 * Loads/ingests entities into the Operational Data Store (ODS)
 */

export const INGEST_ENTITIES_TO_ODS_ACTIVITY = 'etl.ingestEntitiesToODS';

export interface IngestEntitiesToODSConfig {
  entities: Array<{
    externalId: string;
    data: Record<string, unknown>;
  }>;
  integrationId: string;
  createdBy: string; // UUID string for audit
}

export interface IngestEntitiesToODSResult {
  storedCount: number;
  failed: number;
  storedEntityIds: string[];
  errors?: string[];
}
