import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Perimeter } from '@domain/entities';

export interface IPerimeterRepository {
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<Perimeter[]>;
}
