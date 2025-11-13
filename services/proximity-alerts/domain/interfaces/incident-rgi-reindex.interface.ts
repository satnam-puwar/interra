import type { UUID } from '@intterra/shared-domain/value-objects';
export interface IIncidentRGIReindexService {
  rebuildRGIForIncident(incidentId: UUID): Promise<void>;
}
