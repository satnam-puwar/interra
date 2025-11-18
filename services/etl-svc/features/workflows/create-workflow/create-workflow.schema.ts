import { Type } from '@sinclair/typebox';

export const createWorkflowRequestSchema = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 255 }),
  description: Type.Optional(Type.String({ maxLength: 1000 })),
  type: Type.Union([Type.Literal('etl'), Type.Literal('data-sync'), Type.Literal('scheduled-import')]),
  config: Type.Record(Type.String(), Type.Unknown()),
});

export const workflowResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  type: Type.String(),
  status: Type.String(),
  config: Type.Record(Type.String(), Type.Unknown()),
  createdAt: Type.String({ format: 'date-time' }),
});

export const createWorkflowResponseSchema = Type.Object({
  workflow: workflowResponseSchema,
});
