import type { RequestHandler } from 'express';
import ApiError from '../utils/apiError.js';

export type ValidationRule = (value: unknown, body: Record<string, unknown>) => string | null;
export type ValidationSchema = Record<string, ValidationRule[]>;

export interface ValidationFailure {
  field: string;
  message: string;
}

export default function validateRequest(schema: ValidationSchema): RequestHandler {
  return (req, _res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: ValidationFailure[] = [];

    for (const [field, rules] of Object.entries(schema)) {
      for (const rule of rules) {
        const message = rule(body[field], body);

        if (message) {
          errors.push({ field, message });
        }
      }
    }

    if (errors.length > 0) {
      next(new ApiError(422, 'Validation failed', errors));
      return;
    }

    next();
  };
}
