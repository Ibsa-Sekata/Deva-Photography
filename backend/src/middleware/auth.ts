import { NextFunction, Request, Response } from 'express';
import { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { verifyAccessToken } from '../utils/jwt';

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw AppError.unauthorized('Missing or invalid authorization header.', 'UNAUTHORIZED');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw AppError.unauthorized('Authentication token is required.', 'UNAUTHORIZED');
  }
  return token;
}

/**
 * Verifies the JWT signature, ensures the token has not been explicitly revoked (logout),
 * confirms the user still exists and is active, and validates token_version so
 * password changes/resets immediately invalidate all previously issued sessions.
 */
export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);
    const decoded = verifyAccessToken(token);
    const userId = BigInt(decoded.sub);

    const [user, revoked] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          tokenVersion: true,
        },
      }),
      prisma.revokedToken.findUnique({
        where: { jti: decoded.jti },
        select: { id: true },
      }),
    ]);

    if (
      !user ||
      !user.isActive ||
      revoked ||
      decoded.tv !== user.tokenVersion ||
      decoded.role !== user.role
    ) {
      throw AppError.unauthorized('Session is invalid or expired.', 'SESSION_INVALID');
    }

    if (user.role === UserRole.PHOTOGRAPHER) {
      throw AppError.forbidden(
        'Photographer portal access has been retired. Contact studio administration.',
        'ROLE_RETIRED'
      );
    }

    req.user = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      tokenJti: decoded.jti,
      tokenExpiresAt: new Date(decoded.exp * 1000),
    };

    next();
  }
);

/**
 * Blocks normal protected application routes until users with must_change_password = true
 * (such as the initial seeded ADMIN) complete a password change.
 */
export function requirePasswordChanged(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    next(AppError.unauthorized('Authentication required.', 'UNAUTHORIZED'));
    return;
  }

  if (req.user.mustChangePassword) {
    next(
      AppError.forbidden(
        'Password change is required before accessing protected resources.',
        'PASSWORD_CHANGE_REQUIRED'
      )
    );
    return;
  }

  next();
}

/**
 * Enforces strict server-side RBAC for active PSMS roles (ADMIN and CUSTOMER).
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized('Authentication required.', 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        AppError.forbidden(
          'You do not have permission to access this resource.',
          'FORBIDDEN'
        )
      );
      return;
    }

    next();
  };
}
