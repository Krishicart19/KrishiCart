import 'reflect-metadata';
import { AppDataSource } from '../config/database';
import { Admin } from '../entities/Admin';

// Creates the owner account, or sets a new password on it: npm run create-admin -- "<new password>"
// There is no default password; it must be given and be at least 12 characters, as in the dashboard
const OWNER_EMAIL = 'owner@krishicart.com';
const MIN_LENGTH = 12;

async function createAdmin() {
  const password = process.argv[2] ?? '';
  if (password.length < MIN_LENGTH) {
    console.error(`Give the new password (at least ${MIN_LENGTH} characters): npm run create-admin -- "<new password>"`);
    process.exit(1);
  }

  try {
    await AppDataSource.initialize();
    const adminRepo = AppDataSource.getRepository(Admin);
    const existing = await adminRepo.findOne({ where: { email: OWNER_EMAIL } });

    if (existing) {
      existing.password = password;
      // Signs the owner out everywhere, so only the new password works
      existing.tokenVersion += 1;
      await adminRepo.save(existing);
      console.log(`Password changed for ${OWNER_EMAIL}`);
    } else {
      await adminRepo.save(adminRepo.create({ name: 'Owner', email: OWNER_EMAIL, password, role: 'owner' }));
      console.log(`Owner account created: ${OWNER_EMAIL}`);
    }

    await AppDataSource.destroy();
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

createAdmin();
