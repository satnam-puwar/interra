import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';

export const key = 'health.check' as const;

export type Request = Record<string, never>;

export type Response = {
  status: 'ok';
  service: string;
  timestamp: string;
};

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export type Deps = {};

export class HealthCheck implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(_deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async () => {
    return {
      status: 'ok',
      service: 'etl-svc',
      timestamp: new Date().toISOString(),
    };
  };
}

export const makeHealthCheck = (deps: Deps): HealthCheck => new HealthCheck(deps);
