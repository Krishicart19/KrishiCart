import { Request, Response, NextFunction } from 'express';
import { AdminAuthService, ADMIN_SESSION_MS } from '../services/admin.auth.service';

export interface AdminRequest extends Request {
  adminId?: string;
  adminEmail?: string;
  adminRole?: string;
}

// The admin token lives in an httpOnly cookie, so scripts on the dashboard page can never read or leak it
export const ADMIN_COOKIE = 'kc_admin';
const ADMIN_COOKIE_PATH = '/api/admin';

export const setAdminCookie = (res: Response, token: string): void => {
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: ADMIN_COOKIE_PATH,
    maxAge: ADMIN_SESSION_MS,
  });
};

export const clearAdminCookie = (res: Response): void => {
  res.clearCookie(ADMIN_COOKIE, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: ADMIN_COOKIE_PATH,
  });
};

const readCookie = (req: Request, name: string): string | null => {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      return decodeURIComponent(part.slice(separator + 1).trim());
    }
  }
  return null;
};

export const adminAuthMiddleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  // Browsers attach cookies to any request, even one started by another site. Requiring this header blocks that:
  // another site cannot add a custom header without a CORS preflight, which the API refuses for unknown origins
  if (req.headers['x-requested-with'] !== 'XMLHttpRequest') {
    res.status(403).json({ error: 'Missing X-Requested-With header' });
    return;
  }

  const token = readCookie(req, ADMIN_COOKIE);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }

  let decoded;
  try {
    decoded = await AdminAuthService.verifyToken(token);
  } catch (error) {
    next(error);
    return;
  }

  if (!decoded) {
    clearAdminCookie(res);
    res.status(401).json({ error: 'Invalid or expired admin session' });
    return;
  }

  (req as AdminRequest).adminId = decoded.adminId;
  (req as AdminRequest).adminEmail = decoded.email;
  (req as AdminRequest).adminRole = decoded.role;
  next();
};

export const ownerOnlyMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const adminReq = req as AdminRequest;

  if (adminReq.adminRole !== 'owner') {
    res.status(403).json({ error: 'Owner access required' });
    return;
  }

  next();
};
