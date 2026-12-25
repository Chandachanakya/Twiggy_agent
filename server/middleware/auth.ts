import type { NextFunction, Request, Response } from 'express';
import { isAppError } from '../domain/errors.ts';
import { verifyBearerToken, type AuthContext } from '../services/authService.ts';

export interface AuthenticatedRequest extends Request {
  authContext?: AuthContext;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Unauthorized: Missing Bearer token.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  try {
    req.authContext = await verifyBearerToken(token);
    next();
  } catch (err) {
    if (isAppError(err)) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(401).json({ error: 'Unauthorized: Invalid token.', code: 'UNAUTHORIZED' });
  }
}

export function sendErrorResponse(res: Response, err: unknown): void {
  if (isAppError(err)) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(500).json({
    error: 'Internal server error. Please try again later.',
    code: 'INTERNAL_ERROR',
  });
}
