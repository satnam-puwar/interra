import { describe, it, expect, vi } from 'vitest';
import { errorHandlerPlugin } from './error-handler';
import { NotFoundError } from '@intterra/errors';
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
      })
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
      })
    );
  });

  it('should handle Fastify errors with statusCode', () => {
    const error: any = { statusCode: 401, name: 'UnauthorizedError', message: 'No token', log: vi.fn() };
    const request: any = { log: { error: vi.fn() } };
    const reply = mockReply();

    errorHandlerPlugin(error, request, reply);

    expect(reply.status).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        error: 'UnauthorizedError',
        message: 'No token',
      })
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
      })
    );
  });
});
