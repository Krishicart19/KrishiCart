import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';

export const authMiddleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.substring(7);
  let decoded;
  try {
    decoded = await AuthService.verifyToken(token);
  } catch (error) {
    next(error);
    return;
  }

  if (!decoded) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  (req as any).userId = decoded.userId;
  (req as any).userEmail = decoded.email;
  next();
};

// For routes with a :userId in the path (use after authMiddleware): a customer may only reach their own data
export const sameUserMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  if (req.params.userId !== (req as any).userId) {
    res.status(403).json({ error: 'You can only access your own account' });
    return;
  }
  next();
};
