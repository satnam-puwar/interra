export class IncorrectCurrentPasswordError extends Error {
  constructor(message = 'Incorrect current password') {
    super(message);
    this.name = this.constructor.name;
  }
}
