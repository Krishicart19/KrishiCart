import { Request, Response } from 'express';
import { AdminProductService } from '../services/admin.product.service';
import { ImageKind, ImageStorageNotConfiguredError, ImageStorageService, InvalidImageError } from '../services/imageStorage.service';

function sendUploadError(res: Response, error: unknown): void {
  if (error instanceof InvalidImageError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof ImageStorageNotConfiguredError) {
    res.status(503).json({ error: error.message });
    return;
  }
  console.error('Upload error:', error);
  res.status(500).json({ error: 'Failed to upload image' });
}

// Stores a picture that isn't tied to a saved record yet, and answers with its address
const uploadTo = (kind: ImageKind) => async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const url = await ImageStorageService.store(kind, req.file.buffer);
    res.status(201).json({ message: 'Image uploaded successfully', url });
  } catch (error) {
    sendUploadError(res, error);
  }
};

export const AdminUploadController = {
  async uploadProductImage(req: Request, res: Response): Promise<void> {
    try {
      const { id: productId } = req.params;

      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const product = await AdminProductService.findById(productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }

      const url = await ImageStorageService.store('products', req.file.buffer);
      const image = await AdminProductService.addImage(productId, url, req.body.isPrimary === 'true');

      res.status(201).json({ message: 'Image uploaded successfully', image });
    } catch (error) {
      sendUploadError(res, error);
    }
  },

  async deleteProductImage(req: Request, res: Response): Promise<void> {
    try {
      const { imageId } = req.params;

      const deleted = await AdminProductService.removeImage(parseInt(imageId));

      if (!deleted) {
        res.status(404).json({ error: 'Image not found' });
        return;
      }

      res.json({ message: 'Image deleted successfully' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete image' });
    }
  },

  uploadPromotionImage: uploadTo('promotions'),

  uploadCategoryImage: uploadTo('categories'),
};
