import { transformDefaultPasswordPolicyToDTO } from '@app/dtos/defaultPasswordPolicy';
import type { UpdateDefaultPasswordPolicyPayload } from '@domain/interfaces/default-password-service';
import type { Resource } from '@intterra/authz';
import { createEntitySchema, describeResource, errorResponseSchemas } from '@intterra/http';
import { BadValueError } from '@intterra/errors';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';

const updateDefaultPasswordPolicyRequestDTO = Type.Object({
  minLength: Type.Number({ minimum: 8 }),
  maxLength: Type.Number({ minimum: 8, maximum: 256 }),

  requireUppercase: Type.Boolean({ default: false }),
  requireLowercase: Type.Boolean({ default: false }),
  requireNumber: Type.Boolean({ default: false }),
  requireSpecialChar: Type.Boolean({ default: false }),

  history: Type.Object({
    enabled: Type.Boolean({ default: false }),
    count: Type.Optional(Type.Number({ minimum: 1, maximum: 24 })),
  }),

  maxAge: Type.Object({
    enabled: Type.Boolean({ default: false }),
    days: Type.Optional(Type.Number({ minimum: 1, maximum: 365 })),
  }),

  minAge: Type.Object({
    enabled: Type.Boolean({ default: false }),
    days: Type.Optional(Type.Number({ minimum: 1, maximum: 90 })),
  }),

  requireChangeOnFirstLogin: Type.Boolean({ default: false }),
});

// Response attributes schema (nullable where transformer can emit null)
const defaultPasswordPolicyAttributesDTO = Type.Object({
  minLength: Type.Number({ minimum: 8 }),
  maxLength: Type.Number({ minimum: 8, maximum: 256 }),
  requireUppercase: Type.Boolean(),
  requireLowercase: Type.Boolean(),
  requireNumber: Type.Boolean(),
  requireSpecialChar: Type.Boolean(),
  history: Type.Object({
    enabled: Type.Boolean(),
    count: Type.Union([Type.Number({ minimum: 1, maximum: 24 }), Type.Null()]),
  }),
  maxAge: Type.Object({
    enabled: Type.Boolean(),
    days: Type.Union([Type.Number({ minimum: 1, maximum: 365 }), Type.Null()]),
  }),
  minAge: Type.Object({
    enabled: Type.Boolean(),
    days: Type.Union([Type.Number({ minimum: 1, maximum: 90 }), Type.Null()]),
  }),
  requireChangeOnFirstLogin: Type.Boolean(),
});

const defaultPasswordPolicyDetails = createEntitySchema(defaultPasswordPolicyAttributesDTO);

// Pre-update validation function for payload consistency
function validateUpdatePayload(payload: UpdateDefaultPasswordPolicyPayload): void {
  // Validate maxLength >= minLength cross-field constraint
  if (payload.maxLength && payload.maxLength < payload.minLength) {
    throw new BadValueError('maxLength must be greater than or equal to minLength');
  }

  // Validate history settings
  if (
    payload.history.enabled &&
    (payload.history.count === undefined || payload.history.count === null)
  ) {
    throw new BadValueError(
      'Password history count is required when history enforcement is enabled',
    );
  }

  // Validate maximum age settings
  if (
    payload.maxAge.enabled &&
    (payload.maxAge.days === undefined || payload.maxAge.days === null)
  ) {
    throw new BadValueError('Maximum password age days is required when maximum age is enabled');
  }

  // Validate minimum age settings
  if (
    payload.minAge.enabled &&
    (payload.minAge.days === undefined || payload.minAge.days === null)
  ) {
    throw new BadValueError('Minimum password age days is required when minimum age is enabled');
  }

  // Validate minimum age is not greater than or equal to maximum age when both are enabled
  if (
    payload.maxAge.enabled &&
    payload.minAge.enabled &&
    payload.maxAge.days !== undefined &&
    payload.maxAge.days !== null &&
    payload.minAge.days !== undefined &&
    payload.minAge.days !== null &&
    payload.minAge.days >= payload.maxAge.days
  ) {
    throw new BadValueError(
      'Minimum password age cannot be greater than or equal to maximum password age',
    );
  }
}

const defaultPasswordPolicyRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { defaultPasswordPolicy } = fastify.diContainer;

  // === Get Default Password Policy ===
  fastify.get(
    '/',
    {
      schema: {
        summary: 'Get the default password policy',
        description: 'Retrieves the system-wide default password policy.',
        tags: ['Default Password Policy'],
        security: [{ bearerAuth: [] }],
        response: {
          200: defaultPasswordPolicyDetails,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'tenant:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'defaultPasswordPolicy', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const result = await defaultPasswordPolicy.getDefaultPasswordPolicy(principal);
      return reply.code(200).send(transformDefaultPasswordPolicyToDTO(result));
    },
  );

  // === Update Default Password Policy ===
  fastify.put<{
    Body: UpdateDefaultPasswordPolicyPayload;
  }>(
    '/',
    {
      schema: {
        summary: 'Update the default password policy',
        description: 'Updates the system-wide default password policy.',
        tags: ['Default Password Policy'],
        security: [{ bearerAuth: [] }],
        body: updateDefaultPasswordPolicyRequestDTO,
        response: {
          200: defaultPasswordPolicyDetails,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'tenant:write',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'defaultPasswordPolicy', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const payload = request.body;

      // Pre-update validation to ensure payload consistency
      validateUpdatePayload(payload);

      const result = await defaultPasswordPolicy.updateDefaultPasswordPolicy(payload, principal);
      return reply.code(200).send(transformDefaultPasswordPolicyToDTO(result));
    },
  );
};

export default defaultPasswordPolicyRoutes;
