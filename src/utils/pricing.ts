import { Product } from '../types/catalog';

// A product's stored price is its original price (MRP); the discount percentage comes off it.
// Every screen that shows or charges a price uses this, so cards, product page, cart and checkout agree.
export function sellingPrice(product: Pick<Product, 'price' | 'discount'>): number {
  const discount = product.discount ?? 0;
  return discount > 0 ? Math.round(product.price * (1 - discount / 100)) : product.price;
}
