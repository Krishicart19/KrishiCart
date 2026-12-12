import { MigrationInterface, QueryRunner } from 'typeorm';

// The coupon an order used and how much it took off; the order total is already net of it
export class AddOrderCoupon1726600000017 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE orders ADD COLUMN coupon_code varchar(30) NULL`);
    await queryRunner.query(`ALTER TABLE orders ADD COLUMN coupon_discount decimal(10,2) NOT NULL DEFAULT 0`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE orders DROP COLUMN coupon_discount`);
    await queryRunner.query(`ALTER TABLE orders DROP COLUMN coupon_code`);
  }
}
