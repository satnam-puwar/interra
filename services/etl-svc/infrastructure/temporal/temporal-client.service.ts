import { Client, Connection } from '@temporalio/client';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type { BaseLogger } from 'pino';
import type { ServiceConfig } from '@src/config';
import { BadValueError, ConfigurationError, NotFoundError } from '@intterra/errors';
import type { ITemporalClient, TemporalScheduleConfig } from './temporal-client.interface';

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

    this.logger.info({ address: this.config.temporal.address }, 'Connecting to Temporal server...');

    try {
      this.connection = await Connection.connect({
        address: this.config.temporal.address,
      });

      this.client = new Client({
        connection: this.connection,
        namespace: this.config.temporal.namespace,
      });

      this.logger.info({ namespace: this.config.temporal.namespace }, 'Connected to Temporal server');
    } catch (error) {
      this.logger.error(
        {
          address: this.config.temporal.address,
          namespace: this.config.temporal.namespace,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        'Failed to connect to Temporal server',
      );

      // Clean up any partially-created connection
      if (this.connection) {
        try {
          await this.connection.close();
        } catch (closeError) {
          this.logger.error(
            { error: closeError instanceof Error ? closeError.message : String(closeError) },
            'Error closing connection during cleanup',
          );
        }
      }

      this.connection = null;
      this.client = null;

      throw new ConfigurationError(
        `Failed to connect to Temporal server at ${this.config.temporal.address}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async createSchedule(config: TemporalScheduleConfig): Promise<void> {
    if (!this.client) {
      throw new ConfigurationError('Temporal client not connected. Call connect() first.');
    }

    const scheduleHandle = this.client.schedule;

    // Validate that at least one schedule type is provided
    const hasInterval =
      config.intervalSeconds != null &&
      typeof config.intervalSeconds === 'number' &&
      Number.isFinite(config.intervalSeconds) &&
      config.intervalSeconds > 0;
    const hasCron =
      config.cronSchedule != null && typeof config.cronSchedule === 'string' && config.cronSchedule.length > 0;

    if (!hasInterval && !hasCron) {
      throw new BadValueError(
        'Schedule must have either intervalSeconds (positive number) or cronSchedule (non-empty string)',
      );
    }

    this.logger.info(
      {
        scheduleId: config.scheduleId,
        workflowId: config.workflowId,
        workflowType: config.workflowType,
        intervalSeconds: config.intervalSeconds,
        cronSchedule: config.cronSchedule,
      },
      'Creating Temporal schedule',
    );

    try {
      // Build schedule spec based on provided configuration
      const spec: { intervals?: Array<{ every: number; offset: number }>; cronExpressions?: string[] } = {};

      if (hasInterval) {
        spec.intervals = [
          {
            every: config.intervalSeconds! * 1000, // Convert seconds to milliseconds
            offset: 0,
          },
        ];
      }

      if (hasCron) {
        spec.cronExpressions = [config.cronSchedule!];
      }

      await scheduleHandle.create({
        scheduleId: config.scheduleId,
        spec,
        action: {
          type: 'startWorkflow',
          workflowType: config.workflowType,
          workflowId: config.workflowId,
          taskQueue: TASK_QUEUES.etl,
          args: [config.input],
        },
      });

      this.logger.info({ scheduleId: config.scheduleId, workflowId: config.workflowId }, 'Temporal schedule created');
    } catch (error) {
      this.logger.error(
        {
          scheduleId: config.scheduleId,
          workflowId: config.workflowId,
          workflowType: config.workflowType,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        'Failed to create Temporal schedule',
      );

      throw new BadValueError(
        `Failed to create schedule ${config.scheduleId} for workflow ${config.workflowType} (workflowId: ${config.workflowId}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async updateSchedule(scheduleId: string, config: TemporalScheduleConfig): Promise<void> {
    if (!this.client) {
      throw new ConfigurationError('Temporal client not connected. Call connect() first.');
    }

    // Validate that at least one schedule type is provided
    const hasInterval =
      config.intervalSeconds != null &&
      typeof config.intervalSeconds === 'number' &&
      Number.isFinite(config.intervalSeconds) &&
      config.intervalSeconds > 0;
    const hasCron =
      config.cronSchedule != null && typeof config.cronSchedule === 'string' && config.cronSchedule.length > 0;

    if (!hasInterval && !hasCron) {
      throw new BadValueError(
        'Schedule must have either intervalSeconds (positive number) or cronSchedule (non-empty string)',
      );
    }

    try {
      const handle = this.client.schedule.getHandle(scheduleId);

      // If updating to a cron schedule, we need to delete and recreate
      // because ScheduleSpecDescription doesn't support cronExpressions directly
      if (hasCron) {
        await handle.delete();
        await this.createSchedule(config);
        this.logger.info(
          { scheduleId, workflowId: config.workflowId },
          'Temporal schedule updated (recreated for cron)',
        );
        return;
      }

      // For interval schedules, we can update in place
      await handle.update(schedule => {
        // Clear existing schedule specs
        schedule.spec.intervals = [];
        schedule.spec.calendars = [];

        if (hasInterval) {
          schedule.spec.intervals = [
            {
              every: config.intervalSeconds! * 1000,
              offset: 0,
            },
          ];
        }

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

      this.logger.info({ scheduleId, workflowId: config.workflowId }, 'Temporal schedule updated');
    } catch (error) {
      this.logger.error(
        {
          scheduleId,
          workflowId: config.workflowId,
          workflowType: config.workflowType,
          intervalSeconds: config.intervalSeconds,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        'Failed to update Temporal schedule',
      );

      throw new NotFoundError(
        `Schedule '${scheduleId}' not found or failed to update: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async pauseSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new ConfigurationError('Temporal client not connected. Call connect() first.');
    }

    try {
      const handle = this.client.schedule.getHandle(scheduleId);
      await handle.pause();

      this.logger.info({ scheduleId }, 'Temporal schedule paused');
    } catch (error) {
      this.logger.error(
        {
          scheduleId,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        'Failed to pause Temporal schedule',
      );

      throw new NotFoundError(
        `Schedule '${scheduleId}' not found or failed to pause: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async unpauseSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new ConfigurationError('Temporal client not connected. Call connect() first.');
    }

    try {
      const handle = this.client.schedule.getHandle(scheduleId);
      await handle.unpause();

      this.logger.info({ scheduleId }, 'Temporal schedule unpaused');
    } catch (error) {
      this.logger.error(
        {
          scheduleId,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        'Failed to unpause Temporal schedule',
      );

      throw new NotFoundError(
        `Schedule '${scheduleId}' not found or failed to unpause: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    if (!this.client) {
      throw new ConfigurationError('Temporal client not connected. Call connect() first.');
    }

    try {
      const handle = this.client.schedule.getHandle(scheduleId);
      await handle.delete();

      this.logger.info({ scheduleId }, 'Temporal schedule deleted');
    } catch (error) {
      this.logger.error(
        {
          scheduleId,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        'Failed to delete Temporal schedule',
      );

      throw new NotFoundError(
        `Schedule '${scheduleId}' not found or failed to delete: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async startWorkflow(workflowId: string, workflowType: string, input: unknown): Promise<string> {
    if (!this.client) {
      throw new ConfigurationError('Temporal client not connected. Call connect() first.');
    }

    this.logger.info({ workflowId, workflowType }, 'Starting workflow manually');

    try {
      const handle = await this.client.workflow.start(workflowType, {
        workflowId,
        taskQueue: TASK_QUEUES.etl,
        args: [input],
      });

      this.logger.info({ workflowId, runId: handle.firstExecutionRunId }, 'Workflow started');

      return handle.firstExecutionRunId;
    } catch (error) {
      this.logger.error(
        {
          workflowId,
          workflowType,
          taskQueue: TASK_QUEUES.etl,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        'Failed to start workflow',
      );

      throw new BadValueError(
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
      this.logger.error({ err: error }, 'Temporal health check failed');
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
