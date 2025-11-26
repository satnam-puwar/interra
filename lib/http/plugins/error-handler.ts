import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import {
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConfigurationError,
  UniqueConstraintViolationError,
  BadValueError,
  UnprocessableEntityError,
  IncorrectCurrentPasswordError,
  GoneError,
} from '@intterra/errors';

interface ErrorResponse {
  statusCode: number;
  error: string;
  message: string;
  details?: Record<string, unknown>;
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

  if (error instanceof IncorrectCurrentPasswordError) {
    return {
      statusCode: 409,
      error: 'Conflict',
      message: error.message || 'Incorrect current password',
    };
  }

  // 422 Unprocessable Entity: semantic errors like 'same email' input
  if (error instanceof UnprocessableEntityError) {
    return {
      statusCode: 422,
      error: 'Unprocessable Entity',
      message: error.message || 'Request could not be processed',
    };
  }

  if (error instanceof ConfigurationError) {
    return {
      statusCode: 500,
      error: 'Internal Server Error',
      message:
        process.env.NODE_ENV === 'production'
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

  if (error instanceof GoneError) {
    return {
      statusCode: 410,
      error: 'Gone',
      message: error.message || 'The requested resource is no longer available',
    };
  }

  // Default to 500 Internal Server Error for unhandled errors
  return {
    statusCode: 500,
    error: 'Internal Server Error',
    message:
      process.env.NODE_ENV === 'production'
        ? 'An unexpected error occurred'
        : error.message || 'An unknown error occurred',
  };
}

/**
 * Error handler middleware for Fastify
 */
export function errorHandlerPlugin(error: FastifyError, request: FastifyRequest, reply: FastifyReply): void {
  request.log.error(error);

  if (error.validation) {
    reply.status(400).send({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation error',
      details: error.validation,
    });
    return;
  }

  if ('statusCode' in error && typeof error.statusCode === 'number') {
    reply.status(error.statusCode).send({
      statusCode: error.statusCode,
      error: error.name || 'Error',
      message: error.message,
    });
    return;
  }

  const errorResponse = mapErrorToResponse(error);
  // Include stack details in non-production environments for easier debugging in tests
  const payload: ErrorResponse & { details?: unknown } = { ...errorResponse };
  if (errorResponse.statusCode === 500 && process.env.NODE_ENV !== 'production') {
    payload.details = { stack: (error as Error).stack };
  }
  reply.status(errorResponse.statusCode).send(payload);
}
