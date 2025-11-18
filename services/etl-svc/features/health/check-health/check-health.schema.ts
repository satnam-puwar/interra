import { Type } from '@sinclair/typebox';

export const healthResponseSchema = Type.Object({
  status: Type.Literal('ok'),
  service: Type.String(),
  timestamp: Type.String({ format: 'date-time' }),
});
