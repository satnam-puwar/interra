import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { VerifyOtpPayload, VerifyOtpResponse } from '@domain/interfaces';

const otpRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  const { otpService } = fastify.diContainer;

  fastify.post<{ Body: VerifyOtpPayload; Reply: VerifyOtpResponse }>(
    '/user/signup/verify-otp',
    {
      schema: {
        body: Type.Object({
          email: Type.String({ format: 'email' }),
          otp: Type.String({ pattern: '^\\d{6}$' }),
        }),
        response: {
          200: Type.Object({
            message: Type.String(),
            isVerified: Type.Boolean(),
          }),
        },
      },
    },
    async (request, reply) => {
      const result = await otpService.verifyOtp(request.body);
      reply.send(result);
    },
  );

  fastify.post<{ Body: { email: string } }>(
    '/user/signup/resend-otp',
    {
      schema: {
        body: Type.Object({
          email: Type.String({ format: 'email' }),
        }),
        response: {
          200: Type.Object({
            message: Type.String(),
          }),
        },
      },
    },
    async (request, reply) => {
      await otpService.generateAndSendOtp(request.body.email);
      reply.send({ message: 'A new OTP has been sent to your email.' });
    },
  );

  done();
};

export default otpRoutes;
