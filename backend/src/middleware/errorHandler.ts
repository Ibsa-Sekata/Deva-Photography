import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: 'Route not found.',
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(err.details !== undefined && { errors: err.details }),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    res.status(400).json({
      success: false,
      code: 'UPLOAD_ERROR',
      message: err.message,
    });
    return;
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = [];
      }
      fieldErrors[key].push(issue.message);
    }
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed.',
      errors: fieldErrors,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        success: false,
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: 'A record with the same unique value already exists.',
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        code: 'RECORD_NOT_FOUND',
        message: 'Requested record was not found.',
      });
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json({
        success: false,
        code: 'FOREIGN_KEY_VIOLATION',
        message: 'Referenced record does not exist or cannot be modified.',
      });
      return;
    }
  }

  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({
      success: false,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request payload.',
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'Unknown error';
  if (env.NODE_ENV !== 'test') {
    console.error('[ERROR]', message);
  }

  res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Internal server error.',
  });
}
