import jwt from 'jsonwebtoken';
import { AppDataSource } from '../config/database';
import { env } from '../config/env';
import { Admin } from '../entities/Admin';

const JWT_SECRET = env.adminJwtSecret;
// About one working day; the dashboard keeps the token in an httpOnly cookie that lasts as long
export const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;
const JWT_EXPIRES_IN = '8h';

const adminRepository = () => AppDataSource.getRepository(Admin);

export interface AdminLoginData {
  email: string;
  password: string;
}

export interface AdminAuthResponse {
  admin: Partial<Admin>;
  token: string;
}

export const AdminAuthService = {
  async login(data: AdminLoginData): Promise<AdminAuthResponse> {
    const repo = adminRepository();

    const admin = await repo.findOne({ where: { email: data.email } });
    if (!admin) {
      throw new Error('Invalid email or password');
    }

    if (!admin.isActive) {
      throw new Error('Account is deactivated');
    }

    const isValidPassword = await admin.comparePassword(data.password);
    if (!isValidPassword) {
      throw new Error('Invalid email or password');
    }

    // tv is the admin's token version at signing time; the token stops working once that version is bumped
    const token = jwt.sign(
      { adminId: admin.id, email: admin.email, role: admin.role, tv: admin.tokenVersion },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return { admin: admin.toJSON(), token };
  },

  async getProfile(adminId: string): Promise<Partial<Admin> | null> {
    const repo = adminRepository();
    const admin = await repo.findOne({ where: { id: adminId } });
    return admin ? admin.toJSON() : null;
  },

  async listAdmins(): Promise<Partial<Admin>[]> {
    const admins = await adminRepository().find({ order: { createdAt: 'ASC' } });
    return admins.map((admin) => admin.toJSON());
  },

  async createAdmin(data:{ name: string; email: string; password: string; role?: string }): Promise<Partial<Admin>> {
    const repo = adminRepository();

    const existing = await repo.findOne({ where: { email: data.email } });
    if (existing) {
      throw new Error('Email already registered');
    }

    const admin = repo.create({
      name: data.name,
      email: data.email,
      password: data.password,
      role: (data.role as any) || 'admin',
    });

    await repo.save(admin);
    return admin.toJSON();
  },

  // Revokes every session of this admin, so a copied token is useless after they sign out
  async logout(adminId: string): Promise<void> {
    await adminRepository().increment({ id: adminId }, 'tokenVersion', 1);
  },

  async verifyToken(token: string): Promise<{ adminId: string; email: string; role: string } | null> {
    let decoded: { adminId?: string; email: string; role?: string; tv?: number };
    try {
      decoded = jwt.verify(token, JWT_SECRET) as typeof decoded;
    } catch {
      return null;
    }
    // Only an admin token carries adminId and role
    if (!decoded.adminId || !decoded.role) return null;

    // Checked on every request, so deactivating an admin or signing out takes effect immediately.
    // The role also comes from the database, so a role change applies without waiting for the token to expire
    const admin = await adminRepository().findOne({
      where: { id: decoded.adminId },
      select: { id: true, email: true, role: true, isActive: true, tokenVersion: true },
    });
    if (!admin || !admin.isActive || admin.tokenVersion !== (decoded.tv ?? 0)) return null;

    return { adminId: admin.id, email: admin.email, role: admin.role };
  },
};
