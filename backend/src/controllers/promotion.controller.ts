import { Request, Response } from 'express';
import { PromotionService } from '../services/promotion.service';

// Public: what the app shows on Home
export const PromotionController = {
  async getForApp(req: Request, res: Response): Promise<void> {
    try {
      res.json(await PromotionService.findActiveForApp());
    } catch (error) {
      console.error('Error fetching promotions:', error);
      res.status(500).json({ error: 'Failed to fetch promotions' });
    }
  },
};

// Admin: manage every promotion, including inactive ones
export const AdminPromotionController = {
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      res.json(await PromotionService.findAll());
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch promotions' });
    }
  },

  async create(req: Request, res: Response): Promise<void> {
    try {
      res.status(201).json(await PromotionService.create(req.body));
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create promotion' });
    }
  },

  async update(req: Request, res: Response): Promise<void> {
    try {
      const promotion = await PromotionService.update(parseInt(req.params.id), req.body);
      if (!promotion) {
        res.status(404).json({ error: 'Promotion not found' });
        return;
      }
      res.json(promotion);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update promotion' });
    }
  },

  async delete(req: Request, res: Response): Promise<void> {
    try {
      const deleted = await PromotionService.delete(parseInt(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: 'Promotion not found' });
        return;
      }
      res.json({ message: 'Promotion deleted' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete promotion' });
    }
  },
};
