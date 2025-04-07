import type { FastifyError, FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';
import { NotFoundError } from '@intterra/errors';
import fastifyPlugin from 'fastify-plugin';

interface ErrorResponse {
  statusCode: number;
  error: string;
  message: string;
  details?: Record<string, any>;
}

/**
 * Maps domain errors directly to appropriate HTTP responses
 */
function mapErrorToResponse(error: Error): ErrorResponse {
  // Handle domain-specific errors
  if (error instanceof NotFoundError) {
    return {
      statusCode: 404,
      error: 'Not Found',
      message: error.message || 'Entity not found',
    };
  }

  // Default to 500 Internal Server Error for unhandled errors
  return {
    statusCode: 500,
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production'
      ? 'An unexpected error occurred'
      : error.message || 'An unknown error occurred',
  };
}

/**
 * Error handler middleware for Fastify
 */
function errorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
): FastifyReply {
  request.log.error(error);

  // Handle validation errors from Fastify's validation system
  if (error.validation) {
    return reply.status(400).send({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation error',
      details: error.validation,
    });
  }

  // Handle Fastify's built-in errors that already have statusCode
  if ('statusCode' in error && typeof error.statusCode === 'number') {
    return reply.status(error.statusCode).send({
      statusCode: error.statusCode,
      error: error.name || 'Error',
      message: error.message,
    });
  }

  const errorResponse = mapErrorToResponse(error);
  return reply.status(errorResponse.statusCode).send(errorResponse);
}

/**
 * A Fastify plugin that registers the error handler
 */
export const errorHandlerPlugin: FastifyPluginCallback = (fastify) => {
  fastify.setErrorHandler(errorHandler);
};

// export default fastifyPlugin(errorHandlerPlugin, { name: 'error-handler' });