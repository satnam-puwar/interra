import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type WorkflowStatus = 'active' | 'paused' | 'completed' | 'failed';
export type WorkflowType = 'built-in-integration' | 'configurable-integration' | 'scheduled-import';

export interface WorkflowConfigAttributes {
  integrationProfileId: UUID;
  name: string;
  description?: string | null;
  type: WorkflowType;
  status: WorkflowStatus;
  temporalWorkflowId?: string | null;
  scheduleId?: string | null;
  config: Record<string, unknown>;
  lastRunAt?: Date | null;
  nextRunAt?: Date | null;
}

export class WorkflowConfig extends Entity<WorkflowConfigAttributes> {
  static create(attributes: WorkflowConfigAttributes, entityMetadata: EntityMetadata): WorkflowConfig {
    return new WorkflowConfig(attributes, entityMetadata);
  }

  pause(userId: UUID): void {
    this.attributes.status = 'paused';
    this.touch(userId);
  }

  activate(userId: UUID): void {
    this.attributes.status = 'active';
    this.touch(userId);
  }

  markCompleted(userId: UUID): void {
    this.attributes.status = 'completed';
    this.attributes.lastRunAt = new Date();
    this.touch(userId);
  }

  markFailed(userId: UUID): void {
    this.attributes.status = 'failed';
    this.attributes.lastRunAt = new Date();
    this.touch(userId);
  }

  updateConfig(config: Record<string, unknown>, userId: UUID): void {
    this.attributes.config = config;
    this.touch(userId);
  }

  setTemporalWorkflowId(workflowId: string, userId: UUID): void {
    this.attributes.temporalWorkflowId = workflowId;
    this.touch(userId);
  }

  setScheduleId(scheduleId: string, userId: UUID): void {
    this.attributes.scheduleId = scheduleId;
    this.touch(userId);
  }
}
