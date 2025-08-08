import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// Define the policies routes for the Fastify server.
const policiesRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Extract the policiesService from the Fastify DI container.
  const { policiesService } = fastify.diContainer;
  function getValidLanguage(lang: string | null | undefined): string {
    return (lang === null || lang === 'null' || lang === '') ? 'en' : (lang ?? 'en');
  }
  // GET /policies/:type?lang=en - fetch a specific policy by type and language
  fastify.get<{
    Params: { type: string };
    Querystring: { lang?: string | null };
  }>(
    '/:type',
    async (request, reply) => {
      const { type } = request.params;
      const language = getValidLanguage(request.query.lang);
      try {
        const policy = await policiesService.getLatestPolicy(type, language);
        if (!policy) {
          return reply.code(404).send({ message: 'Policy not found' });
        }
        return reply.code(200).send(policy);
      } catch (error) {
        request.log.error(error, 'Error fetching policy');
        return reply.code(500).send({ message: 'Internal server error' });
      }
    }
  );

  // GET /policies - fetch all policies (also add error handling here)
  fastify.get('/', async (request, reply) => {
    try {
      const policies = await policiesService.getAllPolicies();
      return reply.code(200).send(policies);
    } catch (error) {
      request.log.error(error, 'Error fetching all policies');
      return reply.code(500).send({ message: 'Internal server error' });
    }
  });
};

export default policiesRoutes;
