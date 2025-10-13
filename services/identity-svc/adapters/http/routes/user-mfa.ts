import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import { transformUserMfaToDTO, type CreateUserMfaRequestDTO } from '@app/dtos';
import { createEntitySchema, errorResponseSchemas, describeResource } from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

const mfaType = Type.Union([Type.Literal('phone'), Type.Literal('email'), Type.Literal('otp')]);

const userMfaAttributes = Type.Object({
  mfaType,
  mfaValue: Type.Union([Type.String(), Type.Null()]),
  isEnabled: Type.Boolean(),
});
const userMfaSchema = createEntitySchema(userMfaAttributes);
const createUserMfaSchema = Type.Object({
  mfaType,
  mfaValue: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  isEnabled: Type.Optional(Type.Boolean()),
});

const userMfaRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userMfaService } = fastify.diContainer;

  // === Create User MFA ===
  fastify.post<{ Params: { userId: string }; Body: CreateUserMfaRequestDTO }>(
    '/:userId/mfa',
    {
      schema: {
        summary: 'Create user MFA',
        description: 'Add an MFA method (phone, email, or OTP) for the specified user.',
        tags: ['user-mfa'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({ userId: Type.String({ format: 'uuid' }) }),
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
          userId: request.params.userId,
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
  fastify.get<{ Params: { userId: string } }>(
    '/:userId/mfa',
    {
      schema: {
        summary: 'List user MFAs',
        description: 'Get all MFA methods configured for the specified user.',
        tags: ['user-mfa'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({ userId: Type.String({ format: 'uuid' }) }),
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
      const result = await userMfaService.getMfaByUserId(request.params.userId, principal);
      return reply.code(200).send(result.map(transformUserMfaToDTO));
    },
  );
};

export default userMfaRoutes;
