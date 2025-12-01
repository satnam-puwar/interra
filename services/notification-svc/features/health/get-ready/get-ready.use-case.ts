import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';

export const key = 'health.getReady' as const;

export type Deps = {
  dbService: IDatabaseService;
};

export type Response = {
  ready: boolean;
  checks: Record<string, 'healthy' | 'unhealthy'>;
};

export class GetReadyUseCase implements KeyedUseCase<Ctx, typeof key, void, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, void, Response> = async (ctx, _request) => {
    const { dbService } = this.deps;

    const checks: Record<string, 'healthy' | 'unhealthy'> = {
      database: 'healthy',
    };
    const { logger } = ctx;

    try {
      const dbResult = await dbService.isHealthy();

      if (dbResult === false) {
        logger.error('Database health check reported unhealthy');
        checks.database = 'unhealthy';
      }
    } catch (err) {
      logger.error('Database health check failed', { error: err });
      checks.database = 'unhealthy';
    }

    const ready = Object.values(checks).every(status => status === 'healthy');

    return {
      ready,
      checks,
    };
  };
}

export const makeGetReadyUseCase = (deps: Deps): GetReadyUseCase => new GetReadyUseCase(deps);
