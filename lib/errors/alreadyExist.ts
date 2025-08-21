export class AlreadyExistsError extends Error {
  statusCode: number;

  constructor(message?: string) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = 400; // or 409
  }
}
