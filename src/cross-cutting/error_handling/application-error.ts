export interface ApplicationErrorOptions {
  statusCode?: number;
  code?: string;
  detail?: unknown;
  cause?: unknown;
}

export class ApplicationError extends Error {
  readonly statusCode: number;
  readonly code?: string;
  readonly detail: unknown;

  constructor(message: string, options: ApplicationErrorOptions = {}) {
    super(message);

    this.name = new.target.name;
    this.statusCode = options.statusCode ?? 500;
    this.code = options.code;
    this.detail = options.detail ?? null;

    if (options.cause !== undefined) {
      this.cause = options.cause;
    }

    Error.captureStackTrace?.(this, new.target);
  }
}
