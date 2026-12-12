import { Product } from '../types/catalog';

// At or below this many units a product shows "Only N left"
export const LOW_STOCK_LIMIT = 5;

// Stock 0 also means "not tracked" (every product starts at 0), so only 1 to LOW_STOCK_LIMIT counts as low
export function isLowStock(product: Pick<Product, 'stock'>): boolean {
  const stock = product.stock ?? 0;
  return stock > 0 && stock <= LOW_STOCK_LIMIT;
}
