export interface IDatabaseService {
  /**
   * Write-optimized database handle.
   * Typed at unknown to keep the domain layer decoupled from specific DB libraries.
   * Call sites may cast to their expected type (e.g., Kysely<ProximityDatabase>).
   */
  readonly db: unknown;

  /**
   * Read-optimized database handle.
   * Typed at unknown to keep the domain layer decoupled from specific DB libraries.
   */
  readonly readDb: unknown;

  /**
   * Perform any asynchronous initialization and readiness verification.
   * Should throw on failure to ensure callers can await readiness.
   */
  initialize(): Promise<void>;

  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}
