import { Type } from '@sinclair/typebox';

export const createLogMessageSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  service: Type.String({ maxLength: 100 }),
  eventType: Type.String({ maxLength: 200 }),
  eventData: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  correlationId: Type.Optional(Type.String({ format: 'uuid' })),
  sessionId: Type.Optional(Type.String({ maxLength: 255 })),
  ipAddress: Type.Optional(Type.String()),
  userAgent: Type.Optional(Type.String()),
  occurredAt: Type.String({ format: 'date-time' }),
});

export type CreateLogMessage = {
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData?: Record<string, unknown> | undefined;
  correlationId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  occurredAt: string;
};
