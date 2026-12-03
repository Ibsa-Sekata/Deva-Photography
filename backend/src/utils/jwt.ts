import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { AppError } from './AppError';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  tv: number;
  jti: string;
  iat: number;
  exp: number;
}

const VALID_ROLES = new Set<string>(Object.values(UserRole));

export function signAccessToken(input: {
  userId: bigint;
  role: UserRole;
  tokenVersion: number;
}): { token: string; jti: string; expiresAt: Date } {
  const jti = crypto.randomUUID();
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    jwtid: jti,
  };

  const token = jwt.sign(
    {
      sub: input.userId.toString(),
      role: input.role,
      tv: input.tokenVersion,
    },
    env.JWT_SECRET,
    options
  );

  const decoded = jwt.decode(token) as jwt.JwtPayload | null;
  const expSeconds = decoded?.exp ?? Math.floor(Date.now() / 1000) + 86400;

  return {
    token,
    jti,
    expiresAt: new Date(expSeconds * 1000),
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;

    if (
      typeof payload.sub !== 'string' ||
      !/^\d+$/.test(payload.sub) ||
      typeof payload.role !== 'string' ||
      !VALID_ROLES.has(payload.role) ||
      typeof payload.tv !== 'number' ||
      typeof payload.jti !== 'string' ||
      typeof payload.exp !== 'number' ||
      typeof payload.iat !== 'number'
    ) {
      throw AppError.unauthorized('Invalid authentication token.', 'INVALID_TOKEN');
    }

    return {
      sub: payload.sub,
      role: payload.role as UserRole,
      tv: payload.tv,
      jti: payload.jti,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw AppError.unauthorized('Invalid or expired authentication token.', 'INVALID_TOKEN');
  }
}
