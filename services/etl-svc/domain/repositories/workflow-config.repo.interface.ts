import type { UUID } from '@intterra/shared-domain/value-objects';
import type { WorkflowConfig, WorkflowStatus, WorkflowType } from '../entities/workflow-config.entity';

export interface WorkflowSearchCriteria {
  page?: number | undefined;
  limit?: number | undefined;
  status?: WorkflowStatus | undefined;
  type?: WorkflowType | undefined;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface IWorkflowConfigRepository {
  save(entity: WorkflowConfig): Promise<WorkflowConfig>;
  findById(id: UUID): Promise<WorkflowConfig | null>;
  findByIntegrationProfileId(profileId: UUID): Promise<WorkflowConfig[]>;
  findMany(criteria: WorkflowSearchCriteria, tenantId: UUID): Promise<PaginatedResult<WorkflowConfig>>;
  findByTemporalWorkflowId(temporalWorkflowId: string): Promise<WorkflowConfig | null>;
}
