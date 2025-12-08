export interface TemporalScheduleConfig {
  scheduleId: string;
  workflowId: string;
  workflowType: string;
  input: unknown;
  intervalSeconds?: number | undefined;
  cronSchedule?: string | undefined;
}

/**
 * Port for interacting with Temporal workflow orchestration service.
 * This allows use cases to manage workflows and schedules without
 * depending on the Temporal implementation details.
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
