import { MigrationInterface, QueryRunner } from 'typeorm';

// Starting tiles for the second advertisement grid at the bottom of Home
const SEED = [
  { title: 'Fertilizers', subtitle: 'Up to 20% off', emoji: '🌱', backgroundColor: '#EAF6E1', accentColor: '#24461A' },
  { title: 'Electricals', subtitle: 'Wires & switches', emoji: '💡', backgroundColor: '#FFF0E0', accentColor: '#5C2E00' },
  { title: 'Irrigation', subtitle: 'Drip kits from ₹499', emoji: '💧', backgroundColor: '#E0F4F7', accentColor: '#0E4650' },
  { title: 'Hardware', subtitle: 'Nuts, bolts & more', emoji: '🔩', backgroundColor: '#ECECF4', accentColor: '#2B2B4A' },
];

export class AddBottomAdTiles1726600000010 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [index, tile] of SEED.entries()) {
      await queryRunner.query(
        `INSERT INTO promotions (type, title, subtitle, emoji, background_color, accent_color, sort_order)
         VALUES ('bottom_tile', $1, $2, $3, $4, $5, $6)`,
        [tile.title, tile.subtitle, tile.emoji, tile.backgroundColor, tile.accentColor, index + 1],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM promotions WHERE type = 'bottom_tile'`);
  }
}
