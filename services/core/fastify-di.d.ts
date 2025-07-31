/* v8 ignore start */
import type { CoreAPIDIContainer } from './di';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: CoreAPIDIContainer;
  }
  interface FastifyRequest {
    diContainer: CoreAPIDIContainer;
  }
}