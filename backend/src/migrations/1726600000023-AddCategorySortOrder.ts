import { MigrationInterface, QueryRunner } from 'typeorm';

// Categories are listed in the shop's own order instead of A to Z: main categories and, within each, their
// subcategories in the order given by the shop owner. New categories made in the dashboard go to the end
const ORDER: string[][] = [
  ['main-building', 'cement', 'waterproofing', 'tiling', 'painting', 'plywood', 'adhesive', 'tools'],
  ['main-electrical', 'wires', 'lighting', 'cctv-networking', 'home-appliances'],
  ['main-hardware', 'door-locks', 'wardrobe-fittings', 'kitchen-systems', 'hinges'],
  ['main-plumbing', 'cpvc', 'apvc', 'pvc', 'overhead-tanks', 'sanitary', 'kitchen-sinks'],
];

export class AddCategorySortOrder1726600000023 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0`);
    // "All" stays first; mains get 1, 2, 3, 4 and each subcategory its place in its own list
    for (const [mainIndex, [mainId, ...children]] of ORDER.entries()) {
      await queryRunner.query(`UPDATE categories SET sort_order = $2 WHERE id = $1`, [mainId, mainIndex + 1]);
      for (const [childIndex, childId] of children.entries()) {
        await queryRunner.query(`UPDATE categories SET sort_order = $2 WHERE id = $1`, [childId, childIndex + 1]);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE categories DROP COLUMN IF EXISTS sort_order`);
  }
}
