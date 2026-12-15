import { MigrationInterface, QueryRunner } from 'typeorm';

// The shop's new category tree: four main categories, each with its subcategories under their new names, in this order.
// Existing ids are kept, so products, links and the app's Home sections stay attached
const TREE: { id: string; name: string; icon: string; children: { id: string; name: string }[] }[] = [
  {
    id: 'main-building',
    name: 'Civil & Interiors',
    icon: '🧱',
    children: [
      { id: 'cement', name: 'Cement & Work Tools' },
      { id: 'waterproofing', name: 'Waterproofing & Repairing' },
      { id: 'tiling', name: 'Tile & Stone Installation' },
      { id: 'painting', name: 'Paint & Tools' },
      { id: 'plywood', name: 'Plywood & Boards' },
      { id: 'adhesive', name: 'Adhesives & Sealants' },
      { id: 'tools', name: 'Power & Hand Tools' },
    ],
  },
  {
    id: 'main-electrical',
    name: 'Electrical, Lighting & Appliances',
    icon: '⚡',
    children: [
      { id: 'wires', name: 'Wires, MCB & Electrical Supplies' },
      { id: 'lighting', name: 'Lighting' },
      { id: 'cctv-networking', name: 'CCTV & Networking' },
      { id: 'home-appliances', name: 'Home Appliances' },
    ],
  },
  {
    id: 'main-hardware',
    name: 'Hardware & Fittings',
    icon: '🔩',
    children: [
      { id: 'door-locks', name: 'Door Hardware & Locks' },
      { id: 'wardrobe-fittings', name: 'Furniture, Wardrobe & Bed Hardware' },
      { id: 'kitchen-systems', name: 'Modular Kitchen System & Fittings' },
      { id: 'hinges', name: 'General Hardware & Storage' },
    ],
  },
  {
    id: 'main-plumbing',
    name: 'Plumbing & Sanitary',
    icon: '🚰',
    children: [
      { id: 'cpvc', name: 'CPVC Pipes & Fittings' },
      { id: 'apvc', name: 'APVC Pipes & Fittings' },
      { id: 'pvc', name: 'PVC Pipes & Fittings' },
      { id: 'overhead-tanks', name: 'Water Tanks' },
      { id: 'sanitary', name: 'Sanitary & Bath Fittings' },
      { id: 'kitchen-sinks', name: 'Kitchen Sinks & Faucets' },
    ],
  },
];

// Removed, with their products. Past orders keep their own copy of each product's name, price and picture
const REMOVED_SUBCATEGORIES = ['seeds', 'fertilizers', 'irrigation', 'agriculture-equipments', 'pumps-motors', 'electrical', 'electrical-conduits', 'switches', 'furniture', 'plumbing'];
const REMOVED_MAIN_CATEGORIES = ['main-agriculture', 'main-interiors', 'main-paint'];

export class NewCategoryTree1726600000022 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const main of TREE) {
      await queryRunner.query(`UPDATE categories SET name = $2, icon = $3, parent_id = NULL WHERE id = $1`, [main.id, main.name, main.icon]);
      for (const child of main.children) {
        await queryRunner.query(`UPDATE categories SET name = $2, parent_id = $3 WHERE id = $1`, [child.id, child.name, main.id]);
      }
    }

    // Products first (their images, reviews and cart rows go with them), then the emptied categories
    await queryRunner.query(`DELETE FROM products WHERE category_id = ANY($1)`, [[...REMOVED_SUBCATEGORIES, ...REMOVED_MAIN_CATEGORIES]]);
    await queryRunner.query(`DELETE FROM categories WHERE id = ANY($1)`, [REMOVED_SUBCATEGORIES]);
    await queryRunner.query(`DELETE FROM categories WHERE id = ANY($1)`, [REMOVED_MAIN_CATEGORIES]);
  }

  public async down(): Promise<void> {
    // Deleted products and categories can't be rebuilt from here; restore the database backup taken before this ran
    throw new Error('NewCategoryTree cannot be reverted automatically: restore the database backup taken before it ran.');
  }
}
