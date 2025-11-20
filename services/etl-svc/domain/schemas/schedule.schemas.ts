/**
 * Schedule Configuration Schemas
 *
 * TypeBox schemas for scheduling integration profile executions.
 */

/* eslint-disable @typescript-eslint/naming-convention */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

// ===== Schedule Type Enum =====

export const ScheduleTypeSchema = Type.Union([
  Type.Literal('interval'),
  Type.Literal('specific_time'),
  Type.Literal('one_time'),
]);

export type ScheduleType = Static<typeof ScheduleTypeSchema>;

// ===== Schedule Configuration Schema =====

export const ScheduleConfigSchema = Type.Object({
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

export type ScheduleConfig = Static<typeof ScheduleConfigSchema>;
