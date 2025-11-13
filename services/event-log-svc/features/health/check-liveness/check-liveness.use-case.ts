import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';

export const key = 'health.check-liveness' as const;

export type Request = Record<string, never>; // Empty request

export type Response = {
  status: string;
  uptimeSeconds: number;
  timestamp: string;
};

export type Deps = Record<string, never>; // No dependencies

export class CheckLiveness implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async () => {
    return {
      status: 'alive',
      uptimeSeconds: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  };
}

// Factory function
export const makeCheckLiveness = (deps: Deps): CheckLiveness => new CheckLiveness(deps);
