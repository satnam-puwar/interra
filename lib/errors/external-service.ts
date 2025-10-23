export class ExternalServiceError extends Error {
  public cause?: unknown;

  constructor(message?: string, options?: { cause?: unknown }) {
    // Avoid relying on ErrorOptions in case TS target/lib settings differ
    super(message ?? 'External service error');
    this.name = this.constructor.name;
    if (options && 'cause' in options) {
      this.cause = options.cause;
    }
  }
}
