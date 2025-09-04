export class BadValueError extends Error {
  constructor(message?: string) {
    super(message ?? 'Invalid value provided');
    this.name = this.constructor.name;
  }
}
