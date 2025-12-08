import type { BaseLogger } from 'pino';
import { BadValueError } from '@intterra/errors';
import type { IJobScheduler, JobScheduleConfig, JobScheduleResult } from '@domain/ports/job-scheduler.port';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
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

    this.logger.info('Creating job schedule', {
      scheduleId,
      workflowId,
      workflowType,
      scheduleType,
    });

    // If no schedule type, return without creating schedule (manual triggering only)
    if (!scheduleType || !scheduleConfig) {
      this.logger.info('No schedule configuration provided, profile will use manual triggering only', {
        scheduleId,
        workflowId,
      });
      return { scheduleId, workflowId, scheduleCreated: false };
    }

    // Convert schedule config to Temporal format
    const { intervalSeconds, cronSchedule } = this.convertScheduleToTemporalFormat(scheduleType, scheduleConfig);

    try {
      await this.temporalClient.createSchedule({
        scheduleId,
        workflowId,
        workflowType,
        input,
        intervalSeconds,
        cronSchedule,
      });

      this.logger.info('Job schedule created successfully', {
        scheduleId,
        workflowId,
        intervalSeconds,
        cronSchedule,
      });

      return { scheduleId, workflowId, scheduleCreated: true };
    } catch (error) {
      this.logger.error('Failed to create job schedule', {
        scheduleId,
        workflowId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async pauseSchedule(scheduleId: string): Promise<void> {
    this.logger.info('Pausing job schedule', { scheduleId });
    await this.temporalClient.pauseSchedule(scheduleId);
    this.logger.info('Job schedule paused', { scheduleId });
  }

  async unpauseSchedule(scheduleId: string): Promise<void> {
    this.logger.info('Unpausing job schedule', { scheduleId });
    await this.temporalClient.unpauseSchedule(scheduleId);
    this.logger.info('Job schedule unpaused', { scheduleId });
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    this.logger.info('Deleting job schedule', { scheduleId });
    await this.temporalClient.deleteSchedule(scheduleId);
    this.logger.info('Job schedule deleted', { scheduleId });
  }

  async startJob(workflowId: string, workflowType: string, input: unknown): Promise<string> {
    this.logger.info('Starting job manually', { workflowId, workflowType });
    const runId = await this.temporalClient.startWorkflow(workflowId, workflowType, input);
    this.logger.info('Job started', { workflowId, runId });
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

      this.logger.debug('Converted interval schedule', { value, unit, intervalSeconds });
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

      this.logger.debug('Converted specific_time schedule', { freq, hour, minute, cronSchedule });
      return { cronSchedule };
    }

    if (scheduleType === 'one_time') {
      // One-time schedules would need special handling with a specific datetime
      // For now, we don't support one_time in Temporal scheduler
      this.logger.warn('One-time schedules are not fully supported yet', { scheduleType });
      return {};
    }

    return {};
  }
}
