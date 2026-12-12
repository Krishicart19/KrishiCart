import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('reviews')
export class Review {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'product_id', length: 50 })
  productId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  // Copied when the review is written, so it still reads well if the customer later renames themselves
  @Column({ name: 'user_name', length: 100 })
  userName: string;

  // 1 to 5 stars
  @Column({ type: 'smallint' })
  rating: number;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
