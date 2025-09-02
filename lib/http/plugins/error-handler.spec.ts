import { UnprocessableEntityError } from '@intterra/errors';
import { describe, expect, it, vi } from 'vitest';
import { errorHandlerPlugin } from './error-handler';

import {
  BadValueError,
  ConfigurationError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  UniqueConstraintViolationError,
} from '@intterra/errors';
import type { FastifyError } from 'fastify';

function mockReply(): any {
  const reply: any = {
    status: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
  };
  return reply;
}

describe('errorHandlerPlugin', () => {
  it('should handle NotFoundError as 404', () => {
    const error = new NotFoundError('User not found');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(404);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        error: 'Not Found',
        message: 'User not found',
      }),
    );
  });

  it('should handle Fastify validation errors as 400', () => {
    const error: any = { validation: [{ field: 'name' }], message: 'Invalid', log: vi.fn() };
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error, request, reply);

    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation error',
        details: error.validation,
      }),
    );
  });

  it('should handle Fastify errors with statusCode', () => {
    const error: any = {
      statusCode: 401,
      name: 'UnauthorizedError',
      message: 'No token',
      log: vi.fn(),
    };
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error, request, reply);

    expect(reply.status).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        error: 'UnauthorizedError',
        message: 'No token',
      }),
    );
  });

  it('should handle generic errors as 500', () => {
    const error = new Error('Something went wrong');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        error: 'Internal Server Error',
        message: expect.stringContaining('Something went wrong'),
      }),
    );
  });

  it('should handle UnauthorizedError as 401', () => {
    const error = new UnauthorizedError('Authentication required');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Authentication required',
      }),
    );
  });

  it('should handle UnauthorizedError with default message', () => {
    const error = new UnauthorizedError();
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Authentication required',
      }),
    );
  });

  it('should handle ForbiddenError as 403', () => {
    const error = new ForbiddenError('Access denied to this resource');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(403);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Access denied to this resource',
      }),
    );
  });

  it('should handle ForbiddenError with default message', () => {
    const error = new ForbiddenError();
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(403);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Access denied',
      }),
    );
  });

  it('should handle UniqueConstraintViolationError as 409', () => {
    const error = new UniqueConstraintViolationError('Email already exists');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(409);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        error: 'Conflict',
        message: 'Email already exists',
      }),
    );
  });

  it('should handle UniqueConstraintViolationError with default message', () => {
    const error = new UniqueConstraintViolationError();
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(409);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        error: 'Conflict',
        message: 'Resource already exists',
      }),
    );
  });

  it('should handle ConfigurationError as 500 in production', () => {
    const originalEnv = process.env['NODE-ENV'];
    process.env['NODE-ENV'] = 'production';

    const error = new ConfigurationError('Database connection failed');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Service configuration error',
      }),
    );

    process.env['NODE-ENV'] = originalEnv;
  });

  it('should handle ConfigurationError as 500 in development', () => {
    const originalEnv = process.env['NODE-ENV'];
    process.env['NODE-ENV'] = 'development';

    const error = new ConfigurationError('Database connection failed');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Database connection failed',
      }),
    );

    process.env['NODE-ENV'] = originalEnv;
  });

  it('should handle ConfigurationError with default message', () => {
    const originalEnv = process.env['NODE-ENV'];
    process.env['NODE-ENV'] = 'development';

    const error = new ConfigurationError();
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Configuration error occurred',
      }),
    );

    process.env['NODE-ENV'] = originalEnv;
  });

  it('should handle BadValueError as 400', () => {
    const error = new BadValueError('Invalid value provided');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Invalid value provided',
      }),
    );
  });

  it('should handle BadValueError with default message', () => {
    const error = new BadValueError();
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Invalid value provided',
      }),
    );
  });

  it('should handle UnprocessableEntityError as 422', () => {
    const error = new UnprocessableEntityError('Semantic error');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(422);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Semantic error',
      }),
    );
  });

  it('should handle generic error with generic message in production', () => {
    const originalEnv = process.env['NODE-ENV'];
    process.env['NODE-ENV'] = 'production';

    const error = new Error('Sensitive info');
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error as FastifyError, request, reply);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'An unexpected error occurred',
      }),
    );

    process.env['NODE-ENV'] = originalEnv;
  });
});
