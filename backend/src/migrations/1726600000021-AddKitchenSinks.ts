import { MigrationInterface, QueryRunner } from 'typeorm';

// A new subcategory under Plumbing, for the Home page's "Plumbing & Sanitary" section. It starts empty; products are
// added to it in the dashboard
export class AddKitchenSinks1726600000021 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO categories (id, name, icon, parent_id) VALUES ('kitchen-sinks', 'Kitchen Sinks & Faucets', '🚰', 'main-plumbing') ON CONFLICT (id) DO NOTHING`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM categories WHERE id = 'kitchen-sinks'`);
  }
}
