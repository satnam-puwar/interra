import type { UUID } from '@intterra/shared-domain/value-objects';
import type { WildfireMetadata } from '@domain/entities';

export interface IWildfireMetadataRepository {
  save(wildfireMetadata: WildfireMetadata): Promise<WildfireMetadata>;
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<WildfireMetadata | null>;
}
