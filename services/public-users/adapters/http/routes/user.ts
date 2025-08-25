import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { transformUserToDTO } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UpdateUserPayload } from '@domain/interfaces';

// Schema for the user profile JSON response (metadata at top-level; non-metadata in attributes)
const userProfileResponseSchema = Type.Object({
  id: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  attributes: Type.Object({
    email: Type.String({ format: 'email' }),
    firstName: Type.String(),
    lastName: Type.String(),
    fullName: Type.String(),
    isActive: Type.Boolean(),
    lastLoginAt: Type.Optional(Type.Union([Type.String({ format: 'date-time' }), Type.Null()])),
  }),
});

const updateUserProfileBodySchema = Type.Object({
  firstName: Type.Optional(Type.String()),
  lastName: Type.Optional(Type.String()),
});

const updateEmailBodySchema = Type.Object({
  email: Type.String({ format: 'email' }),
});

const verifyEmailBodySchema = Type.Object({
  email: Type.String({ format: 'email' }),
  otp: Type.String(),
});

// Delete profile endpoint intentionally takes no request body per API contract

const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  const { userService } = fastify.diContainer;

  /**
   * GET /user/profile
   *
   * Retrieves the profile information for the authenticated user.
   * This endpoint should be protected by an authentication middleware that
   * attaches the user's information (e.g., user ID) to the request object.
   */
  fastify.get(
    '/profile',
    {
      // preHandler: [fastify.authenticate], // Authentication middleware should be added here
      schema: {
        description: 'Get user profile information',
        tags: ['User'],
        summary: "Retrieves the authenticated user's profile",
        response: {
          200: userProfileResponseSchema,
          404: Type.Object({ message: Type.String() }),
          401: Type.Object({ message: Type.String() }),
        },
      },
    },
    async (request, reply) => {
      try {
        // In a real application, the user ID would come from the authenticated request,
        // for example: const userId = request.user.id;
        // Extract token from Authorization header and verify it to obtain the user id.
        const auth = (request.headers.authorization ?? '') as string;
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (!token) {
          return reply.code(401).send({ message: 'Unauthorized' });
        }

        const payload = await userService.verifyAccessToken(token);
        const user = await userService.getById(new UUID(payload.userId));

        if (!user) {
          return reply.code(404).send({ message: 'User not found' });
        }

        const dto = transformUserToDTO(user);
        return reply.code(200).send({
          id: dto.id,
          createdAt: dto.createdAt,
          updatedAt: dto.updatedAt,
          attributes: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            fullName: dto.fullName,
            isActive: dto.isActive,
            lastLoginAt: dto.lastLoginAt ?? null,
          },
        });
      } catch (error) {
        request.log.error(error, 'Error fetching user profile');
        // The global error handler will catch this and format the response
        throw error;
      }
    },
  );

  // DELETE /profile
  fastify.delete('/profile', {
    schema: {
      description: 'Permanently delete the authenticated user account. Idempotent.',
      summary: 'Delete authenticated user account',
      tags: ['User'],
      response: {
        204: Type.Null(),
        401: Type.Object({ message: Type.String() }),
      },
    },
    async handler(request, reply) {
      try {
        const authHeader = request.headers.authorization ?? '';
        const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!accessToken) return reply.code(401).send({ message: 'Unauthorized' });

        const payload = await userService.verifyAccessToken(accessToken);
        await userService.deleteUserAccount(new UUID(payload.userId), accessToken);

        return reply.code(204).send();
      } catch (error) {
        request.log.error({ err: error }, 'Error deleting user account');
        throw error;
      }
    },
  });

  fastify.put<{ Body: UpdateUserPayload }>(
    '/profile',
    {
      // preHandler: [fastify.authenticate], // Authentication middleware should be added here
      schema: {
        body: updateUserProfileBodySchema,
        response: {
          200: userProfileResponseSchema,
          404: Type.Object({ message: Type.String() }),
          401: Type.Object({ message: Type.String() }),
        },
      },
    },
    async (request, reply) => {
      try {
        // Extract token from Authorization header and verify it to obtain the user id.
        const auth = (request.headers.authorization ?? '') as string;
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (!token) {
          return reply.code(401).send({ message: 'Unauthorized' });
        }

        const payload = await userService.verifyAccessToken(token);

        const updatedUser = await userService.updateUserProfile(
          new UUID(payload.userId),
          request.body,
        );
        const dto = transformUserToDTO(updatedUser);
        return reply.code(200).send({
          id: dto.id,
          createdAt: dto.createdAt,
          updatedAt: dto.updatedAt,
          attributes: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            fullName: dto.fullName,
            isActive: dto.isActive,
            lastLoginAt: dto.lastLoginAt ?? null,
          },
        });
      } catch (error) {
        request.log.error(error, 'Error updating user profile');
        throw error;
      }
    },
  );

  // PUT /profile/email
  fastify.put(
    '/profile/email',
    {
      schema: {
        body: updateEmailBodySchema,
        response: {
          202: Type.Object({ message: Type.String() }),
          400: Type.Object({ message: Type.String() }),
          401: Type.Object({ message: Type.String() }),
        },
      },
    },
    async (request, reply) => {
      try {
        const auth = (request.headers.authorization ?? '') as string;
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (!token) return reply.code(401).send({ message: 'Unauthorized' });

        const payload = await userService.verifyAccessToken(token);
        const userId = new UUID(payload.userId);

        const body = request.body as { email: string };
        await userService.initiateEmailChange(userId, body.email);

        return reply.code(202).send({ message: 'Verification email sent to new address' });
      } catch (error) {
        request.log.error(error, 'Error initiating email change');
        throw error;
      }
    },
  );

  // POST /profile/email/verify
  fastify.post(
    '/profile/email/verify',
    {
      schema: {
        body: verifyEmailBodySchema,
        response: {
          200: userProfileResponseSchema,
          400: Type.Object({ message: Type.String() }),
          401: Type.Object({ message: Type.String() }),
        },
      },
    },
    async (request, reply) => {
      try {
        const body = request.body as { email: string; otp: string };

        // For safety, require authentication to confirm email change
        const auth = (request.headers.authorization ?? '') as string;
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (!token) return reply.code(401).send({ message: 'Unauthorized' });

        const payload = await userService.verifyAccessToken(token);
        const userId = new UUID(payload.userId);

        await userService.confirmEmailChange(userId, body.email, body.otp);

        const updated = await userService.getById(userId);
        const dto = transformUserToDTO(updated!);
        return reply.code(200).send({
          id: dto.id,
          createdAt: dto.createdAt,
          updatedAt: dto.updatedAt,
          attributes: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            fullName: dto.fullName,
            isActive: dto.isActive,
            lastLoginAt: dto.lastLoginAt ?? null,
          },
        });
      } catch (error) {
        request.log.error(error, 'Error verifying email change');
        throw error;
      }
    },
  );

  // GET /profile/email/verify?token=...
  fastify.get(
    '/profile/email/verify',
    {
      schema: {
        querystring: Type.Object({ token: Type.String() }),
        response: { 200: userProfileResponseSchema, 400: Type.Object({ message: Type.String() }) },
      },
    },
    async (request, reply) => {
      try {
        const { token } = request.query as { token?: string };
        // Explicitly handle undefined/null and empty-string to satisfy strict-boolean-expressions
        if (typeof token !== 'string' || token.trim() === '') {
          return reply.code(400).send({ message: 'Token required' });
        }

        const updated = await userService.confirmEmailChangeWithToken(token);
        const dto = transformUserToDTO(updated);
        return reply.code(200).send({
          id: dto.id,
          createdAt: dto.createdAt,
          updatedAt: dto.updatedAt,
          attributes: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            fullName: dto.fullName,
            isActive: dto.isActive,
            lastLoginAt: dto.lastLoginAt ?? null,
          },
        });
      } catch (err) {
        request.log.error(err, 'Error confirming email via token');
        throw err;
      }
    },
  );
  done();
};

export default userRoutes;
