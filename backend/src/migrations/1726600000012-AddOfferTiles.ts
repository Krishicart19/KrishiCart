import { MigrationInterface, QueryRunner } from 'typeorm';

// Starting tiles for the Offers Grid, shown on Home just above the bottom sliding ads
const SEED = [
  { title: 'Solar Pumps', subtitle: 'Save on power bills', emoji: '☀️', backgroundColor: '#FFF6D9', accentColor: '#5C4300' },
  { title: 'Tractor Parts', subtitle: 'Genuine spares', emoji: '🚜', backgroundColor: '#E9F3E6', accentColor: '#22451B' },
  { title: 'Roofing Sheets', subtitle: 'Bulk rates', emoji: '🏠', backgroundColor: '#EEF0F6', accentColor: '#2A3352' },
  { title: 'Garden Care', subtitle: 'Pots, soil & more', emoji: '🌻', backgroundColor: '#FDEFE7', accentColor: '#5A2A12' },
];

export class AddOfferTiles1726600000012 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [index, tile] of SEED.entries()) {
      await queryRunner.query(
        `INSERT INTO promotions (type, title, subtitle, emoji, background_color, accent_color, sort_order)
         VALUES ('offer_tile', $1, $2, $3, $4, $5, $6)`,
        [tile.title, tile.subtitle, tile.emoji, tile.backgroundColor, tile.accentColor, index + 1],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM promotions WHERE type = 'offer_tile'`);
  }
}
