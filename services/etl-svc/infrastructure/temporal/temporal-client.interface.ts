/**
 * Internal interface for Temporal client operations.
 * This is an infrastructure-level contract used only within the Temporal adapter.
 * Features should use IJobScheduler from domain/ports instead.
 */
export interface TemporalScheduleConfig {
  scheduleId: string;
  workflowId: string;
  workflowType: string;
  input: unknown;
  intervalSeconds?: number | undefined;
  cronSchedule?: string | undefined;
}

/**
 * Internal interface for interacting with Temporal workflow orchestration service.
 * This interface is an implementation detail of the Temporal adapter and should NOT
 * be used by domain or feature layers. Use IJobScheduler instead.
 */
export interface ITemporalClient {
  /**
   * Establish connection to the Temporal server
   */
  connect(): Promise<void>;

  /**
   * Create a new workflow schedule
   */
  createSchedule(config: TemporalScheduleConfig): Promise<void>;

  /**
   * Update an existing workflow schedule
   */
  updateSchedule(scheduleId: string, config: TemporalScheduleConfig): Promise<void>;

  /**
   * Pause a workflow schedule
   */
  pauseSchedule(scheduleId: string): Promise<void>;

  /**
   * Resume a paused workflow schedule
   */
  unpauseSchedule(scheduleId: string): Promise<void>;

  /**
   * Delete a workflow schedule
   */
  deleteSchedule(scheduleId: string): Promise<void>;

  /**
   * Start a workflow manually
   * @returns The run ID of the started workflow
   */
  startWorkflow(workflowId: string, workflowType: string, input: unknown): Promise<string>;

  /**
   * Check if the Temporal connection is healthy
   */
  isHealthy(): Promise<boolean>;

  /**
   * Close the connection to Temporal
   */
  close(): Promise<void>;
}
