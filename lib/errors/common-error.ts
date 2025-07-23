export class CommonError extends Error {
  public statusCode: number;

  constructor(message: string, statusCode: number = 400) {
    super(message);
    // this.name = this.constructor.name;
    this.statusCode = statusCode;

    Object.setPrototypeOf(this, CommonError.prototype); // For instanceof to work correctly
  }
}