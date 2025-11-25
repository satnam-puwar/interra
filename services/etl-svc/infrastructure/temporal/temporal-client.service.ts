import { Client, Connection } from '@temporalio/client';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type { BaseLogger } from 'pino';
import type { ServiceConfig } from '@src/config';
import type { ITemporalClient, ScheduleConfig } from '@domain/ports';

export class TemporalClientService implements ITemporalClient {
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

    try {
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
    } catch (error) {
      this.logger.error('Failed to connect to Temporal server', {
        address: this.config.temporal.address,
        namespace: this.config.temporal.namespace,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      // Clean up any partially-created connection
      if (this.connection) {
        try {
          await this.connection.close();
        } catch (closeError) {
          this.logger.error('Error closing connection during cleanup', {
            error: closeError instanceof Error ? closeError.message : String(closeError),
          });
        }
      }

      this.connection = null;
      this.client = null;

      throw new Error(
        `Failed to connect to Temporal server at ${this.config.temporal.address}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async createSchedule(config: ScheduleConfig): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    const scheduleHandle = this.client.schedule;

    // For now, only support interval-based schedules
<<<<<<< HEAD
    if (
      config.intervalSeconds == null ||
      typeof config.intervalSeconds !== 'number' ||
      !Number.isFinite(config.intervalSeconds) ||
      config.intervalSeconds <= 0
    ) {
=======
    if (config.intervalSeconds == null || config.intervalSeconds <= 0) {
>>>>>>> f06e93e8a61d6b248d1399b0d6e1f6cd76f76039
      throw new Error('Only interval-based schedules are currently supported');
    }

    this.logger.info('Creating Temporal schedule', {
      scheduleId: config.scheduleId,
      workflowId: config.workflowId,
      workflowType: config.workflowType,
      intervalSeconds: config.intervalSeconds,
    });

    try {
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
          taskQueue: TASK_QUEUES.etl,
          args: [config.input],
        },
      });

      this.logger.info('Temporal schedule created', {
        scheduleId: config.scheduleId,
        workflowId: config.workflowId,
      });
    } catch (error) {
      this.logger.error('Failed to create Temporal schedule', {
        scheduleId: config.scheduleId,
        workflowId: config.workflowId,
        workflowType: config.workflowType,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error(
        `Failed to create schedule ${config.scheduleId} for workflow ${config.workflowType} (workflowId: ${config.workflowId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async updateSchedule(scheduleId: string, config: ScheduleConfig): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    if (
      config.intervalSeconds == null ||
      typeof config.intervalSeconds !== 'number' ||
      !Number.isFinite(config.intervalSeconds) ||
      config.intervalSeconds <= 0
    ) {
      throw new Error('Only interval-based schedules are currently supported');
    }

    try {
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
          taskQueue: TASK_QUEUES.etl,
          args: [config.input],
        };

        return schedule;
      });

      this.logger.info('Temporal schedule updated', {
        scheduleId,
        workflowId: config.workflowId,
      });
    } catch (error) {
      this.logger.error('Failed to update Temporal schedule', {
        scheduleId,
        workflowId: config.workflowId,
        workflowType: config.workflowType,
        intervalSeconds: config.intervalSeconds,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error(
        `Failed to update schedule ${scheduleId} for workflow ${config.workflowType} (workflowId: ${config.workflowId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async pauseSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    try {
      const handle = this.client.schedule.getHandle(scheduleId);
      await handle.pause();

      this.logger.info('Temporal schedule paused', { scheduleId });
    } catch (error) {
      this.logger.error('Failed to pause Temporal schedule', {
        scheduleId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error(
        `Failed to pause schedule ${scheduleId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async unpauseSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    try {
      const handle = this.client.schedule.getHandle(scheduleId);
      await handle.unpause();

      this.logger.info('Temporal schedule unpaused', { scheduleId });
    } catch (error) {
      this.logger.error('Failed to unpause Temporal schedule', {
        scheduleId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error(
        `Failed to unpause schedule ${scheduleId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    try {
      const handle = this.client.schedule.getHandle(scheduleId);
      await handle.delete();

      this.logger.info('Temporal schedule deleted', { scheduleId });
    } catch (error) {
      this.logger.error('Failed to delete Temporal schedule', {
        scheduleId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error(
        `Failed to delete schedule ${scheduleId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async startWorkflow(workflowId: string, workflowType: string, input: unknown): Promise<string> {
    if (!this.client) {
      throw new Error('Temporal client not connected. Call connect() first.');
    }

    this.logger.info('Starting workflow manually', {
      workflowId,
      workflowType,
    });

    try {
      const handle = await this.client.workflow.start(workflowType, {
        workflowId,
        taskQueue: TASK_QUEUES.etl,
        args: [input],
      });

      this.logger.info('Workflow started', {
        workflowId,
        runId: handle.firstExecutionRunId,
      });

      return handle.firstExecutionRunId;
    } catch (error) {
      this.logger.error('Failed to start workflow', {
        workflowId,
        workflowType,
        taskQueue: TASK_QUEUES.etl,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      throw new Error(
        `Failed to start workflow ${workflowType} (workflowId: ${workflowId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async isHealthy(): Promise<boolean> {
    try {
      // Check if client is connected
      if (!this.client || !this.connection) {
        return false;
      }

      // Try to get the workflow service to verify connection is alive
      // This is a lightweight check that doesn't create any workflows
      await this.client.workflowService.getSystemInfo({});
      return true;
    } catch (error) {
      this.logger.error('Temporal health check failed', { error });
      return false;
    }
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
