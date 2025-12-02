import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import type { IServiceBusConsumer } from '@domain/interfaces';

export const key = 'health.getReady' as const;

export type Deps = {
  dbService: IDatabaseService;
  serviceBusConsumer?: IServiceBusConsumer | undefined;
};

export type CheckStatus = 'healthy' | 'unhealthy';

export type ReadyChecks = {
  database: CheckStatus;
  serviceBus: CheckStatus;
};

export type Response = {
  ready: boolean;
  checks: ReadyChecks;
};

export class GetReadyUseCase implements KeyedUseCase<Ctx, typeof key, void, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, void, Response> = async (ctx, _request) => {
    const { dbService, serviceBusConsumer } = this.deps;

    const checks: ReadyChecks = {
      serviceBus: 'healthy',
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

    try {
      if (serviceBusConsumer != null) {
        const status = serviceBusConsumer.healthCheck();
        if (status.healthy === false) {
          logger.error('Service Bus health check reported unhealthy');
          checks.serviceBus = 'unhealthy';
        }
      }
    } catch (err) {
      logger.error('Service Bus health check failed', { error: err });
      checks.serviceBus = 'unhealthy';
    }

    const ready = checks.database === 'healthy' && checks.serviceBus === 'healthy';

    return {
      ready,
      checks,
    };
  };
}

export const makeGetReadyUseCase = (deps: Deps): GetReadyUseCase => new GetReadyUseCase(deps);
