import { MigrationInterface, QueryRunner } from 'typeorm';

type SeedPromotion = {
  type: string;
  title: string;
  subtitle?: string;
  badge?: string;
  emoji?: string;
  backgroundColor?: string;
  accentColor?: string;
};

// The Home screen content the app shipped with, so nothing changes until an admin edits it
const SEED: SeedPromotion[] = [
  { type: 'ticker', title: 'Free delivery on orders above ₹499' },
  { type: 'ticker', title: 'Cash on Delivery available' },
  { type: 'ticker', title: 'Genuine brands at the best prices' },
  { type: 'ticker', title: 'Fresh stock of seeds & fertilizers every week' },
  { type: 'top_ad', title: 'Up to 30% OFF', subtitle: 'On cement, pipes & building materials', badge: 'MEGA SALE', backgroundColor: '#1B7F3A', accentColor: '#FFD60A' },
  { type: 'top_ad', title: 'Seeds from ₹99', subtitle: 'Hybrid vegetable seeds for every season', badge: 'SOWING SEASON', backgroundColor: '#8A4B12', accentColor: '#FFC107' },
  { type: 'top_ad', title: 'Free Delivery', subtitle: 'On all orders above ₹499', badge: 'THIS WEEK', backgroundColor: '#173B5C', accentColor: '#7FD1FF' },
  { type: 'tile', title: 'Pumps & Motors', subtitle: 'Flat 15% off', emoji: '⚙️', backgroundColor: '#E6F4EA', accentColor: '#173B2B' },
  { type: 'tile', title: 'Paints', subtitle: 'Buy 2, get 1 free', emoji: '🎨', backgroundColor: '#FFF3D6', accentColor: '#5C3B00' },
  { type: 'tile', title: 'Sanitary', subtitle: 'New arrivals', emoji: '🚿', backgroundColor: '#E3F0FB', accentColor: '#14385C' },
  { type: 'tile', title: 'Tools', subtitle: 'Starting ₹199', emoji: '🔧', backgroundColor: '#F6E8F3', accentColor: '#4A1E44' },
  { type: 'bottom_ad', title: 'Bulk Orders?', subtitle: 'Special prices for contractors & farmers', badge: 'BUSINESS', backgroundColor: '#3B2A6B', accentColor: '#C9B8FF' },
  { type: 'bottom_ad', title: 'Refer & Earn ₹100', subtitle: 'For every friend who places an order', badge: 'INVITE', backgroundColor: '#0F5C55', accentColor: '#7FE0D3' },
];

export class CreatePromotions1726600000009 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS promotions (
        id SERIAL PRIMARY KEY,
        type VARCHAR(20) NOT NULL,
        title VARCHAR(200) NOT NULL,
        subtitle VARCHAR(200) NULL,
        badge VARCHAR(50) NULL,
        emoji VARCHAR(16) NULL,
        image_url VARCHAR(500) NULL,
        background_color VARCHAR(20) NULL,
        accent_color VARCHAR(20) NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);

    // Number each type's items 1, 2, 3... in the order listed above
    const nextOrder: Record<string, number> = {};
    for (const promo of SEED) {
      nextOrder[promo.type] = (nextOrder[promo.type] ?? 0) + 1;
      await queryRunner.query(
        `INSERT INTO promotions (type, title, subtitle, badge, emoji, background_color, accent_color, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [promo.type, promo.title, promo.subtitle ?? null, promo.badge ?? null, promo.emoji ?? null,
          promo.backgroundColor ?? null, promo.accentColor ?? null, nextOrder[promo.type]],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS promotions`);
  }
}
