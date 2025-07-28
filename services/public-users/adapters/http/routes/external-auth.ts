// public-users/adapters/http/routes/external-auth.ts

import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { ExternalSignupPayload } from '@domain/interfaces';

// Request schema as per public_portal_api_contract.pdf [cite: 87-116]
const externalSignupRequestSchema = Type.Object({
  provider: Type.Enum({ google: 'google', apple: 'apple', microsoft: 'microsoft' }),
  providerToken: Type.String(),
  providerUserData: Type.Object({
    email: Type.String({ format: 'email' }),
    name: Type.String(),
    providerId: Type.String(),
  }),
});

// Response schema as per public_portal_api_contract.pdf [cite: 117-130]
const externalSignupResponseSchema = Type.Object({
  accessToken: Type.String(),
  redirectUrl: Type.String(),
});

const externalAuthRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  const { externalAuthService } = fastify.diContainer;

  fastify.post<{
    Body: ExternalSignupPayload;
    Reply: { accessToken: string; redirectUrl: string };
  }>(
    '/signup/external',
    {
      schema: {
        body: externalSignupRequestSchema,
        response: {
          200: externalSignupResponseSchema,
        },
      },
    },
    async (request, reply) => {
      console.log('Received external signup request:', request.body);

      const result = await externalAuthService.processExternalSignup(request.body);
      reply.code(200).send({
        accessToken: result.accessToken,
        redirectUrl: result.redirectUrl,
      });
    }
  );

  done();
};

export default externalAuthRoutes;