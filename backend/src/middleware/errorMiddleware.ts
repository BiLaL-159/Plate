import type { ErrorRequestHandler, RequestHandler } from 'express';
import ApiError from '../utils/apiError.js';

/** The parts of a thrown value this handler knows how to read. */
interface ErrorLike {
  statusCode?: number;
  status?: number;
  code?: number | string;
  message?: string;
  details?: unknown;
}

export const notFound: RequestHandler = (req, _res, next) => {
  next(new ApiError(404, `Cannot ${req.method} ${req.originalUrl}`));
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const failure: ErrorLike = typeof error === 'object' && error !== null ? error : {};

  let statusCode = failure.statusCode ?? 500;
  let message = failure.message ?? 'Internal server error';

  // Duplicate key on the unique email index.
  if (failure.code === 11000) {
    statusCode = 409;
    message = 'Email is already registered';
  }

  if (statusCode >= 500) {
    console.error(error);
  }

  const body: { message: string; details?: unknown } = {
    message: statusCode >= 500 ? 'Internal server error' : message,
  };

  if (failure.details !== undefined) {
    body.details = failure.details;
  }

  res.status(statusCode).json(body);
};
