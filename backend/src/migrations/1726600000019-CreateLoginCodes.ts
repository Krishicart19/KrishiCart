import { MigrationInterface, QueryRunner } from 'typeorm';

// One-time SMS codes that prove a mobile number at sign-up and at every sign-in. Only a hash of each code is stored
export class CreateLoginCodes1726600000019 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE login_codes (
        id SERIAL PRIMARY KEY,
        mobile_number VARCHAR(20) NOT NULL,
        purpose VARCHAR(10) NOT NULL,
        code_hash VARCHAR(255) NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        used_at TIMESTAMP NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_login_codes_number" ON login_codes (mobile_number, purpose, id DESC)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE login_codes`);
  }
}
