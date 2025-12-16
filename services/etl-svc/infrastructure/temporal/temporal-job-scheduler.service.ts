import type { BaseLogger } from 'pino';
import { BadValueError } from '@intterra/errors';
import type { IJobScheduler, JobScheduleConfig, JobScheduleResult } from '@domain/ports/job-scheduler.port';
import type { ITemporalClient } from './temporal-client.interface';
import type { ScheduleConfig, ScheduleType } from '@domain/entities/integration-profile.entity';

/**
 * Validate and parse time string in HH:MM format.
 */
function validateAndParseTime(time: string | undefined): { hour: number; minute: number } {
  const defaultTime = { hour: 0, minute: 0 };

  if (typeof time !== 'string' || time.length === 0) {
    return defaultTime;
  }

  const timePattern = /^(\d{1,2}):(\d{1,2})$/;
  const match = time.match(timePattern);

  if (match === null) {
    throw new BadValueError(`Invalid time format: "${time}". Expected format is HH:MM (e.g., "09:30" or "14:00")`);
  }

  const hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);

  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    throw new BadValueError(`Invalid time values in "${time}": could not parse hour or minute as numbers`);
  }

  if (hour < 0 || hour > 23) {
    throw new BadValueError(`Invalid hour value ${hour} in time "${time}". Hour must be between 0 and 23`);
  }

  if (minute < 0 || minute > 59) {
    throw new BadValueError(`Invalid minute value ${minute} in time "${time}". Minute must be between 0 and 59`);
  }

  return { hour, minute };
}

/**
 * Job scheduler adapter that wraps Temporal client.
 * Handles conversion from domain schedule config to Temporal-specific format.
 */
export class TemporalJobScheduler implements IJobScheduler {
  constructor(
    private readonly temporalClient: ITemporalClient,
    private readonly logger: BaseLogger,
  ) {}

  async connect(): Promise<void> {
    await this.temporalClient.connect();
  }

  async createSchedule(config: JobScheduleConfig): Promise<JobScheduleResult> {
    const { scheduleId, workflowId, workflowType, input, scheduleType, scheduleConfig } = config;

    this.logger.info({ scheduleId, workflowId, workflowType, scheduleType }, 'Creating job schedule');

    // If no schedule type, return without creating schedule (manual triggering only)
    if (!scheduleType || !scheduleConfig) {
      this.logger.info(
        { scheduleId, workflowId },
        'No schedule configuration provided, profile will use manual triggering only',
      );
      return { scheduleId, workflowId, scheduleCreated: false };
    }

    // Convert schedule config to Temporal format
    const { intervalSeconds, cronSchedule } = this.convertScheduleToTemporalFormat(scheduleType, scheduleConfig);

    // Validate that we have a valid schedule configuration
    if (intervalSeconds === undefined && cronSchedule === undefined) {
      this.logger.error({ scheduleId, workflowId, scheduleType }, 'No valid schedule configuration could be derived');
      throw new BadValueError(
        `Cannot create schedule '${scheduleId}' for workflow '${workflowId}': no valid interval or cron schedule could be derived from the configuration.`,
      );
    }

    try {
      await this.temporalClient.createSchedule({
        scheduleId,
        workflowId,
        workflowType,
        input,
        intervalSeconds,
        cronSchedule,
      });

      this.logger.info({ scheduleId, workflowId, intervalSeconds, cronSchedule }, 'Job schedule created successfully');

      return { scheduleId, workflowId, scheduleCreated: true };
    } catch (error) {
      this.logger.error(
        { scheduleId, workflowId, error: error instanceof Error ? error.message : String(error) },
        'Failed to create job schedule',
      );
      throw new BadValueError(
        `Failed to create schedule ${scheduleId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async pauseSchedule(scheduleId: string): Promise<void> {
    this.logger.info({ scheduleId }, 'Pausing job schedule');
    await this.temporalClient.pauseSchedule(scheduleId);
    this.logger.info({ scheduleId }, 'Job schedule paused');
  }

  async unpauseSchedule(scheduleId: string): Promise<void> {
    this.logger.info({ scheduleId }, 'Unpausing job schedule');
    await this.temporalClient.unpauseSchedule(scheduleId);
    this.logger.info({ scheduleId }, 'Job schedule unpaused');
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    this.logger.info({ scheduleId }, 'Deleting job schedule');
    await this.temporalClient.deleteSchedule(scheduleId);
    this.logger.info({ scheduleId }, 'Job schedule deleted');
  }

  async startJob(workflowId: string, workflowType: string, input: unknown): Promise<string> {
    this.logger.info({ workflowId, workflowType }, 'Starting job manually');
    const runId = await this.temporalClient.startWorkflow(workflowId, workflowType, input);
    this.logger.info({ workflowId, runId }, 'Job started');
    return runId;
  }

  async isHealthy(): Promise<boolean> {
    return this.temporalClient.isHealthy();
  }

  async close(): Promise<void> {
    await this.temporalClient.close();
  }

  /**
   * Convert domain schedule config to Temporal format (interval seconds or cron schedule).
   */
  private convertScheduleToTemporalFormat(
    scheduleType: ScheduleType,
    scheduleConfig: ScheduleConfig,
  ): { intervalSeconds?: number; cronSchedule?: string } {
    if (scheduleType === 'interval') {
      const value = scheduleConfig.intervalValue ?? 1;
      const unit = scheduleConfig.intervalUnit ?? 'minutes';

      let intervalSeconds: number;
      switch (unit) {
        case 'minutes':
          intervalSeconds = value * 60;
          break;
        case 'hours':
          intervalSeconds = value * 3600;
          break;
        case 'days':
          intervalSeconds = value * 86400;
          break;
        default:
          intervalSeconds = value * 60;
      }

      this.logger.debug({ value, unit, intervalSeconds }, 'Converted interval schedule');
      return { intervalSeconds };
    }

    if (scheduleType === 'specific_time') {
      const { hour, minute } = validateAndParseTime(scheduleConfig.time);
      const freq = scheduleConfig.frequency ?? 'daily';

      let cronSchedule: string;
      switch (freq) {
        case 'daily':
          cronSchedule = `${minute} ${hour} * * *`;
          break;
        case 'weekly': {
          const dayOfWeek = scheduleConfig.dayOfWeek ?? 0;
          cronSchedule = `${minute} ${hour} * * ${dayOfWeek}`;
          break;
        }
        case 'monthly': {
          const dayOfMonth = scheduleConfig.dayOfMonth ?? 1;
          cronSchedule = `${minute} ${hour} ${dayOfMonth} * *`;
          break;
        }
        default:
          cronSchedule = `${minute} ${hour} * * *`;
      }

      this.logger.debug({ freq, hour, minute, cronSchedule }, 'Converted specific_time schedule');
      return { cronSchedule };
    }

    // At this point, scheduleType is 'one_time' (exhaustive narrowing)
    // One-time schedules would need special handling with a specific datetime
    // For now, we don't support one_time in Temporal scheduler
    this.logger.warn({ scheduleType }, 'One-time schedules are not fully supported yet');
    return {};
  }
}
