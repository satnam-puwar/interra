import { Client, Connection } from '@temporalio/client';
import type { BaseLogger } from 'pino';
import type { ServiceConfig } from '@src/config';

export interface ScheduleConfig {
  scheduleId: string;
  workflowId: string;
  workflowType: string;
  input: unknown;
  intervalSeconds?: number | undefined;
  cronSchedule?: string | undefined;
}

export class TemporalClientService {
  private client: Client | null = null;
  private connection: Connection | null = null;

  constructor(
    private readonly config: ServiceConfig,
    private readonly logger: BaseLogger,
  ) {}

  async connect(): Promise<void> {
    if (this.client) {
      return;
    }

    this.logger.info('Connecting to Temporal server...', { address: this.config.temporal.address });

    this.connection = await Connection.connect({
      address: this.config.temporal.address,
    });

    this.client = new Client({
      connection: this.connection,
      namespace: this.config.temporal.namespace,
    });

    this.logger.info('Connected to Temporal server', {
      namespace: this.config.temporal.namespace,
    });
  }

  async createSchedule(config: ScheduleConfig): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    const scheduleHandle = this.client.schedule;

    // For now, only support interval-based schedules
    if (config.intervalSeconds == null || config.intervalSeconds === 0) {
      throw new Error('Only interval-based schedules are currently supported');
    }

    this.logger.info('Creating Temporal schedule', {
      scheduleId: config.scheduleId,
      workflowId: config.workflowId,
      workflowType: config.workflowType,
      intervalSeconds: config.intervalSeconds,
    });

    await scheduleHandle.create({
      scheduleId: config.scheduleId,
      spec: {
        intervals: [
          {
            every: config.intervalSeconds * 1000, // Convert seconds to milliseconds
            offset: 0,
          },
        ],
      },
      action: {
        type: 'startWorkflow',
        workflowType: config.workflowType,
        workflowId: config.workflowId,
        taskQueue: this.config.temporal.taskQueue,
        args: [config.input],
      },
    });

    this.logger.info('Temporal schedule created', {
      scheduleId: config.scheduleId,
      workflowId: config.workflowId,
    });
  }

  async updateSchedule(scheduleId: string, config: ScheduleConfig): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    if (config.intervalSeconds == null || config.intervalSeconds === 0) {
      throw new Error('Only interval-based schedules are currently supported');
    }

    // Get the schedule handle
    const handle = this.client.schedule.getHandle(scheduleId);

    // Update the schedule
    await handle.update(schedule => {
      schedule.spec.intervals = [
        {
          every: config.intervalSeconds! * 1000,
          offset: 0,
        },
      ];
      schedule.spec.calendars = [];

      // Update workflow action
      schedule.action = {
        type: 'startWorkflow',
        workflowType: config.workflowType,
        workflowId: config.workflowId,
        taskQueue: this.config.temporal.taskQueue,
        args: [config.input],
      };

      return schedule;
    });

    this.logger.info('Temporal schedule updated', {
      scheduleId,
      workflowId: config.workflowId,
    });
  }

  async pauseSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    const handle = this.client.schedule.getHandle(scheduleId);
    await handle.pause();

    this.logger.info('Temporal schedule paused', { scheduleId });
  }

  async unpauseSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    const handle = this.client.schedule.getHandle(scheduleId);
    await handle.unpause();

    this.logger.info('Temporal schedule unpaused', { scheduleId });
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    const handle = this.client.schedule.getHandle(scheduleId);
    await handle.delete();

    this.logger.info('Temporal schedule deleted', { scheduleId });
  }

  async startWorkflow(workflowId: string, workflowType: string, input: unknown): Promise<string> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    this.logger.info('Starting workflow manually', {
      workflowId,
      workflowType,
    });

    const handle = await this.client.workflow.start(workflowType, {
      workflowId,
      taskQueue: this.config.temporal.taskQueue,
      args: [input],
    });

    this.logger.info('Workflow started', {
      workflowId,
      runId: handle.firstExecutionRunId,
    });

    return handle.firstExecutionRunId;
  }

  async close(): Promise<void> {
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
      this.client = null;
      this.logger.info('Temporal client connection closed');
    }
  }
}
