// public-users/adapters/http/routes/external-auth.ts

import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { ExternalSignupPayload } from '@domain/interfaces';
import { allowAnonymous } from '@intterra/http';

// Request schema supports both Google and Apple authentication
// Google: Uses Google OAuth tokens directly
// Apple: Uses Firebase ID tokens (Firebase handles Apple authentication)
const externalSignupRequestSchema = Type.Object({
  provider: Type.Enum({ google: 'google', apple: 'apple', microsoft: 'microsoft' }),
  providerToken: Type.String(), // Google OAuth token OR Firebase ID token for Apple
  providerUserData: Type.Object({
    email: Type.String({ format: 'email' }),
    name: Type.String(),
    providerId: Type.String(), // Google user ID OR Firebase UID for Apple
  }),
});

// Response schema as per public_portal_api_contract.pdf [cite: 117-130]
const externalSignupResponseSchema = Type.Object({
  accessToken: Type.String(),
  refreshToken: Type.String(),
  redirectUrl: Type.String(),
});

const externalAuthRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  const { externalAuthService } = fastify.diContainer;

  fastify.post<{
    Body: ExternalSignupPayload;
    Reply: { accessToken: string; refreshToken: string; redirectUrl: string };
  }>(
    '/signup/external',
    {
      schema: {
        description:
          'Register or authenticate a user using external OAuth providers (Google, Apple). Returns access tokens and redirect URL.',
        summary: 'External provider authentication',
        tags: ['Authentication'],
        body: externalSignupRequestSchema,
        response: {
          200: externalSignupResponseSchema,
        },
      },
      config: { auth: allowAnonymous },
    },
    async (request, reply) => {
      try {
        const result = await externalAuthService.processExternalSignup(request.body);

        reply.code(200).send({
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          redirectUrl: result.redirectUrl,
        });
      } catch (error) {
        // Let the global error handler manage the response
        throw error;
      }
    },
  );

  done();
};

export default externalAuthRoutes;
