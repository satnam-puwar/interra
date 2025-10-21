import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { AuthUrlDTO, ExchangeCodeResponseDTO } from '@app/dtos';
import { allowAnonymous } from '@intterra/http';
import type { Static } from '@sinclair/typebox';

const exchangeCodeResponseSchema = Type.Object({
  accessToken: Type.String(),
  email: Type.String(),
  userId: Type.String(),
});

const authUrlSchemaResponse = Type.Object({
  authUrl: Type.String(),
});

const logoutUrlSchemaResponse = Type.Object({
  logoutUrl: Type.String(),
});

export const forgotPasswordSchema = Type.Object({
  email: Type.String({ format: 'email' }),
});

export const forgotPasswordResponseSchema = Type.Object({
  message: Type.String(),
});

export const errorResponseSchemas = {
  400: Type.Object({ error: Type.String() }),
  401: Type.Object({ error: Type.String() }),
  403: Type.Object({ error: Type.String() }),
};

const oauth2Routes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { externalUserService } = fastify.diContainer;

  fastify.get<{
    Querystring: { state: string };
    Reply: AuthUrlDTO;
  }>(
    '/login',
    {
      config: {
        auth: allowAnonymous,
      },
      schema: {
        summary: 'Start OAuth2 login',
        description:
          'Returns the external provider authorization URL to initiate the OAuth2 login flow.',
        tags: ['Authentication'],
        querystring: {
          type: 'object',
          properties: {
            state: { type: 'string' },
          },
          required: ['state'],
        },
        response: {
          200: authUrlSchemaResponse,
        },
      },
    },
    async (request, _reply) => {
      const { state } = request.query;
      const result = await externalUserService.externalAuthUrl(state);

      return {
        authUrl: result.authUrl,
      };
    },
  );

  fastify.get<{
    Reply: { logoutUrl: string };
  }>(
    '/logout',
    {
      config: {
        auth: allowAnonymous,
      },
      schema: {
        response: {
          200: logoutUrlSchemaResponse,
        },
      },
    },
    async (_request, reply) => {
      const logoutUrl = externalUserService.getLogoutUrl();
      const cookieName = 'accessToken';
      // Fallback: manually set an expired cookie
      const expiredCookie = `${cookieName}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; SameSite=Lax`;
      reply.header('Set-Cookie', expiredCookie);

      return {
        logoutUrl,
      };
    },
  );

  // handle callback
  fastify.get<{
    Querystring: { code: string; state: string };
    Reply: ExchangeCodeResponseDTO;
  }>(
    '/token',
    {
      config: {
        auth: allowAnonymous,
      },
      schema: {
        summary: 'Handle OAuth2 callback',
        description:
          'Exchanges the authorization code for an access token and redirects the browser to the application callback URL with the token as a query parameter.',
        tags: ['Authentication'],
        querystring: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            state: { type: 'string' },
          },
          required: ['code', 'state'],
        },
        response: {
          200: exchangeCodeResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { code, state } = request.query;
      const result = await externalUserService.handleCallback({ code, state });
      const redirectUrl = new URL('callback', result.appUrl);
      redirectUrl.searchParams.set('token', encodeURIComponent(result.accessToken));
      reply.redirect(redirectUrl.toString());
    },
  );

  // Forgot password endpoint
  fastify.post<{
    Body: Static<typeof forgotPasswordSchema>;
    Reply: Static<typeof forgotPasswordResponseSchema>;
  }>(
    '/forgot-password',
    {
      config: {
        auth: allowAnonymous,
      },
      schema: {
        summary: 'Request password reset link',
        description:
          'Sends a password reset link to the provided email address if an account exists. Always returns a generic success message for privacy.',
        tags: ['Authentication'],
        body: forgotPasswordSchema,
        response: {
          200: forgotPasswordResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (req, reply) => {
      const { email } = req.body;
      await externalUserService.sendForgotPasswordLink({ email });
      return reply.status(200).send({
        message: 'If an account exists for this email, a reset link has been sent.',
      });
    },
  );
};

export default oauth2Routes;
