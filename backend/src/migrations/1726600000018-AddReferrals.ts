import { MigrationInterface, QueryRunner } from 'typeorm';
import { randomInt } from 'crypto';

// Refer a friend: every customer gets a shareable code, remembers who referred them, and holds a credit balance.
// Orders record the referral bonus and credit they used, and whether that credit went back after a cancellation
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => 'KC' + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export class AddReferrals1726600000018 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN referral_code varchar(12) NULL`);
    await queryRunner.query(`ALTER TABLE users ADD COLUMN referred_by uuid NULL`);
    await queryRunner.query(`ALTER TABLE users ADD COLUMN credit_balance decimal(10,2) NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE users ADD COLUMN referral_rewarded boolean NOT NULL DEFAULT false`);

    // Existing customers get a code too
    const users: { id: string }[] = await queryRunner.query(`SELECT id FROM users`);
    const used = new Set<string>();
    for (const { id } of users) {
      let code = newCode();
      while (used.has(code)) code = newCode();
      used.add(code);
      await queryRunner.query(`UPDATE users SET referral_code = $1 WHERE id = $2`, [code, id]);
    }
    await queryRunner.query(`ALTER TABLE users ADD CONSTRAINT users_referral_code_unique UNIQUE (referral_code)`);

    await queryRunner.query(`ALTER TABLE orders ADD COLUMN referral_bonus decimal(10,2) NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE orders ADD COLUMN credit_used decimal(10,2) NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE orders ADD COLUMN credit_refunded boolean NOT NULL DEFAULT false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE orders DROP COLUMN credit_refunded`);
    await queryRunner.query(`ALTER TABLE orders DROP COLUMN credit_used`);
    await queryRunner.query(`ALTER TABLE orders DROP COLUMN referral_bonus`);
    await queryRunner.query(`ALTER TABLE users DROP CONSTRAINT users_referral_code_unique`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN referral_rewarded`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN credit_balance`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN referred_by`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN referral_code`);
  }
}
