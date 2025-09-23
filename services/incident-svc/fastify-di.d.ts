/* v8 ignore start */
import type { IncidentServiceDIContainer } from './di';

declare module 'fastify' {
  interface FastifyInstance {
    diContainer: IncidentServiceDIContainer;
  }
  interface FastifyRequest {
    diContainer: IncidentServiceDIContainer;
  }
}
