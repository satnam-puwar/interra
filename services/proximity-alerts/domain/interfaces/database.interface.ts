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

  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}
