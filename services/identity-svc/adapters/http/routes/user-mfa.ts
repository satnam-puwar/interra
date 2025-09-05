import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { transformUserMfaToDTO, type CreateUserMfaRequestDTO } from '@app/dtos';
import { getAuthenticatedUser, createEntitySchema, errorResponseSchemas } from '@intterra/http';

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
    '/',
    {
      schema: {
        body: createUserMfaSchema,
        response: {
          201: userMfaSchema,
          400: errorResponseSchemas[400],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);

      const result = await userMfaService.addMfa({
        userId: request.body.userId,
        mfaType: request.body.mfaType,
        mfaValue: request.body.mfaValue ?? null,
        isEnabled: request.body.isEnabled ?? false,
        createdBy: userPayload.userId.attributes.value,
      });

      return reply.code(201).send(transformUserMfaToDTO(result));
    },
  );

  // === Get all MFAs for authenticated user ===
  fastify.get(
    '/',
    {
      schema: {
        response: {
          200: Type.Array(userMfaSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      const result = await userMfaService.getMfaByUserId(userPayload.userId.attributes.value);
      return reply.code(200).send(result.map(transformUserMfaToDTO));
    },
  );
};

export default userMfaRoutes;
