/* v8 ignore start */
import type { EventLogServiceDIContainer } from './di';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: EventLogServiceDIContainer;
  }
  interface FastifyRequest {
    diContainer: EventLogServiceDIContainer;
  }
}
