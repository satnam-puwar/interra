/* v8 ignore start */
import type { IdentityServiceDIContainer } from './di';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: IdentityServiceDIContainer;
  }
  interface FastifyRequest {
    diContainer: IdentityServiceDIContainer;
  }
}
