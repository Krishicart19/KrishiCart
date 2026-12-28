import { Request, Response } from 'express';
import { AdminRequest } from '../middleware/admin.middleware';
import { AdminCustomerService } from '../services/admin.customer.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AdminCustomerController = {
  // Only a full mobile number finds someone, so the page can't be used to browse customers
  async find(req: Request, res: Response): Promise<void> {
    const mobileNumber = typeof req.query.mobile === 'string' ? req.query.mobile.trim() : '';
    if (!/^\d{10}$/.test(mobileNumber)) {
      res.status(400).json({ error: 'Enter the full 10-digit mobile number' });
      return;
    }
    try {
      const customer = await AdminCustomerService.findByMobile(mobileNumber);
      if (!customer) {
        res.status(404).json({ error: 'No customer has an account with this number' });
        return;
      }
      res.json(customer);
    } catch (error) {
      res.status(500).json({ error: 'Failed to find the customer' });
    }
  },

  async resetPassword(req: Request, res: Response): Promise<void> {
    const id = String(req.params.id);
    if (!UUID.test(id)) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    try {
      const password = await AdminCustomerService.resetPassword(id);
      if (!password) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }
      // A record of who did it; never the password itself
      console.log(`Admin ${(req as AdminRequest).adminId} reset the password of customer ${id}`);
      res.set('Cache-Control', 'no-store');
      res.json({ password });
    } catch (error) {
      res.status(500).json({ error: 'Failed to reset the password' });
    }
  },
};
