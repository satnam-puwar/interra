/* v8 ignore start */
import type { IntterraCommercialAPIDIContainer } from './di';
import type { AppTokenPayload } from '@intterra/http';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: IntterraCommercialAPIDIContainer;
  }
  interface FastifyRequest {
    diContainer: IntterraCommercialAPIDIContainer;
    userPayload?: AppTokenPayload;
  }
}