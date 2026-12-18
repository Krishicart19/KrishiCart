import { AppDataSource } from '../config/database';
import { In } from 'typeorm';
import { Product } from '../entities/Product';
import { OrderItem } from '../entities/OrderItem';

const productRepository = () => AppDataSource.getRepository(Product);

export const ProductService = {
  async findAll(categoryId?: string): Promise<Product[]> {
    const repo = productRepository();
    if (categoryId && categoryId !== 'all') {
      return repo.find({
        where: { categoryId },
        order: { name: 'ASC' }
      });
    }
    return repo.find({ order: { name: 'ASC' } });
  },

  async findById(id: string): Promise<Product | null> {
    return productRepository().findOne({
      where: { id },
      relations: ['images'],
    });
  },

  async search(query: string): Promise<Product[]> {
    return productRepository()
      .createQueryBuilder('product')
      .where('LOWER(product.name) LIKE LOWER(:query)', { query: `%${query}%` })
      .orWhere('LOWER(product.description) LIKE LOWER(:query)', { query: `%${query}%` })
      .orWhere('LOWER(product.brand) LIKE LOWER(:query)', { query: `%${query}%` })
      .orderBy('product.name', 'ASC')
      .getMany();
  },

  // Products ranked by units sold across all non-cancelled orders; while there are few orders,
  // the list is topped up with the highest-rated products so it is never short
  async findBestSellers(limit: number): Promise<Product[]> {
    const sales: { productId: string; sold: string }[] = await AppDataSource.getRepository(OrderItem)
      .createQueryBuilder('item')
      .innerJoin('item.order', 'order')
      .select('item.productId', 'productId')
      .addSelect('SUM(item.quantity)', 'sold')
      .where('order.orderStatus != :cancelled', { cancelled: 'cancelled' })
      .groupBy('item.productId')
      .orderBy('sold', 'DESC')
      .limit(limit)
      .getRawMany();

    const soldIds = sales.map((row) => row.productId);
    const sold = soldIds.length ? await productRepository().findBy({ id: In(soldIds) }) : [];
    // findBy does not keep the ranking order, so restore it (products deleted since being ordered drop out)
    const ranked = soldIds
      .map((id) => sold.find((product) => product.id === id))
      .filter((product): product is Product => product !== undefined);
    if (ranked.length >= limit) return ranked;

    const topRated = await productRepository().find({ order: { rating: 'DESC' }, take: limit * 2 });
    for (const product of topRated) {
      if (ranked.length >= limit) break;
      if (!ranked.some((p) => p.id === product.id)) ranked.push(product);
    }
    return ranked;
  },
};
