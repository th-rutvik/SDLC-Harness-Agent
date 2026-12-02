import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';

/** An error that maps to an RFC 9457 problem+json response. */
export class HttpError extends Error {
  readonly status: number;
  readonly title: string;
  readonly errors: readonly { field: string; message: string }[];

  constructor(
    status: number,
    title: string,
    detail?: string,
    errors: readonly { field: string; message: string }[] = [],
  ) {
    super(detail ?? title);
    this.status = status;
    this.title = title;
    this.errors = errors;
  }
}

export const notFound: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, 'Not Found', `No route for ${req.method} ${req.path}`));
};

function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof z.ZodError) {
    const errors = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return new HttpError(400, 'Validation failed', 'The request is invalid.', errors);
  }
  return new HttpError(500, 'Internal Server Error', 'An unexpected error occurred.');
}

/** Converts any error into problem+json. Never leaks stack traces to clients. */
export const problemHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  const problem = toHttpError(err);
  if (problem.status >= 500) req.log.error({ err }, 'unhandled error');

  res
    .status(problem.status)
    .type('application/problem+json')
    .json({
      type: 'about:blank',
      title: problem.title,
      status: problem.status,
      detail: problem.message,
      instance: req.originalUrl,
      ...(problem.errors.length > 0 ? { errors: problem.errors } : {}),
    });
};
