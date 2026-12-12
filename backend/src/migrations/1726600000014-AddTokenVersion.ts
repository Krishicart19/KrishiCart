import { MigrationInterface, QueryRunner } from 'typeorm';

// Lets the server revoke tokens: a token is only accepted while its version matches the account's
export class AddTokenVersion1726600000014 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN token_version integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE admins ADD COLUMN token_version integer NOT NULL DEFAULT 0`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE admins DROP COLUMN token_version`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN token_version`);
  }
}
