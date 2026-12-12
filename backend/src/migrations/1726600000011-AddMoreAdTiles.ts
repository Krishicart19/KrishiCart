import { MigrationInterface, QueryRunner } from 'typeorm';

// More tiles for both advertisement grids on Home; each goes after the tiles its grid already has
const SEED = [
  { type: 'tile', title: 'Cement & Sand', subtitle: 'Bulk order discounts', emoji: '🧱', backgroundColor: '#F3ECE4', accentColor: '#4A2E14' },
  { type: 'tile', title: 'Pipes & Fittings', subtitle: 'Up to 25% off', emoji: '🚰', backgroundColor: '#E4F1F8', accentColor: '#123E56' },
  { type: 'tile', title: 'Seeds', subtitle: 'New season stock', emoji: '🌾', backgroundColor: '#F4F6DC', accentColor: '#3E4512' },
  { type: 'tile', title: 'Sprayers', subtitle: 'Starting ₹299', emoji: '🧴', backgroundColor: '#E8F5EF', accentColor: '#17402D' },
  { type: 'bottom_tile', title: 'Safety Gear', subtitle: 'Gloves, boots & more', emoji: '🦺', backgroundColor: '#FFF1E6', accentColor: '#5A2A00' },
  { type: 'bottom_tile', title: 'Water Tanks', subtitle: 'Free delivery', emoji: '🛢️', backgroundColor: '#E6EEF9', accentColor: '#1A3358' },
  { type: 'bottom_tile', title: 'Pesticides', subtitle: 'Crop protection', emoji: '🧪', backgroundColor: '#F1EAF7', accentColor: '#3D1F55' },
  { type: 'bottom_tile', title: 'Door & Window', subtitle: 'Fittings from ₹149', emoji: '🚪', backgroundColor: '#F7EFE3', accentColor: '#4D3317' },
];

export class AddMoreAdTiles1726600000011 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const tile of SEED) {
      await queryRunner.query(
        `INSERT INTO promotions (type, title, subtitle, emoji, background_color, accent_color, sort_order)
         VALUES ($1::varchar, $2, $3, $4, $5, $6, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM promotions WHERE type = $1::varchar))`,
        [tile.type, tile.title, tile.subtitle, tile.emoji, tile.backgroundColor, tile.accentColor],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const tile of SEED) {
      await queryRunner.query(`DELETE FROM promotions WHERE type = $1 AND title = $2`, [tile.type, tile.title]);
    }
  }
}
