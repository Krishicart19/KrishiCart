import { Request, Response } from 'express';
import { CategoryService } from '../services/category.service';

export const CategoryController = {
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      const categories = await CategoryService.findAll();
      res.json(categories);
    } catch (error) {
      console.error('Error fetching categories:', error);
      res.status(500).json({ error: 'Failed to fetch categories' });
    }
  },

  async getById(req: Request, res: Response): Promise<void> {
    try {
      const category = await CategoryService.findById(req.params.id);
      if (!category) {
        res.status(404).json({ error: 'Category not found' });
        return;
      }
      res.json(category);
    } catch (error) {
      console.error('Error fetching category:', error);
      res.status(500).json({ error: 'Failed to fetch category' });
    }
  },
};
