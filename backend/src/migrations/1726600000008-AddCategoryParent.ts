import { MigrationInterface, QueryRunner } from 'typeorm';

const MAIN_CATEGORIES: { id: string; name: string; icon: string; children: string[] }[] = [
  {
    id: 'main-agriculture',
    name: 'Agriculture',
    icon: '🌾',
    children: ['seeds', 'fertilizers', 'irrigation', 'agriculture-equipments', 'pumps-motors'],
  },
  {
    id: 'main-plumbing',
    name: 'Plumbing',
    icon: '🚰',
    children: ['pvc', 'cpvc', 'apvc', 'plumbing', 'overhead-tanks', 'sanitary'],
  },
  {
    id: 'main-electrical',
    name: 'Electrical',
    icon: '⚡',
    children: ['electrical', 'wires', 'switches', 'lighting', 'electrical-conduits'],
  },
  {
    id: 'main-building',
    name: 'Building Materials',
    icon: '🧱',
    children: ['cement', 'tiling', 'waterproofing', 'adhesive', 'plywood'],
  },
  {
    id: 'main-hardware',
    name: 'Hardware',
    icon: '🔩',
    children: ['door-locks', 'hinges', 'tools'],
  },
  {
    id: 'main-interiors',
    name: 'Interiors',
    icon: '🪑',
    children: ['furniture', 'kitchen-systems', 'wardrobe-fittings'],
  },
  {
    id: 'main-paint',
    name: 'Paint & Finish',
    icon: '🎨',
    children: ['painting'],
  },
];

export class AddCategoryParent1726600000008 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS parent_id VARCHAR(50) NULL
      REFERENCES categories(id) ON DELETE SET NULL
    `);

    for (const main of MAIN_CATEGORIES) {
      await queryRunner.query(
        `INSERT INTO categories (id, name, icon) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
        [main.id, main.name, main.icon],
      );
      await queryRunner.query(
        `UPDATE categories SET parent_id = $1 WHERE id = ANY($2)`,
        [main.id, main.children],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE categories DROP COLUMN IF EXISTS parent_id`);
    await queryRunner.query(
      `DELETE FROM categories WHERE id = ANY($1)`,
      [MAIN_CATEGORIES.map((main) => main.id)],
    );
  }
}
