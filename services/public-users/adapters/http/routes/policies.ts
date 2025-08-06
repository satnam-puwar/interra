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
    '/policies/:type',
    async (request, reply) => {
      const { type } = request.params;
      const language = getValidLanguage(request.query.lang);
      const policy = await policiesService.getLatestPolicy(type, language);
      if (!policy) {
        return reply.code(404).send({ message: 'Policy not found' });
      }
      return reply.code(200).send(policy);
    }
  );

  // GET /policies - fetch all policies
  fastify.get('/policies', async (_request, reply) => {
    const policies = await policiesService.getAllPolicies();
    return reply.code(200).send(policies);
  });
};

export default policiesRoutes;
