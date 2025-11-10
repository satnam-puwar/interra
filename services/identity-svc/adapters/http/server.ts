/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { ConfigurationError } from '@intterra/errors';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createIdentityServiceContainer } from '../../di';
import groupRoutes from './routes/groups';
import healthRoutes from './routes/health';
import moduleRoutes from './routes/modules';
import oauth2Routes from './routes/oauth2';
import roleRoutes from './routes/roles';
import staffRoutes from './routes/staff';
import intterraTenantRoutes from './routes/tenants';
import termsAndConditionsRoutes from './routes/terms-and-conditions';
import userRoutes from './routes/users';
import passwordPolicyRoutes from './routes/password-policy';
import defaultPasswordPolicyRoutes from './routes/default-password-policy.route';
import userMfaRoutes from './routes/user-mfa';
import notificationRoutes from './routes/notifications';
import user2FaRoutes from './routes/user-2fa.route';
import invitationRoutes from './routes/invitations.route';
import guestInvitationRoutes from './routes/guest-invitations.route';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (jwtSecret == null) {
    throw new ConfigurationError('JWT_SECRET must be set');
  }
  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true, // Enable logging for debugging and monitoring
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register Swagger and Swagger-UI with Bearer authentication
  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Core API',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
      security: [
        {
          bearerAuth: [],
        },
      ],
    },
  });

  if (process.env.NODE_ENV !== 'production') {
    await fastify.register(import('@fastify/swagger-ui'), {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: false,
        persistAuthorization: true,
        syntaxHighlight: {
          theme: 'monokai',
          activate: true,
        },
        tryItOutEnabled: true,
        // control model display in the request/response examples
        defaultModelExpandDepth: 2,
        defaultModelRendering: 'example',
        // control the model display in the schema section
        defaultModelsExpandDepth: 0,
        showExtensions: true,
        showCommonExtensions: true,
      },
    });
  }

  // Create dependency injection container
  const diContainer = await createIdentityServiceContainer();

  // Decorate Fastify instance with DI container (makes it available globally)
  fastify.decorate('diContainer', {
    getter: () => diContainer, // Provides access to the DI container globally
  });

  // Decorate request with DI container (makes it available per request)
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer, // Provides access to the DI container per request
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  const rawOrigins = process.env.ALLOWED_ORIGINS ?? '';
  const corsOrigins = rawOrigins
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);
  if (corsOrigins.length === 0) {
    throw new ConfigurationError('ALLOWED_ORIGINS must be set');
  }
  await fastify.register(import('@fastify/cors'), {
    origin: corsOrigins,
    credentials: true, // Enable credentials for CORS
  });

  // Apply authentication middleware
  fastify.register(fastifyAuthn, {
    // Skip auth for docs routes only
    ignoreRoute: (request: FastifyRequest) => {
      return request.url.startsWith('/docs');
    },
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });

  // register application routes
  fastify.register(healthRoutes, { prefix: '/health' });
  fastify.register(oauth2Routes, { prefix: '/oauth2' });
  fastify.register(intterraTenantRoutes, { prefix: '/tenants' });
  fastify.register(userRoutes, { prefix: '/users' });
  fastify.register(groupRoutes, { prefix: '/groups' });
  fastify.register(staffRoutes, { prefix: '/staff' });
  fastify.register(roleRoutes, { prefix: '/roles' });
  fastify.register(moduleRoutes, { prefix: '/modules' });
  fastify.register(defaultPasswordPolicyRoutes, { prefix: '/tenants/default-password-policy' });
  fastify.register(passwordPolicyRoutes, { prefix: '/tenants/:tenantId/password-policy' });
  fastify.register(termsAndConditionsRoutes, { prefix: '/tenants/:tenantId/terms-and-conditions' });
  fastify.register(invitationRoutes, { prefix: '/invitations' });
  fastify.register(guestInvitationRoutes, { prefix: '/guest-invitations' });
  fastify.register(userMfaRoutes, { prefix: '/users' });
  fastify.register(notificationRoutes, { prefix: '/users' });
  fastify.register(user2FaRoutes, { prefix: '/users/2fa' });

  // cleanup and resources on close
  fastify.addHook('onClose', async () => {
    await diContainer.eventLogPublisher?.close();
  });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify;
}
