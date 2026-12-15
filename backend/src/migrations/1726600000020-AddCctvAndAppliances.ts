import { MigrationInterface, QueryRunner } from 'typeorm';

// Two new subcategories under Electrical, for the Home page's "Electrical, Lighting & Appliances" section. They start
// empty; products are added to them in the dashboard
const NEW_SUBCATEGORIES = [
  { id: 'cctv-networking', name: 'CCTV & Networking', icon: '📹' },
  { id: 'home-appliances', name: 'Home Appliances', icon: '📺' },
];

export class AddCctvAndAppliances1726600000020 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const category of NEW_SUBCATEGORIES) {
      await queryRunner.query(
        `INSERT INTO categories (id, name, icon, parent_id) VALUES ($1, $2, $3, 'main-electrical') ON CONFLICT (id) DO NOTHING`,
        [category.id, category.name, category.icon],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM categories WHERE id = ANY($1)`, [NEW_SUBCATEGORIES.map((category) => category.id)]);
  }
}
