import { AppDataSource } from '../config/database';
import { CartItem } from '../entities/CartItem';
import { MAX_QUANTITY_PER_ITEM } from './order.service';

const cartRepository = () => AppDataSource.getRepository(CartItem);

// A request the customer can fix (shown to them as-is), as opposed to a server failure
export class CartValidationError extends Error {}

const assertQuantity = (quantity: unknown, allowZero: boolean): void => {
  const min = allowZero ? 0 : 1;
  if (!Number.isInteger(quantity) || (quantity as number) < min || (quantity as number) > MAX_QUANTITY_PER_ITEM) {
    throw new CartValidationError(`Quantity must be a whole number from ${min} to ${MAX_QUANTITY_PER_ITEM}`);
  }
};

export const CartService = {
  async getCart(userId: string): Promise<CartItem[]> {
    return cartRepository().find({
      where: { userId },
      relations: ['product'],
      order: { createdAt: 'DESC' },
    });
  },

  async addItem(userId: string, productId: string, quantity: number = 1): Promise<CartItem> {
    if (typeof productId !== 'string' || !productId) {
      throw new CartValidationError('A product is required');
    }
    assertQuantity(quantity, false);

    const repo = cartRepository();
    const existing = await repo.findOne({ where: { userId, productId } });

    if (existing) {
      existing.quantity = Math.min(existing.quantity + quantity, MAX_QUANTITY_PER_ITEM);
      return repo.save(existing);
    }

    const item = repo.create({ userId, productId, quantity });
    return repo.save(item);
  },

  async updateQuantity(userId: string, productId: string, quantity: number): Promise<CartItem | null> {
    // 0 removes the item
    assertQuantity(quantity, true);

    const repo = cartRepository();
    const item = await repo.findOne({ where: { userId, productId } });

    if (!item) return null;

    if (quantity <= 0) {
      await repo.delete({ userId, productId });
      return null;
    }

    item.quantity = quantity;
    return repo.save(item);
  },

  async removeItem(userId: string, productId: string): Promise<boolean> {
    const result = await cartRepository().delete({ userId, productId });
    return (result.affected ?? 0) > 0;
  },

  async clearCart(userId: string): Promise<boolean> {
    const result = await cartRepository().delete({ userId });
    return (result.affected ?? 0) > 0;
  },
};
