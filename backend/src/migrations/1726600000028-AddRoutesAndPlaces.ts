import { MigrationInterface, QueryRunner } from 'typeorm';

// Fares by real distance and routes for drivers:
// - places: the shop (where shop orders start) and other pickup points such as a godown or a supplier
// - map points for the pickup and drop of trips and the drop of shop orders, with how the distance was found
// - route_stops: the stops admin plans for a trip or order, each with a checklist of materials to load there
export class AddRoutesAndPlaces1726600000028 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE places (
        id serial PRIMARY KEY,
        name varchar(100) NOT NULL,
        address text,
        lat double precision NOT NULL,
        lng double precision NOT NULL,
        is_shop boolean NOT NULL DEFAULT false,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    // Only one place can be the shop
    await queryRunner.query('CREATE UNIQUE INDEX places_one_shop ON places (is_shop) WHERE is_shop');

    await queryRunner.query(`
      ALTER TABLE trips
        ADD COLUMN pickup_lat double precision,
        ADD COLUMN pickup_lng double precision,
        ADD COLUMN drop_lat double precision,
        ADD COLUMN drop_lng double precision,
        ADD COLUMN distance_source varchar(20) NOT NULL DEFAULT 'customer',
        ADD COLUMN route_km decimal(7,2)
    `);
    await queryRunner.query(`
      ALTER TABLE orders
        ADD COLUMN drop_lat double precision,
        ADD COLUMN drop_lng double precision,
        ADD COLUMN distance_km decimal(7,2),
        ADD COLUMN distance_source varchar(20),
        ADD COLUMN route_km decimal(7,2)
    `);

    await queryRunner.query(`
      CREATE TABLE route_stops (
        id serial PRIMARY KEY,
        trip_id integer REFERENCES trips(id) ON DELETE CASCADE,
        order_id integer REFERENCES orders(id) ON DELETE CASCADE,
        position integer NOT NULL,
        name varchar(100) NOT NULL,
        address text,
        lat double precision NOT NULL,
        lng double precision NOT NULL,
        items jsonb NOT NULL DEFAULT '[]',
        CONSTRAINT route_stops_one_owner CHECK ((trip_id IS NULL) <> (order_id IS NULL))
      )
    `);
    await queryRunner.query('CREATE INDEX route_stops_trip ON route_stops (trip_id, position)');
    await queryRunner.query('CREATE INDEX route_stops_order ON route_stops (order_id, position)');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE route_stops');
    await queryRunner.query(`
      ALTER TABLE orders
        DROP COLUMN route_km, DROP COLUMN distance_source, DROP COLUMN distance_km, DROP COLUMN drop_lng, DROP COLUMN drop_lat
    `);
    await queryRunner.query(`
      ALTER TABLE trips
        DROP COLUMN route_km, DROP COLUMN distance_source, DROP COLUMN drop_lng, DROP COLUMN drop_lat, DROP COLUMN pickup_lng, DROP COLUMN pickup_lat
    `);
    await queryRunner.query('DROP TABLE places');
  }
}
