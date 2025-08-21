/* v8 ignore start */
import type { Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import type { IdentityServiceDIContainer } from './di';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: IdentityServiceDIContainer;
  }
  interface FastifyRequest {
    diContainer: IdentityServiceDIContainer;
    userPayload?: AppTokenPayload;
    principal?: Principal;
  }
}