import type { KeyedUseCase, ReqOf, ResOf } from './use-case';
import type { Middleware } from './middleware';

export class Mediator<
  TContext,
  K extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  M extends { [P in K]: KeyedUseCase<TContext, P, any, any> },
> {
  private readonly registry = new Map<K, M[K]>();
  private readonly middleware: Array<Middleware<TContext, K, M>> = [];

  constructor(opts?: {
    useCases?: ReadonlyArray<M[K]>;
    middleware?: ReadonlyArray<Middleware<TContext, K, M>>;
  }) {
    opts?.useCases?.forEach(uc => this.register(uc));
    opts?.middleware?.forEach(mw => this.use(mw));
  }

  register<const Key extends K>(uc: M[Key]): this {
    // uc.key is Key, which is a subtype of K, so this.registry.set(uc.key as K, uc) is valid.
    // The 'as K' is needed to satisfy the type checker.
    // The 'const' modifier on Key ensures that the type of uc.key is not widened to string, which allows us to maintain the specific key type in the registry.
    this.registry.set(uc.key as K, uc);
    return this;
  }

  use(mw: Middleware<TContext, K, M>): this {
    this.middleware.push(mw);
    return this;
  }

  keys(): ReadonlyArray<K> {
    return Array.from(this.registry.keys());
  }

  async execute<Key extends K>(
    key: Key,
    ctx: TContext,
    ...args: ReqOf<M[Key]> extends void ? [] : [ReqOf<M[Key]>]
  ): Promise<ResOf<M[Key]>> {
    const uc = this.registry.get(key);
    if (!uc) throw new Error(`No use case registered for '${String(key)}'`);
    const req = args[0] as unknown as ReqOf<M[Key]>;

    const run = async (i: number): Promise<ResOf<M[Key]>> => {
      if (i < this.middleware.length) {
        const mw = this.middleware[i];
        return mw<Key>(ctx, key, req, async () => run(i + 1));
      }
      const out = uc.handle(ctx, req);
      return Promise.resolve(out as ResOf<M[Key]>);
    };

    return run(0);
  }
}
