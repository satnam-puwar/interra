import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import {
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConfigurationError,
  UniqueConstraintViolationError,
  BadValueError,
  UnprocessableEntityError
} from '@intterra/errors';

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

  if (error instanceof UnauthorizedError) {
    return {
      statusCode: 401,
      error: 'Unauthorized',
      message: error.message || 'Authentication required',
    };
  }

  if (error instanceof ForbiddenError) {
    return {
      statusCode: 403,
      error: 'Forbidden',
      message: error.message || 'Access denied',
    };
  }

  if (error instanceof UniqueConstraintViolationError) {
    return {
      statusCode: 409,
      error: 'Conflict',
      message: error.message || 'Resource already exists',
    };
  }

  // 422 Unprocessable Entity: semantic errors like 'same email' input
  try {
    if (error instanceof UnprocessableEntityError) {
      return {
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: error.message || 'Request could not be processed',
      };
    }
  } catch (_e) {
    // ignore if import fails — fallthrough to default
  }

  if (error instanceof ConfigurationError) {
    return {
      statusCode: 500,
      error: 'Internal Server Error',
      message:
        process.env['NODE-ENV'] === 'production'
          ? 'Service configuration error'
          : error.message || 'Configuration error occurred',
    };
  }

  if (error instanceof BadValueError) {
    return {
      statusCode: 400,
      error: 'Bad Request',
      message: error.message || 'Invalid value provided',
    };
  }

  // Default to 500 Internal Server Error for unhandled errors
  return {
    statusCode: 500,
    error: 'Internal Server Error',
    message:
      process.env['NODE-ENV'] === 'production'
        ? 'An unexpected error occurred'
        : error.message || 'An unknown error occurred',
  };
}

/**
 * Error handler middleware for Fastify
 */
export function errorHandlerPlugin(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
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
