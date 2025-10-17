/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/naming-convention */
// Minimal shims to satisfy TypeScript in this package for test-only imports.
// These are development-only and do not affect runtime; real types come from workspace root devDependencies.

declare module 'vitest' {
  export const afterAll: any;
  export const beforeAll: any;
  export const beforeEach: any;
  export const describe: any;
  export const expect: any;
  export const it: any;
  export const vi: any;
}

declare module 'testcontainers' {
  export type StartedTestContainer = any;
  export class GenericContainer {
    constructor(image: string);

    withExposedPorts(...ports: number[]): this;

    withWaitStrategy(strategy: any): this;

    start(): Promise<StartedTestContainer>;
  }
  export const Wait: any;
}

declare module '@testcontainers/postgresql' {
  export type StartedPostgreSqlContainer = any;
  export class PostgreSqlContainer {
    constructor(image?: string);

    withDatabase(db: string): this;

    withUsername(user: string): this;

    withPassword(pw: string): this;

    withStartupTimeout(ms: number): this;

    start(): Promise<StartedPostgreSqlContainer>;
  }
}
