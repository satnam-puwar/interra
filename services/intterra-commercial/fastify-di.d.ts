import type { IntterraCommercialAPIDIContainer } from './di';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: IntterraCommercialAPIDIContainer;
  }
  interface FastifyRequest {
    diContainer: IntterraCommercialAPIDIContainer;
  }
}