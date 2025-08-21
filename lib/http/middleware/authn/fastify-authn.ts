import {
  ConfigurationError,
  UnauthorizedError,
} from "@intterra/errors";
import * as dotenv from "dotenv";
import type {
  FastifyPluginCallback,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import fp from "fastify-plugin";
import jwt from "jsonwebtoken";
import type {
  AppTokenPayload,
  FastifyAuthnPluginOptions,
} from "./fastify-authn.types";

dotenv.config();
const jwtSecret = process.env.JWT_SECRET;

export function getAuthenticatedUser(request: FastifyRequest): AppTokenPayload {
  if (!request.userPayload) {
    throw new UnauthorizedError("User not authenticated");
  }
  return request.userPayload;
}

const plugin: FastifyPluginCallback<FastifyAuthnPluginOptions> = (
  fastify,
  opts,
  done
) => {
  const {
    hook = "onRequest",
    ignoreRoute = (_: FastifyRequest): boolean => false,
  } = opts;

  function checkAuthentication(
    request: FastifyRequest,
    _reply: FastifyReply
  ): void {
    if (ignoreRoute?.(request) === true) {
      return;
    }

    // Handle nullable boolean explicitly for strict-boolean-expressions
    const skipAuth = request.routeOptions?.config?.skipAuth ?? false;
    if (skipAuth) {
      return;
    }

    if (jwtSecret === undefined || jwtSecret === "") {
      throw new ConfigurationError("JWT_SECRET must be set");
    }

    const authHeader = request.headers.authorization;

    if (authHeader == null) {
      throw new UnauthorizedError("Authorization header is missing");
    }

    if (!authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedError(
        "Authorization header must start with Bearer"
      );
    }

    const token = authHeader.slice(7); // Remove 'Bearer ' prefix

    try {
      // Forcing type safety because we check for undefined above
      const payload = jwt.verify(token, jwtSecret!) as AppTokenPayload;

      if (
        !payload.sessionId ||
        !payload.externalAuthUserId ||
        payload.userId === undefined
      ) {
        throw new UnauthorizedError("Invalid token payload");
      }

      request.userPayload = payload;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedError("Access token has expired");
      }
      if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedError("Invalid access token");
      }

      console.error("JWT verification error:", error);
      throw new UnauthorizedError("Authentication failed");
    }
  }

  // Decorate request with userPayload if not already present
  if (!fastify.hasRequestDecorator("userPayload")) {
    fastify.decorateRequest("userPayload", undefined);
  }

  // register the hook
  fastify.addHook(hook, checkAuthentication);
  done();
};

export default fp(plugin, {
  name: "fastify-authn",
});
