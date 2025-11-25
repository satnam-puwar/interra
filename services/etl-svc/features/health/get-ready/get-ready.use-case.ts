import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { ITemporalClient } from '@domain/ports';

export const key = 'health.getReady' as const;

export type Deps = {
  temporalClient: ITemporalClient;
};

export type Response = {
  ready: boolean;
  checks: Record<string, 'healthy' | 'unhealthy'>;
};

export class GetReadyUseCase implements KeyedUseCase<Ctx, typeof key, void, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, void, Response> = async (ctx, _request) => {
    const { temporalClient } = this.deps;

    const checks: Record<string, 'healthy' | 'unhealthy'> = {
      temporal: 'healthy',
    };
    const { logger } = ctx;

    try {
      // Check if Temporal client is connected by attempting to use it
      const isHealthy = await temporalClient.isHealthy();
      if (isHealthy === false) {
        logger.error('Temporal client health check reported unhealthy');
        checks.temporal = 'unhealthy';
      }
    } catch (err) {
      logger.error('Temporal client health check failed', { error: err });
      checks.temporal = 'unhealthy';
    }

    const ready = Object.values(checks).every(status => status === 'healthy');

    return {
      ready,
      checks,
    };
  };
}

export const makeGetReadyUseCase = (deps: Deps): GetReadyUseCase => new GetReadyUseCase(deps);
