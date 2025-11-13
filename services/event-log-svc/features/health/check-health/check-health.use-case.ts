import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';

export const key = 'health.check' as const;

export type Request = Record<string, never>; // Empty request

export type Response = {
  status: string;
  service: string;
  version: string;
  timestamp: string;
};

export type Deps = Record<string, never>; // No dependencies

export class CheckHealth implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async () => {
    return {
      status: 'healthy',
      service: 'event-log-svc',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
    };
  };
}

// Factory function
export const makeCheckHealth = (deps: Deps): CheckHealth => new CheckHealth(deps);
