import { AppDataSource } from '../config/database';
import { Promotion, PromotionType, PROMOTION_TYPES } from '../entities/Promotion';

const promotionRepository = () => AppDataSource.getRepository(Promotion);

const EDITABLE_FIELDS = ['type', 'title', 'subtitle', 'badge', 'emoji', 'imageUrl', 'backgroundColor', 'accentColor', 'sortOrder', 'isActive'] as const;

// Copies only known fields, turning empty strings into null so cleared inputs clear the column
function pickEditable(data: Record<string, unknown>): Partial<Promotion> {
  const result: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (data[field] === undefined) continue;
    result[field] = data[field] === '' ? null : data[field];
  }
  return result as Partial<Promotion>;
}

export const PromotionService = {
  // Everything the app's Home screen needs, active items only, each list in display order
  async findActiveForApp() {
    const active = await promotionRepository().find({
      where: { isActive: true },
      order: { sortOrder: 'ASC', id: 'ASC' },
    });
    const ofType = (type: PromotionType) => active.filter((promo) => promo.type === type);
    const toSlide = (promo: Promotion) => ({
      imageUrl: promo.imageUrl ?? '',
      title: promo.title,
      subtitle: promo.subtitle ?? '',
      badge: promo.badge ?? '',
      backgroundColor: promo.backgroundColor ?? '#1B7F3A',
      accentColor: promo.accentColor ?? '#FFD60A',
    });

    const toTile = (promo: Promotion) => ({
      title: promo.title,
      subtitle: promo.subtitle ?? '',
      emoji: promo.emoji ?? '',
      backgroundColor: promo.backgroundColor ?? '#E6F4EA',
      textColor: promo.accentColor ?? '#173B2B',
    });

    return {
      tickerMessages: ofType('ticker').map((promo) => promo.title),
      topAds: ofType('top_ad').map(toSlide),
      bottomAds: ofType('bottom_ad').map(toSlide),
      tiles: ofType('tile').map(toTile),
      bottomTiles: ofType('bottom_tile').map(toTile),
      offerTiles: ofType('offer_tile').map(toTile),
    };
  },

  async findAll(): Promise<Promotion[]> {
    return promotionRepository().find({ order: { type: 'ASC', sortOrder: 'ASC', id: 'ASC' } });
  },

  async create(data: Record<string, unknown>): Promise<Promotion> {
    const fields = pickEditable(data);
    if (!fields.type || !PROMOTION_TYPES.includes(fields.type)) throw new Error('Invalid promotion type');
    if (!fields.title) throw new Error('Title is required');
    // New items go to the end of their list unless an order was given
    if (fields.sortOrder === undefined) {
      const last = await promotionRepository().findOne({ where: { type: fields.type }, order: { sortOrder: 'DESC' } });
      fields.sortOrder = (last?.sortOrder ?? 0) + 1;
    }
    return promotionRepository().save(promotionRepository().create(fields));
  },

  async update(id: number, data: Record<string, unknown>): Promise<Promotion | null> {
    const fields = pickEditable(data);
    if (fields.type && !PROMOTION_TYPES.includes(fields.type)) throw new Error('Invalid promotion type');
    if (fields.title === null) throw new Error('Title is required');
    await promotionRepository().update(id, fields);
    return promotionRepository().findOneBy({ id });
  },

  async delete(id: number): Promise<boolean> {
    const result = await promotionRepository().delete(id);
    return (result.affected ?? 0) > 0;
  },
};
