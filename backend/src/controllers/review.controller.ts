import { Request, Response } from 'express';
import { ReviewError, ReviewService } from '../services/review.service';

// The signed-in customer, set by authMiddleware
const currentUserId = (req: Request): string => (req as any).userId;

export const ReviewController = {
  async list(req: Request, res: Response): Promise<void> {
    try {
      res.json(await ReviewService.listForProduct(req.params.id));
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch reviews' });
    }
  },

  async mine(req: Request, res: Response): Promise<void> {
    try {
      res.json(await ReviewService.forCustomer(currentUserId(req), req.params.id));
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch your review' });
    }
  },

  async save(req: Request, res: Response): Promise<void> {
    try {
      const review = await ReviewService.save(currentUserId(req), req.params.id, req.body.rating, req.body.comment);
      res.json(review);
    } catch (error) {
      if (error instanceof ReviewError) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Failed to save review' });
    }
  },
};

export const AdminReviewController = {
  async remove(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (Number.isNaN(id) || !(await ReviewService.remove(id))) {
        res.status(404).json({ error: 'Review not found' });
        return;
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete review' });
    }
  },
};
