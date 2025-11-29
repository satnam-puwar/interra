import { errorResponseSchemas, tenantResolutionMiddleware, describeResource, tenantHeaderSchema } from '@intterra/http';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

// === BULK USER UPLOAD SCHEMAS ===

const bulkUserInputSchema = Type.Object({
  rowNumber: Type.Optional(Type.Number({ minimum: 1 })),
  firstName: Type.String({ minLength: 1, maxLength: 100 }),
  lastName: Type.String({ minLength: 1, maxLength: 100 }),
  email: Type.String({ format: 'email', maxLength: 254 }),
  username: Type.String({
    minLength: 3,
    maxLength: 50,
    pattern: '^[a-zA-Z0-9._-]+$',
  }),
  phoneNumber: Type.Optional(Type.String()),
  roles: Type.Array(Type.String(), { default: [], uniqueItems: true }),
  groups: Type.Array(Type.String(), { default: [], uniqueItems: true }),
});

const userCreationResultSchema = Type.Object({
  success: Type.Boolean(),
  user: Type.Optional(
    Type.Object({
      id: Type.String({ format: 'uuid' }),
      email: Type.String({ format: 'email' }),
      username: Type.String(),
      firstName: Type.String(),
      lastName: Type.String(),
    }),
  ),
  error: Type.Optional(Type.String()),
  rowNumber: Type.Number(),
});

const bulkUserUploadResponseSchema = Type.Object({
  totalProcessed: Type.Number({ minimum: 0 }),
  successCount: Type.Number({ minimum: 0 }),
  errorCount: Type.Number({ minimum: 0 }),
  results: Type.Array(userCreationResultSchema),
  errors: Type.Array(
    Type.Object({
      type: Type.Union([
        Type.Literal('SCHEMA_ERROR'),
        Type.Literal('DUPLICATE_IN_PAYLOAD'),
        Type.Literal('EMAIL_ALREADY_EXISTS'),
        Type.Literal('USERNAME_ALREADY_EXISTS'),
        Type.Literal('ROLE_NOT_FOUND'),
        Type.Literal('GROUP_NOT_FOUND'),
        Type.Literal('USER_CREATION_FAILED'),
      ]),
      message: Type.String(),
      rowNumber: Type.Optional(Type.Number()),
    }),
  ),
});

// === BULK USER UPLOAD ROUTES ===

const bulkUserUploadRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { bulkUserService } = fastify.diContainer;

  // === Validation Only ===
  fastify.post<{
    Body: Static<typeof bulkUserInputSchema>[];
    Reply: Static<typeof bulkUserUploadResponseSchema>;
  }>(
    '/validate',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Bulk User Upload'],
        summary: 'Validate bulk user upload payload',
        description:
          'Validates bulk user creation payload including duplicate detection, database validation, and role/group validation. This endpoint only performs validation and does not create any users.',
        headers: tenantHeaderSchema,
        body: Type.Array(bulkUserInputSchema, { minItems: 1, maxItems: 200 }),
        response: {
          200: bulkUserUploadResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'user:create',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      // Get tenant from middleware
      const { resolvedTenantId, principal } = req;
      const { body } = req;

      // Use BulkUserService for comprehensive validation
      const response = await bulkUserService.validateBulkUsers(body, resolvedTenantId, principal);

      // Return validation results
      // HTTP 200 even with validation errors - client can see what needs fixing
      return reply.status(200).send(response);
    },
  );
};

export default bulkUserUploadRoutes;
