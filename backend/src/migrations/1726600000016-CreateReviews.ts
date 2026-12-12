import { MigrationInterface, QueryRunner } from 'typeorm';

// Customer reviews: one per customer per product. products.review_count says whether a product's rating
// is the real average of its reviews (count > 0) or still the starting value it was created with
export class CreateReviews1726600000016 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE reviews (
        id SERIAL PRIMARY KEY,
        product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        user_name VARCHAR(100) NOT NULL,
        rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_reviews_product_user" UNIQUE (product_id, user_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_reviews_product" ON reviews (product_id, created_at DESC)`);
    await queryRunner.query(`ALTER TABLE products ADD COLUMN review_count INTEGER NOT NULL DEFAULT 0`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE products DROP COLUMN review_count`);
    await queryRunner.query(`DROP TABLE reviews`);
  }
}
