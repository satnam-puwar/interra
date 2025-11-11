import { Type } from '@sinclair/typebox';

export const tenantHeaderSchema = Type.Object({
  'x-tenant-id': Type.Optional(
    Type.String({
      format: 'uuid',
      description: "Optional tenant UUID. If not provided, uses authenticated user's tenant.",
    }),
  ),
});
