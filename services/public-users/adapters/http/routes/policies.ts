import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// Define the policies routes for the Fastify server.
const policiesRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Extract the policiesService from the Fastify DI container.
  const { policiesService } = fastify.diContainer;
  function getValidLanguage(lang: string | null | undefined): string {
    // Handle null, 'null', empty string, or undefined
    if (lang === null || lang === 'null' || lang === '' || lang === undefined) {
      return 'en';
    }

    // Allow whitespace as-is (specific edge case requirement)
    if (lang.trim() === '' && lang.length > 0) {
      return lang;
    }

    // Validate language format: should be letters, optionally with dash and more letters
    // Examples: en, es, fr, en-US, en-GB, fr-CA
    // Also reject purely numeric strings like '123'
    const languageRegex = /^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/;

    return languageRegex.test(lang) ? lang : 'en';
  }
  // GET /policies/:type?lang=en - fetch a specific policy by type and language
  fastify.get<{
    Params: { type: string };
    Querystring: { lang?: string | null };
  }>(
    '/:type',
    {
      schema: {
        description:
          'Fetch a specific policy by type and language. If no language is specified or an invalid language is provided, defaults to English.',
        summary: 'Get policy by type and language',
        tags: ['Policies'],
      },
    },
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
    },
  );

  // GET /policies - fetch all policies (also add error handling here)
  fastify.get(
    '/',
    {
      schema: {
        description: 'Fetch all available policies across all types and languages',
        summary: 'Get all policies',
        tags: ['Policies'],
      },
    },
    async (request, reply) => {
      try {
        const policies = await policiesService.getAllPolicies();
        return reply.code(200).send(policies);
      } catch (error) {
        request.log.error(error, 'Error fetching all policies');
        return reply.code(500).send({ message: 'Internal server error' });
      }
    },
  );
};

export default policiesRoutes;
