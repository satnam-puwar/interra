/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { ConfigurationError } from '@intterra/errors';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createIdentityServiceContainer, type IdentityServiceDIContainer } from '../../di';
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

export async function createOpenApiServer(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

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
      servers: [
        {
          url: 'https://{environment}.horizon.intterra.io/identity',
          description: 'Horizon Platform API',
          variables: {
            environment: {
              default: 'api',
              enum: ['api', 'api.dev'],
              description: 'Environment',
            },
          },
        },
        ...(process.env.NODE_ENV !== 'production'
          ? [
              {
                url: `http://localhost:${process.env.PORT ?? 3000}`,
                description: 'Local development',
              },
            ]
          : []),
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
        defaultModelExpandDepth: 2,
        defaultModelRendering: 'example',
        defaultModelsExpandDepth: 0,
        showExtensions: true,
        showCommonExtensions: true,
      },
    });
  }

  return fastify;
}

export function decorateWithContainer(fastify: FastifyInstance, diContainer: IdentityServiceDIContainer): void {
  fastify.decorate('diContainer', {
    getter: () => diContainer,
  });

  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });
}

export async function registerIdentityRoutes(fastify: FastifyInstance): Promise<void> {
  await fastify.register(healthRoutes, { prefix: '/health' });
  await fastify.register(oauth2Routes, { prefix: '/oauth2' });
  await fastify.register(intterraTenantRoutes, { prefix: '/tenants' });
  await fastify.register(userRoutes, { prefix: '/users' });
  await fastify.register(groupRoutes, { prefix: '/groups' });
  await fastify.register(staffRoutes, { prefix: '/staff' });
  await fastify.register(roleRoutes, { prefix: '/roles' });
  await fastify.register(moduleRoutes, { prefix: '/modules' });
  await fastify.register(defaultPasswordPolicyRoutes, { prefix: '/tenants/default-password-policy' });
  await fastify.register(passwordPolicyRoutes, { prefix: '/tenants/:tenantId/password-policy' });
  await fastify.register(termsAndConditionsRoutes, { prefix: '/tenants/:tenantId/terms-and-conditions' });
  await fastify.register(invitationRoutes, { prefix: '/invitations' });
  await fastify.register(guestInvitationRoutes, { prefix: '/guest-invitations' });
  await fastify.register(userMfaRoutes, { prefix: '/users' });
  await fastify.register(notificationRoutes, { prefix: '/users' });
  await fastify.register(user2FaRoutes, { prefix: '/users/2fa' });
}

async function registerIdentityPlugins(
  fastify: FastifyInstance,
  diContainer: IdentityServiceDIContainer,
): Promise<void> {
  fastify.setErrorHandler(errorHandlerPlugin);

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
    credentials: true,
  });

  fastify.register(fastifyAuthn, {
    ignoreRoute: (request: FastifyRequest) => request.url.startsWith('/docs'),
  });

  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });
}

function ensureJwtSecret(): void {
  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (jwtSecret == null) {
    throw new ConfigurationError('JWT_SECRET must be set');
  }
}

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  ensureJwtSecret();
  const fastify = await createOpenApiServer();

  const diContainer = await createIdentityServiceContainer();
  decorateWithContainer(fastify, diContainer);

  await registerIdentityPlugins(fastify, diContainer);
  await registerIdentityRoutes(fastify);

  fastify.addHook('onClose', async () => {
    await diContainer.eventLogPublisher?.close();
  });

  await fastify.ready();

  return fastify;
}
