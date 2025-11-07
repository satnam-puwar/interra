import { Type } from '@sinclair/typebox';

/**
 * Standard error response schema that matches the error handler structure
 */
export const errorResponseSchema = Type.Object({
  statusCode: Type.Number(),
  error: Type.String(),
  message: Type.String(),
  details: Type.Optional(Type.Record(Type.String(), Type.Any())),
});

/**
 * Pre-defined error response schemas for common HTTP errors
 */
export const errorResponseSchemas = {
  400: Type.Object({
    statusCode: Type.Literal(400),
    error: Type.Literal('Bad Request'),
    message: Type.String(),
    details: Type.Optional(Type.Record(Type.String(), Type.Any())),
  }),

  401: Type.Object({
    statusCode: Type.Literal(401),
    error: Type.Literal('Unauthorized'),
    message: Type.String(),
  }),

  403: Type.Object({
    statusCode: Type.Literal(403),
    error: Type.Literal('Forbidden'),
    message: Type.String(),
  }),

  404: Type.Object({
    statusCode: Type.Literal(404),
    error: Type.Literal('Not Found'),
    message: Type.String(),
  }),

  409: Type.Object({
    statusCode: Type.Literal(409),
    error: Type.Literal('Conflict'),
    message: Type.String(),
  }),

  500: Type.Object({
    statusCode: Type.Literal(500),
    error: Type.Literal('Internal Server Error'),
    message: Type.String(),
  }),

  502: Type.Object({
    statusCode: Type.Literal(502),
    error: Type.Literal('Bad Gateway'),
    message: Type.String(),
  }),
};
