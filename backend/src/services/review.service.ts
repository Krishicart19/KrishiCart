import { AppDataSource } from '../config/database';
import { Review } from '../entities/Review';
import { Product } from '../entities/Product';
import { User } from '../entities/User';

const MAX_COMMENT_LENGTH = 1000;
const LATEST_REVIEWS = 50;

const reviewRepository = () => AppDataSource.getRepository(Review);

// What the customer can fix (shown as-is)
export class ReviewError extends Error {}

export type ReviewSummary = {
  average: number;
  count: number;
  // How many reviews gave each star rating, 5 down to 1
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
};

// Only someone who actually ordered the product (an order that wasn't cancelled) may review it
async function hasBought(userId: string, productId: string): Promise<boolean> {
  const rows = await AppDataSource.query(
    `SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = $1 AND oi.product_id = $2 AND o.order_status <> 'cancelled' LIMIT 1`,
    [userId, productId],
  );
  return rows.length > 0;
}

export const ReviewService = {
  async listForProduct(productId: string): Promise<{ summary: ReviewSummary; reviews: Review[] }> {
    // Public: the reviewer's account id is left out
    const reviews = await reviewRepository().find({
      where: { productId },
      select: { id: true, productId: true, userName: true, rating: true, comment: true, createdAt: true, updatedAt: true },
      order: { updatedAt: 'DESC' },
      take: LATEST_REVIEWS,
    });
    const counts: Array<{ rating: number; count: string }> = await reviewRepository()
      .createQueryBuilder('review')
      .select('review.rating', 'rating')
      .addSelect('COUNT(*)', 'count')
      .where('review.productId = :productId', { productId })
      .groupBy('review.rating')
      .getRawMany();

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as ReviewSummary['distribution'];
    let total = 0;
    let sum = 0;
    for (const row of counts) {
      const stars = Number(row.rating) as 1 | 2 | 3 | 4 | 5;
      const count = Number(row.count);
      distribution[stars] = count;
      total += count;
      sum += stars * count;
    }
    return { summary: { average: total ? Math.round((sum / total) * 10) / 10 : 0, count: total, distribution }, reviews };
  },

  // Whether this customer may review the product, and their existing review if they wrote one
  async forCustomer(userId: string, productId: string): Promise<{ canReview: boolean; review: Review | null }> {
    const [review, bought] = await Promise.all([
      reviewRepository().findOne({ where: { userId, productId } }),
      hasBought(userId, productId),
    ]);
    return { canReview: bought, review };
  },

  // Writes the customer's review (or replaces their earlier one) and refreshes the product's rating
  async save(userId: string, productId: string, rating: unknown, comment: unknown): Promise<Review> {
    if (!Number.isInteger(rating) || (rating as number) < 1 || (rating as number) > 5) {
      throw new ReviewError('Choose a rating from 1 to 5 stars');
    }
    const text = typeof comment === 'string' ? comment.trim() : '';
    if (text.length > MAX_COMMENT_LENGTH) {
      throw new ReviewError(`Keep the review under ${MAX_COMMENT_LENGTH} characters`);
    }

    const product = await AppDataSource.getRepository(Product).findOne({ where: { id: productId }, select: { id: true } });
    if (!product) throw new ReviewError('Product not found');
    if (!(await hasBought(userId, productId))) {
      throw new ReviewError('You can review a product after you have ordered it');
    }
    const user = await AppDataSource.getRepository(User).findOne({ where: { id: userId }, select: { id: true, fullName: true } });
    if (!user) throw new ReviewError('Account not found');

    const repo = reviewRepository();
    const review = (await repo.findOne({ where: { userId, productId } })) ?? repo.create({ userId, productId });
    review.userName = user.fullName;
    review.rating = rating as number;
    review.comment = text || null;
    const saved = await repo.save(review);
    await ReviewService.refreshProductRating(productId);
    return saved;
  },

  // Removes a review (admin moderation) and refreshes the product's rating
  async remove(reviewId: number): Promise<boolean> {
    const review = await reviewRepository().findOne({ where: { id: reviewId } });
    if (!review) return false;
    await reviewRepository().delete({ id: reviewId });
    await ReviewService.refreshProductRating(review.productId);
    return true;
  },

  // The product's stars become the average of its reviews. With no reviews left, the count goes back to 0 and the
  // rating is left as it was
  async refreshProductRating(productId: string): Promise<void> {
    await AppDataSource.query(
      `UPDATE products p SET
         review_count = s.count,
         rating = CASE WHEN s.count > 0 THEN ROUND(s.average, 1) ELSE p.rating END
       FROM (SELECT COUNT(*)::int AS count, AVG(rating) AS average FROM reviews WHERE product_id = $1) s
       WHERE p.id = $1`,
      [productId],
    );
  },
};
