import { transformDefaultPasswordPolicyToDTO } from '@app/dtos/default-password-policy.dto';
import type { UpdateDefaultPasswordPolicyPayload } from '@domain/interfaces/default-password-service';
import type { Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { createEntitySchema, describeResource, errorResponseSchemas } from '@intterra/http';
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

// Response attributes schema - uses same structure as request for consistency
const defaultPasswordPolicyAttributesDTO = Type.Object({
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

const defaultPasswordPolicyDetails = createEntitySchema(defaultPasswordPolicyAttributesDTO);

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
              resource: (req: FastifyRequest): Resource => describeResource(req, 'defaultPasswordPolicy', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const result = await defaultPasswordPolicy.getDefaultPasswordPolicy(principal);
      if (!result) throw new NotFoundError('Default password policy does not exist');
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
              resource: (req: FastifyRequest): Resource => describeResource(req, 'defaultPasswordPolicy', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const payload = request.body;

      const result = await defaultPasswordPolicy.updateDefaultPasswordPolicy(payload, principal);
      return reply.code(200).send(transformDefaultPasswordPolicyToDTO(result));
    },
  );
};

export default defaultPasswordPolicyRoutes;
