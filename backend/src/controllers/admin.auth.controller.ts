import { Request, Response } from 'express';
import { AdminAuthService } from '../services/admin.auth.service';
import { AdminRequest, clearAdminCookie, setAdminCookie } from '../middleware/admin.middleware';

// Admin accounts can change the whole store, so they need longer passwords than customers
const ADMIN_PASSWORD_MIN_LENGTH = 12;

export const AdminAuthController = {
  async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const { admin, token } = await AdminAuthService.login({ email, password });
      // The token goes only into the httpOnly cookie, never into the response body the page can read
      setAdminCookie(res, token);
      res.json({ admin });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed';
      res.status(401).json({ error: message });
    }
  },

  async logout(req: Request, res: Response): Promise<void> {
    try {
      await AdminAuthService.logout((req as AdminRequest).adminId!);
      clearAdminCookie(res);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Failed to log out' });
    }
  },

  async getProfile(req: Request, res: Response): Promise<void> {
    try {
      const adminId = (req as AdminRequest).adminId;
      if (!adminId) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }

      const admin = await AdminAuthService.getProfile(adminId);
      if (!admin) {
        res.status(404).json({ error: 'Admin not found' });
        return;
      }

      res.json(admin);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch profile' });
    }
  },

  async listAdmins(req: Request, res: Response): Promise<void> {
    try {
      res.json(await AdminAuthService.listAdmins());
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch admins' });
    }
  },

  async createAdmin(req: Request, res: Response): Promise<void> {
    try {
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
      const { password } = req.body;

      if (!name || !email || typeof password !== 'string' || !password) {
        res.status(400).json({ error: 'Name, email, and password are required' });
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address' });
        return;
      }

      if (password.length < ADMIN_PASSWORD_MIN_LENGTH) {
        res.status(400).json({ error: `Password must be at least ${ADMIN_PASSWORD_MIN_LENGTH} characters` });
        return;
      }

      // Always a regular admin: there is one owner, and no other role grants anything different
      const admin = await AdminAuthService.createAdmin({ name, email, password, role: 'admin' });
      res.status(201).json(admin);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create admin';
      res.status(400).json({ error: message });
    }
  },
};
