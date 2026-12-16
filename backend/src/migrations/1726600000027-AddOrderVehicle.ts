import { MigrationInterface, QueryRunner } from 'typeorm';

// Shop orders now go by a vehicle the customer picks at checkout, with the charge for it kept on the order, and admin
// can assign one of the shop's drivers. Older orders keep these empty
export class AddOrderVehicle1726600000027 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        ADD COLUMN vehicle_type_id varchar(50),
        ADD COLUMN vehicle_name varchar(100),
        ADD COLUMN delivery_fee decimal(10,2),
        ADD COLUMN driver_id integer REFERENCES drivers(id) ON DELETE RESTRICT
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE orders
        DROP COLUMN driver_id,
        DROP COLUMN delivery_fee,
        DROP COLUMN vehicle_name,
        DROP COLUMN vehicle_type_id
    `);
  }
}
