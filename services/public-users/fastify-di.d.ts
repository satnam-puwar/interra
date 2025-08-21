import type { PublicUsersAPIDIContainer } from './di';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: PublicUsersAPIDIContainer;
  }
  interface FastifyRequest {
    diContainer: PublicUsersAPIDIContainer;
  }
}
