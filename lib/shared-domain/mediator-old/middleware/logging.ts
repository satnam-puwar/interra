import type { Ctx, Middleware } from '../mediator.types';

export const logging: Middleware<Ctx> = async (ctx, req, next) => {
  const started = Date.now();
  const { principal, logger } = ctx;
  const userId = principal.authenticated == true ? principal.userId.attributes.value : 'anonymous';
  const tenantId =
    principal.authenticated == true ? principal.tenantId.attributes.value : 'unknown-tenant';

  logger.info(`performing request`, { userId, tenantId, request: req });

  try {
    const res = await next();
    const duration = Date.now() - started;
    logger.info(`request completed`, {
      userId,
      tenantId,
      response: res,
      duration,
    });
    return res;
  } catch (err) {
    logger.error(`request failed`, { userId, tenantId, error: err });
    throw err;
  }
};

export const slowRequestLogger =
  (opts: { slowRequestThresholdMs: number } = { slowRequestThresholdMs: 400 }): Middleware<Ctx> =>
  async (ctx, req, next) => {
    const started = Date.now();
    const { principal, logger } = ctx;
    const userId =
      principal.authenticated == true ? principal.userId.attributes.value : 'anonymous';
    const tenantId =
      principal.authenticated == true ? principal.tenantId.attributes.value : 'unknown-tenant';

    const res = await next();
    const duration = Date.now() - started;

    const { slowRequestThresholdMs } = opts;
    if (duration > slowRequestThresholdMs) {
      logger.warn(`slow request detected`, {
        userId,
        tenantId,
        duration,
        threshold: slowRequestThresholdMs,
        request: req,
      });
    }
    return res;
  };
