import type { UUID } from '@intterra/shared-domain/value-objects';
import type { FieldMapping } from '../entities/field-mapping.entity';

export interface IFieldMappingRepository {
  save(entity: FieldMapping): Promise<FieldMapping>;
  findById(id: UUID): Promise<FieldMapping | null>;
  findByIntegrationProfileId(profileId: UUID): Promise<FieldMapping[]>;
  delete(id: UUID, userId: UUID): Promise<void>;
  deleteByIntegrationProfileId(profileId: UUID, userId: UUID): Promise<void>;
}
