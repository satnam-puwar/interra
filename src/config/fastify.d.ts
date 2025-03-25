import type { CoreAPIDIContainer } from './core-api-container';

declare module 'fastify' {
  interface FastifyInstance {
    coreAPIDIContainer: CoreAPIDIContainer;
  }
  interface FastifyRequest {
    coreAPIDIContainer: CoreAPIDIContainer;
  }
}