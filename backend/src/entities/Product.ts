import { Entity, PrimaryColumn, Column, ManyToOne, OneToMany, JoinColumn } from 'typeorm';
import { Category } from './Category';
import { ProductImage } from './ProductImage';

@Entity('products')
export class Product {
  @PrimaryColumn({ length: 50 })
  id: string;

  @Column({ name: 'category_id', length: 50 })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.products)
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100, nullable: true })
  unit: string;

  @Column('decimal', { precision: 10, scale: 2 })
  price: number;

  // The average of customer reviews once there are any (see reviewCount); until then the starting value
  @Column('decimal', { precision: 2, scale: 1, default: 0 })
  rating: number;

  @Column({ name: 'review_count', type: 'int', default: 0 })
  reviewCount: number;

  @Column({ length: 10, nullable: true })
  emoji: string;

  @Column({ length: 20, nullable: true })
  color: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'int', default: 0 })
  stock: number;

  @Column({ type: 'int', default: 0 })
  discount: number;

  @Column({ name: 'image_url', length: 500, nullable: true })
  imageUrl: string;

  @Column({ type: 'text', nullable: true })
  variants: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  brand: string | null;

  // JSON list of { label, value } pairs shown as a table on the product page, e.g. Grade: OPC 53
  @Column({ type: 'text', nullable: true })
  specifications: string | null;

  @OneToMany(() => ProductImage, (image) => image.product)
  images: ProductImage[];
}
