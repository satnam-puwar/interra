import type { IDatabaseService } from '@domain/interfaces';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IServiceBusConsumer } from '@src/messaging/service-bus-consumer.interface';

export const key = 'health.check-readiness' as const;

export type Request = Record<string, never>; // Empty request

export type Response = {
  status: string;
  checks: {
    database: string;
    serviceBus?: string;
  };
  timestamp: string;
  statusCode: number;
};

export type Deps = {
  databaseService: IDatabaseService;
  serviceBusConsumer?: IServiceBusConsumer;
};

export class CheckReadiness implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async () => {
    const { databaseService, serviceBusConsumer } = this.deps;
    
    let isReady = true;
    let databaseStatus = 'healthy';
    let serviceBusStatus: string | undefined;

    // Test database connection
    try {
      const dbIsHealthy = await databaseService.isHealthy();
      if (!dbIsHealthy) {
        databaseStatus = 'unhealthy';
        isReady = false;
      }
    } catch (error) {
      databaseStatus = 'unhealthy';
      isReady = false;
    }

    // Check Service Bus consumer health if it exists
    if (serviceBusConsumer != null) {
      const serviceBusHealth = serviceBusConsumer.healthCheck();
      serviceBusStatus = serviceBusHealth.healthy ? 'healthy' : 'unhealthy';

      // If Service Bus is configured, it has to be healthy for readiness
      if (!serviceBusHealth.healthy) {
        isReady = false;
      }
    }

    const status = isReady ? 'ready' : 'not ready';
    const statusCode = isReady ? 200 : 503;

    return {
      status,
      checks: {
        database: databaseStatus,
        ...(serviceBusStatus != null && { serviceBus: serviceBusStatus }),
      },
      timestamp: new Date().toISOString(),
      statusCode,
    };
  };
}

// Factory function
export const makeCheckReadiness = (deps: Deps): CheckReadiness => new CheckReadiness(deps);
