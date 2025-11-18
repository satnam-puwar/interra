import type { UUID } from '@intterra/shared-domain/value-objects';
import type { TransformationEntity } from '../entities/transformation.entity';

export interface ITransformationRepository {
  save(entity: TransformationEntity): Promise<TransformationEntity>;
  findById(id: UUID): Promise<TransformationEntity | null>;
  findByFieldMappingId(fieldMappingId: UUID): Promise<TransformationEntity[]>;
  delete(id: UUID, userId: UUID): Promise<void>;
  deleteByFieldMappingId(fieldMappingId: UUID, userId: UUID): Promise<void>;
}
