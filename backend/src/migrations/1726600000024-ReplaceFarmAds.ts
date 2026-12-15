import { MigrationInterface, QueryRunner } from 'typeorm';

// The shop no longer sells farm goods: the ads that advertised them now show the shop's own categories instead, and
// farm wording is taken out. Matched on their old titles, so ads the owner has already changed are left alone
const REPLACEMENTS: { type: string; oldTitle: string; title: string; subtitle: string | null; badge?: string; emoji?: string }[] = [
  { type: 'ticker', oldTitle: 'Fresh stock of seeds & fertilizers every week', title: 'Fresh stock of tiles, pipes & fittings every week', subtitle: null },
  { type: 'top_ad', oldTitle: 'Seeds from ₹99', title: 'Modular Kitchens', subtitle: 'Kitchen systems, sinks & fittings for every home', badge: 'NEW RANGE' },
  { type: 'tile', oldTitle: 'Seeds', title: 'Tiles & Stone', subtitle: 'Floor & wall tiling', emoji: '🧱' },
  { type: 'tile', oldTitle: 'Sprayers', title: 'Lighting', subtitle: 'LED bulbs & fittings', emoji: '💡' },
  { type: 'bottom_tile', oldTitle: 'Pesticides', title: 'Paint & Tools', subtitle: 'Colours for every wall', emoji: '🎨' },
  { type: 'offer_tile', oldTitle: 'Solar Pumps', title: 'CCTV & Networking', subtitle: 'Keep your home safe', emoji: '📹' },
  { type: 'offer_tile', oldTitle: 'Tractor Parts', title: 'Home Appliances', subtitle: 'Everyday home appliances', emoji: '📺' },
  { type: 'offer_tile', oldTitle: 'Garden Care', title: 'Kitchen Sinks & Faucets', subtitle: 'Sinks, taps & more', emoji: '🚰' },
];

export class ReplaceFarmAds1726600000024 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const ad of REPLACEMENTS) {
      await queryRunner.query(
        `UPDATE promotions
         SET title = $3, subtitle = $4, badge = COALESCE($5, badge), emoji = COALESCE($6, emoji), updated_at = now()
         WHERE type = $1 AND title = $2`,
        [ad.type, ad.oldTitle, ad.title, ad.subtitle, ad.badge ?? null, ad.emoji ?? null],
      );
    }
    await queryRunner.query(
      `UPDATE promotions SET subtitle = 'Special prices for contractors & builders', updated_at = now()
       WHERE subtitle = 'Special prices for contractors & farmers'`,
    );
    await queryRunner.query(
      `UPDATE products SET description = 'Storage tank for clean water supply in homes, shops, and small commercial units.'
       WHERE description = 'Storage tank for clean water supply in homes, farms, and small commercial units.'`,
    );
  }

  public async down(): Promise<void> {
    // Only wording changed; the earlier text is in the database backup of 2026-12-15 if it is ever wanted again
  }
}
