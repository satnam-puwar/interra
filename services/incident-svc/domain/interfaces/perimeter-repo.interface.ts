import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Perimeter } from '@domain/entities';

export interface IPerimeterRepository {
  save(perimeter: Perimeter): Promise<Perimeter>;
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<Perimeter[]>;
}
