import type { ScheduleConfig, ScheduleType } from '@domain/entities/integration-profile.entity';

export interface JobScheduleConfig {
  scheduleId: string;
  workflowId: string;
  workflowType: string;
  input: unknown;
  scheduleType: ScheduleType | undefined;
  scheduleConfig: ScheduleConfig | undefined;
}

export interface JobScheduleResult {
  scheduleId: string;
  workflowId: string;
  scheduleCreated: boolean;
}

/**
 * Port for managing job schedules.
 */
export interface IJobScheduler {
  /**
   * Establish connection to the job scheduler
   */
  connect(): Promise<void>;

  /**
   * Create a new job schedule.
   * Handles conversion from schedule config to the appropriate cron/interval format.
   */
  createSchedule(config: JobScheduleConfig): Promise<JobScheduleResult>;

  /**
   * Pause a job schedule
   */
  pauseSchedule(scheduleId: string): Promise<void>;

  /**
   * Resume a paused job schedule
   */
  unpauseSchedule(scheduleId: string): Promise<void>;

  /**
   * Delete a job schedule
   */
  deleteSchedule(scheduleId: string): Promise<void>;

  /**
   * Start a job manually (without schedule)
   * @returns The run ID of the started job
   */
  startJob(workflowId: string, workflowType: string, input: unknown): Promise<string>;

  /**
   * Check if the job scheduler is healthy
   */
  isHealthy(): Promise<boolean>;

  /**
   * Close the connection to the job scheduler
   */
  close(): Promise<void>;
}
