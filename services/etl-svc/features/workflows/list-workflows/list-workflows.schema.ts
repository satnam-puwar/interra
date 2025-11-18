import { Type } from '@sinclair/typebox';
import { workflowResponseSchema } from '../create-workflow/create-workflow.schema';

export const listWorkflowsQuerySchema = Type.Object({
  page: Type.Optional(Type.Number({ minimum: 1 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100 })),
  status: Type.Optional(Type.String()),
  type: Type.Optional(Type.String()),
});

export const listWorkflowsResponseSchema = Type.Object({
  workflows: Type.Array(workflowResponseSchema),
  pagination: Type.Object({
    total: Type.Number(),
    page: Type.Number(),
    limit: Type.Number(),
  }),
});
