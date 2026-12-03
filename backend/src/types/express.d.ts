import { UserRole } from '@prisma/client';

export interface AuthenticatedUser {
  userId: bigint;
  email: string;
  fullName: string;
  role: UserRole;
  mustChangePassword: boolean;
  tokenJti: string;
  tokenExpiresAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
