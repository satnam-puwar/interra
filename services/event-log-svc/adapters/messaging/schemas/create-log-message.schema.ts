import { Type } from '@sinclair/typebox';

export const createLogMessageSchema = Type.Object({
  user_id: Type.String({ format: 'uuid' }),
  tenant_id: Type.String({ format: 'uuid' }),
  service: Type.String({ maxLength: 100 }),
  event_type: Type.String({ maxLength: 200 }),
  event_data: Type.Record(Type.String(), Type.Unknown()),
  correlation_id: Type.Optional(Type.String({ format: 'uuid' })),
  session_id: Type.Optional(Type.String({ maxLength: 255 })),
  ip_address: Type.Optional(Type.String()),
  user_agent: Type.Optional(Type.String()),
  occurred_at: Type.String({ format: 'date-time' }),
});

export type CreateLogMessage = {
  user_id: string;
  tenant_id: string;
  service: string;
  event_type: string;
  event_data: Record<string, unknown>;
  correlation_id?: string;
  session_id?: string;
  ip_address?: string;
  user_agent?: string;
  occurred_at: string;
};
