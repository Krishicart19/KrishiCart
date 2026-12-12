import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Where a promotion appears on the app's Home screen
export type PromotionType = 'ticker' | 'top_ad' | 'bottom_ad' | 'tile' | 'bottom_tile' | 'offer_tile';

export const PROMOTION_TYPES: PromotionType[] = ['ticker', 'top_ad', 'bottom_ad', 'tile', 'bottom_tile', 'offer_tile'];

@Entity('promotions')
export class Promotion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 20 })
  type: PromotionType;

  // The running-note message for tickers; the headline for ads and tiles
  @Column({ length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  subtitle: string | null;

  // Small label on sliding ads, e.g. "MEGA SALE"
  @Column({ type: 'varchar', length: 50, nullable: true })
  badge: string | null;

  // Icon shown on ad-grid tiles
  @Column({ type: 'varchar', length: 16, nullable: true })
  emoji: string | null;

  // Optional picture for sliding ads; replaces the designed banner when set
  @Column({ name: 'image_url', type: 'varchar', length: 500, nullable: true })
  imageUrl: string | null;

  @Column({ name: 'background_color', type: 'varchar', length: 20, nullable: true })
  backgroundColor: string | null;

  // Badge and circle colour on sliding ads; text colour on tiles
  @Column({ name: 'accent_color', type: 'varchar', length: 20, nullable: true })
  accentColor: string | null;

  @Column({ name: 'sort_order', default: 0 })
  sortOrder: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
