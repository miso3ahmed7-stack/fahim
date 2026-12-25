/** A request that cannot be done, with words the student can act on. Every other error stays in the log. */
export class Refused extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}
export const notFound = () => new Refused(404, 'not_found', 'المحاضرة أو المادة دي مش موجودة.');
