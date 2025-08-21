/* v8 ignore start */
import type { IdentityServiceDIContainer } from './di';
import type { AppTokenPayload } from '@intterra/http';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: IdentityServiceDIContainer;
  }
  interface FastifyRequest {
    diContainer: IdentityServiceDIContainer;
    userPayload?: AppTokenPayload;
  }
}
