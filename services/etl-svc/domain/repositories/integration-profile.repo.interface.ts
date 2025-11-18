import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IntegrationProfile } from '../entities/integration-profile.entity';

export interface IntegrationProfileSearchCriteria {
  page?: number;
  limit?: number;
  type?: string;
  isActive?: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface IIntegrationProfileRepository {
  save(entity: IntegrationProfile): Promise<IntegrationProfile>;
  findById(id: UUID, tenantId: UUID): Promise<IntegrationProfile | null>;
  findMany(
    criteria: IntegrationProfileSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedResult<IntegrationProfile>>;
  delete(id: UUID, tenantId: UUID, userId: UUID): Promise<void>;
}
