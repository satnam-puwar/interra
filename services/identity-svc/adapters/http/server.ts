/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import intterraOpenApi from '@intterra/http/openapi';
import type { ServiceConfig } from '@src/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { type IdentityServiceDIContainer } from '../../di';
import defaultPasswordPolicyRoutes from './routes/default-password-policy.route';
import groupRoutes from './routes/groups';
import guestInvitationRoutes from './routes/guest-invitations.route';
import healthRoutes from './routes/health';
import invitationRoutes from './routes/invitations.route';
import moduleRoutes from './routes/modules';
import notificationRoutes from './routes/notifications';
import oauth2Routes from './routes/oauth2';
import passwordPolicyRoutes from './routes/password-policy';
import roleRoutes from './routes/roles';
import staffRoutes from './routes/staff';
import intterraTenantRoutes from './routes/tenants';
import termsAndConditionsRoutes from './routes/terms-and-conditions';
import userRoutes from './routes/users';
import bulkUserUploadRoutes from './routes/bulk-user-upload';
import userMfaRoutes from './routes/user-mfa';
import user2FaRoutes from './routes/user-2fa.route';
import loginPolicyRoutes from './routes/login-policy.route';

export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // register open api tooling
  await fastify.register(intterraOpenApi, config.openApi);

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
  await fastify.register(defaultPasswordPolicyRoutes, {
    prefix: '/tenants/default-password-policy',
  });
  await fastify.register(passwordPolicyRoutes, { prefix: '/tenants/:tenantId/password-policy' });
  await fastify.register(termsAndConditionsRoutes, {
    prefix: '/tenants/:tenantId/terms-and-conditions',
  });
  await fastify.register(invitationRoutes, { prefix: '/invitations' });
  await fastify.register(guestInvitationRoutes, { prefix: '/guest-invitations' });
  await fastify.register(userMfaRoutes, { prefix: '/users' });
  await fastify.register(notificationRoutes, { prefix: '/users' });
  await fastify.register(user2FaRoutes, { prefix: '/users/2fa' });
  await fastify.register(bulkUserUploadRoutes, { prefix: '/users/bulk' });
  await fastify.register(loginPolicyRoutes, { prefix: '/tenants/:tenantId/login-policy' });
}

async function registerIdentityPlugins(
  fastify: FastifyInstance,
  diContainer: IdentityServiceDIContainer,
  config: ServiceConfig,
): Promise<void> {
  fastify.setErrorHandler(errorHandlerPlugin);

  if (config.cors.allowedOrigins.length === 0) {
    console.warn('ALLOWED_ORIGINS not set, allowing all origins for development');
    await fastify.register(import('@fastify/cors'), {
      origin: true,
      credentials: true,
    });
  } else {
    await fastify.register(import('@fastify/cors'), {
      origin: config.cors.allowedOrigins,
      credentials: true,
    });
  }

  fastify.register(fastifyAuthn, {
    ignoreRoute: (request: FastifyRequest) => {
      // Build a list of ignored route prefixes
      const ignoredPrefixes = ['/health'];

      // ignore swagger if enabled
      const swaggerUIEnabled: boolean = config.openApi.ui?.swaggerUI?.enabled ?? true;
      if (swaggerUIEnabled) {
        const prefix = config.openApi.ui?.swaggerUI?.routePrefix ?? '/docs';
        ignoredPrefixes.push(prefix);
      }

      // ignore scalar if enabled
      const scalarEnabled: boolean = config.openApi.ui?.scalar?.enabled ?? true;
      if (scalarEnabled) {
        const prefix = config.openApi.ui?.scalar?.routePrefix ?? '/api-reference';
        ignoredPrefixes.push(prefix);
      }

      // Ignore authn for health checks
      return ignoredPrefixes.some(prefix => request.url.startsWith(prefix));
    },
  });

  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });
}

// Function to build and configure the Fastify server
export async function buildServer(opts: {
  config: ServiceConfig;
  diContainer: IdentityServiceDIContainer;
}): Promise<FastifyInstance> {
  const { diContainer, config } = opts;

  const fastify = await createOpenApiServer({ config });

  decorateWithContainer(fastify, diContainer);

  await registerIdentityPlugins(fastify, diContainer, config);
  await registerIdentityRoutes(fastify);

  fastify.addHook('onClose', async () => {
    await diContainer.eventLogPublisher.close();
  });

  await fastify.ready();

  return fastify;
}
