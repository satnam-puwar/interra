import type { UUID } from '@intterra/shared-domain/value-objects';
import type { WildfireMetadata } from '@domain/entities';

export interface IWildfireMetadataRepository {
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<WildfireMetadata | null>;
}
