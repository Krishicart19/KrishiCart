import { MigrationInterface, QueryRunner } from 'typeorm';

// NammaGadi bookings: a customer books a vehicle to move goods from a pickup to a drop address, and admin assigns a driver
export class CreateTrips1726600000026 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE trips (
        id SERIAL PRIMARY KEY,
        user_id varchar(50) NOT NULL,
        user_name varchar(200) NOT NULL,
        user_mobile varchar(15) NOT NULL,
        vehicle_type_id varchar(50) NOT NULL REFERENCES vehicle_types(id) ON DELETE RESTRICT,
        vehicle_name varchar(100) NOT NULL,
        pickup_address text NOT NULL,
        drop_address text NOT NULL,
        drop_contact_name varchar(200),
        drop_contact_mobile varchar(15),
        goods_description varchar(300) NOT NULL,
        approx_weight_kg integer,
        loading_help boolean NOT NULL DEFAULT false,
        pickup_date date,
        pickup_slot varchar(20),
        distance_km decimal(7,2) NOT NULL,
        estimated_fare decimal(10,2) NOT NULL,
        final_fare decimal(10,2),
        status varchar(20) NOT NULL DEFAULT 'booked',
        driver_id integer REFERENCES drivers(id) ON DELETE RESTRICT,
        admin_note text,
        cancelled_by varchar(20),
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE INDEX idx_trips_user ON trips (user_id, created_at DESC)');
    await queryRunner.query('CREATE INDEX idx_trips_status ON trips (status)');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE trips');
  }
}
