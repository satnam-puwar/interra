/**
 * Schedule Configuration Schemas
 *
 * TypeBox schemas for scheduling integration profile executions.
 * Uses discriminated unions to ensure proper validation of schedule configs.
 */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

// ===== Schedule Type Enum =====

export const scheduleTypeSchema = Type.Union([
  Type.Literal('interval'),
  Type.Literal('specific_time'),
  Type.Literal('one_time'),
]);

export type ScheduleType = Static<typeof scheduleTypeSchema>;

// ===== Individual Schedule Config Schemas =====

/**
 * Interval schedule configuration.
 * Requires intervalValue and intervalUnit.
 */
export const intervalScheduleConfigSchema = Type.Object({
  intervalValue: Type.Number({ minimum: 1 }),
  intervalUnit: Type.Union([Type.Literal('minutes'), Type.Literal('hours'), Type.Literal('days')]),
});

export type IntervalScheduleConfig = Static<typeof intervalScheduleConfigSchema>;

/**
 * Specific time schedule configuration.
 * Requires time and frequency, with optional day fields based on frequency.
 */
export const specificTimeScheduleConfigSchema = Type.Object({
  time: Type.String({ pattern: '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' }), // HH:MM format
  frequency: Type.Union([Type.Literal('daily'), Type.Literal('weekly'), Type.Literal('monthly')]),
  dayOfWeek: Type.Optional(Type.Number({ minimum: 0, maximum: 6 })), // 0 = Sunday, for weekly
  dayOfMonth: Type.Optional(Type.Number({ minimum: 1, maximum: 31 })), // for monthly
});

export type SpecificTimeScheduleConfig = Static<typeof specificTimeScheduleConfigSchema>;

/**
 * One-time schedule configuration.
 * Requires scheduledAt datetime.
 */
export const oneTimeScheduleConfigSchema = Type.Object({
  scheduledAt: Type.String({ format: 'date-time' }),
});

export type OneTimeScheduleConfig = Static<typeof oneTimeScheduleConfigSchema>;

// ===== Combined Schedule Config Schema (for backward compatibility) =====

/**
 * Combined schedule configuration schema.
 * All fields optional for flexibility - validation is done at entity level
 * based on the scheduleType.
 */
export const scheduleConfigSchema = Type.Object({
  // For interval type
  intervalValue: Type.Optional(Type.Number({ minimum: 1 })),
  intervalUnit: Type.Optional(Type.Union([Type.Literal('minutes'), Type.Literal('hours'), Type.Literal('days')])),
  // For specific_time type
  time: Type.Optional(Type.String({ pattern: '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' })), // HH:MM format
  frequency: Type.Optional(Type.Union([Type.Literal('daily'), Type.Literal('weekly'), Type.Literal('monthly')])),
  dayOfWeek: Type.Optional(Type.Number({ minimum: 0, maximum: 6 })), // 0 = Sunday
  dayOfMonth: Type.Optional(Type.Number({ minimum: 1, maximum: 31 })),
  // For one_time type
  scheduledAt: Type.Optional(Type.String({ format: 'date-time' })),
});

export type ScheduleConfig = Static<typeof scheduleConfigSchema>;
