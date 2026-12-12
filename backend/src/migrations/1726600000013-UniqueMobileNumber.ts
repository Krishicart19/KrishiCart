import { MigrationInterface, QueryRunner } from 'typeorm';

// Customers sign in with their mobile number, so two accounts must never share one
export class UniqueMobileNumber1726600000013 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const duplicates: Array<{ mobile_number: string }> = await queryRunner.query(
      `SELECT mobile_number FROM users GROUP BY mobile_number HAVING COUNT(*) > 1`,
    );
    if (duplicates.length > 0) {
      throw new Error(
        `Cannot make mobile numbers unique: these are used by more than one account: ${duplicates.map((d) => d.mobile_number).join(', ')}. ` +
          'Change or remove the extra accounts, then run the migration again.',
      );
    }

    await queryRunner.query(`ALTER TABLE users ADD CONSTRAINT "UQ_users_mobile_number" UNIQUE (mobile_number)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP CONSTRAINT "UQ_users_mobile_number"`);
  }
}
