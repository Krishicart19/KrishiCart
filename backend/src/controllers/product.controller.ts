import { Request, Response } from 'express';
import { ProductService } from '../services/product.service';

export const ProductController = {
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      const categoryId = req.query.category as string | undefined;
      const products = await ProductService.findAll(categoryId);
      res.json(products);
    } catch (error) {
      console.error('Error fetching products:', error);
      res.status(500).json({ error: 'Failed to fetch products' });
    }
  },

  async getById(req: Request, res: Response): Promise<void> {
    try {
      const product = await ProductService.findById(req.params.id);
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      res.json(product);
    } catch (error) {
      console.error('Error fetching product:', error);
      res.status(500).json({ error: 'Failed to fetch product' });
    }
  },

  async getBestSellers(req: Request, res: Response): Promise<void> {
    try {
      const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 10, 1), 50);
      res.json(await ProductService.findBestSellers(limit));
    } catch (error) {
      console.error('Error fetching best sellers:', error);
      res.status(500).json({ error: 'Failed to fetch best sellers' });
    }
  },

  async search(req: Request, res: Response): Promise<void> {
    try {
      const query = req.query.q as string;
      if (!query) {
        res.json([]);
        return;
      }
      const products = await ProductService.search(query);
      res.json(products);
    } catch (error) {
      console.error('Error searching products:', error);
      res.status(500).json({ error: 'Search failed' });
    }
  },
};
