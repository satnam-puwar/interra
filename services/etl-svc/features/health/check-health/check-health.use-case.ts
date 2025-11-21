import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';

export const key = 'health.check' as const;

export type Request = Record<string, never>;

export type Response = {
  status: 'ok';
  service: string;
  timestamp: string;
};

export type Deps = {};

export class HealthCheck implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  // eslint-disable-next-line @typescript-eslint/no-useless-constructor, @typescript-eslint/no-empty-function
  constructor(_deps: Deps) {}

  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/class-methods-use-this
  handle: Handler<Ctx, Request, Response> = async () => {
    return {
      status: 'ok',
      service: 'etl-svc',
      timestamp: new Date().toISOString(),
    };
  };
}

export const makeHealthCheck = (deps: Deps): HealthCheck => new HealthCheck(deps);
