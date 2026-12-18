import { MigrationInterface, QueryRunner } from 'typeorm';

// Products get a brand and a list of specifications (stored as JSON: [{ "label": "Grade", "value": "OPC 53" }, ...]),
// and three subcategories a building-supplies shop is expected to carry are added (they start empty):
// - Switches & Sockets and Electrical Conduits & Accessories under Electrical, right after Wires
// - Safety & Workwear under Civil & Interiors, after Power & Hand Tools
const NEW_SUBCATEGORIES = [
  { id: 'switches-sockets', name: 'Switches & Sockets', icon: '🔌', parentId: 'main-electrical', after: 'wires' },
  { id: 'conduits', name: 'Electrical Conduits & Accessories', icon: '🧵', parentId: 'main-electrical', after: 'switches-sockets' },
  { id: 'safety-workwear', name: 'Safety & Workwear', icon: '🦺', parentId: 'main-building', after: 'tools' },
];

export class AddBrandSpecsAndCategories1726600000029 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS brand varchar(100)`);
    await queryRunner.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS specifications text`);

    for (const category of NEW_SUBCATEGORIES) {
      // Slot the new one in straight after its neighbour by moving everything behind it one place down
      const [neighbour] = await queryRunner.query(`SELECT sort_order FROM categories WHERE id = $1`, [category.after]);
      const position = neighbour ? Number(neighbour.sort_order) + 1 : 999;
      await queryRunner.query(
        `UPDATE categories SET sort_order = sort_order + 1 WHERE parent_id = $1 AND sort_order >= $2`,
        [category.parentId, position],
      );
      await queryRunner.query(
        `INSERT INTO categories (id, name, icon, parent_id, sort_order) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
        [category.id, category.name, category.icon, category.parentId, position],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const ids = NEW_SUBCATEGORIES.map((category) => category.id);
    await queryRunner.query(`DELETE FROM products WHERE category_id = ANY($1)`, [ids]);
    await queryRunner.query(`DELETE FROM categories WHERE id = ANY($1)`, [ids]);
    await queryRunner.query(`ALTER TABLE products DROP COLUMN IF EXISTS specifications`);
    await queryRunner.query(`ALTER TABLE products DROP COLUMN IF EXISTS brand`);
  }
}
