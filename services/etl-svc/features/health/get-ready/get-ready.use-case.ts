import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IJobScheduler } from '@domain/ports';

export const key = 'health.getReady' as const;

export type Deps = {
  jobScheduler: IJobScheduler;
};

export type Response = {
  ready: boolean;
  checks: Record<string, 'healthy' | 'unhealthy'>;
};

export class GetReadyUseCase implements KeyedUseCase<Ctx, typeof key, void, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, void, Response> = async (ctx, _request) => {
    const { jobScheduler } = this.deps;

    const checks: Record<string, 'healthy' | 'unhealthy'> = {
      jobScheduler: 'healthy',
    };
    const { logger } = ctx;

    try {
      // Check if job scheduler is connected and healthy
      const isHealthy = await jobScheduler.isHealthy();
      if (isHealthy === false) {
        logger.error('Job scheduler health check reported unhealthy');
        checks.jobScheduler = 'unhealthy';
      }
    } catch (err) {
      logger.error('Job scheduler health check failed', { error: err });
      checks.jobScheduler = 'unhealthy';
    }

    const ready = Object.values(checks).every(status => status === 'healthy');

    return {
      ready,
      checks,
    };
  };
}

export const makeGetReadyUseCase = (deps: Deps): GetReadyUseCase => new GetReadyUseCase(deps);
