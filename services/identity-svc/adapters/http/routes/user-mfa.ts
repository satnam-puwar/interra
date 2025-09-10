import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import { transformUserMfaToDTO, type CreateUserMfaRequestDTO } from '@app/dtos';
import { createEntitySchema, errorResponseSchemas, describeResource } from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
const userMfaAttributes = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  mfaType: Type.String(),
  mfaValue: Type.Union([Type.String(), Type.Null()]),
  isEnabled: Type.Boolean(),
});

const userMfaSchema = createEntitySchema(userMfaAttributes);

const createUserMfaSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }), // ✅ now userId comes from body
  mfaType: Type.String(),
  mfaValue: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  isEnabled: Type.Optional(Type.Boolean()),
});

const userMfaRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userMfaService } = fastify.diContainer;

  // === Create User MFA ===
  fastify.post<{ Body: CreateUserMfaRequestDTO }>(
    '/mfa',
    {
      schema: {
        tags: ['user-mfa'],
        security: [{ bearerAuth: [] }],
        body: createUserMfaSchema,
        response: {
          201: userMfaSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'user-mfa:create',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'user-mfa', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const result = await userMfaService.addMfa(
        {
          userId: request.body.userId,
          mfaType: request.body.mfaType,
          mfaValue: request.body.mfaValue ?? null,
          isEnabled: request.body.isEnabled ?? false,
        },
        principal,
      );

      return reply.code(201).send(transformUserMfaToDTO(result));
    },
  );

  // === Get all MFAs for authenticated user ===
  fastify.get(
    '/mfa',
    {
      schema: {
        tags: ['user-mfa'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(userMfaSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'user-mfa:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'user-mfa', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const result = await userMfaService.getMfaByUserId(
        principal.userId.attributes.value,
        principal,
      );
      return reply.code(200).send(result.map(transformUserMfaToDTO));
    },
  );
};

export default userMfaRoutes;
