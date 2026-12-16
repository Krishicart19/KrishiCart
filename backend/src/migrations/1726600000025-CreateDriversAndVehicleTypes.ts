import { MigrationInterface, QueryRunner } from 'typeorm';

// Starting vehicles and rates for deliveries and trips. The rates are placeholders for the owner to change in admin
// (Vehicle rates page): a base fare covers the first base_km kilometres, then per_km_rate is charged for each km after
export const STARTING_VEHICLE_TYPES = [
  { id: 'two-wheeler', name: 'Two-wheeler', capacity: 'Small items, up to 20 kg', maxWeightKg: 20, baseFare: 50, baseKm: 3, perKmRate: 10, sortOrder: 1 },
  { id: 'three-wheeler', name: '3-wheeler', capacity: 'Up to 500 kg', maxWeightKg: 500, baseFare: 200, baseKm: 3, perKmRate: 20, sortOrder: 2 },
  { id: 'tata-ace', name: 'Tata Ace', capacity: 'Up to 750 kg: cement, pipes', maxWeightKg: 750, baseFare: 300, baseKm: 3, perKmRate: 25, sortOrder: 3 },
  { id: 'pickup-8ft', name: 'Pickup 8 ft', capacity: 'Up to 1.25 tonne: plywood, tanks', maxWeightKg: 1250, baseFare: 450, baseKm: 3, perKmRate: 30, sortOrder: 4 },
];

export class CreateDriversAndVehicleTypes1726600000025 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE vehicle_types (
        id varchar(50) PRIMARY KEY,
        name varchar(100) NOT NULL,
        capacity varchar(200),
        max_weight_kg integer NOT NULL DEFAULT 0,
        base_fare decimal(10,2) NOT NULL DEFAULT 0,
        base_km decimal(6,2) NOT NULL DEFAULT 0,
        per_km_rate decimal(10,2) NOT NULL DEFAULT 0,
        sort_order integer NOT NULL DEFAULT 0,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);

    for (const vehicle of STARTING_VEHICLE_TYPES) {
      await queryRunner.query(
        `INSERT INTO vehicle_types (id, name, capacity, max_weight_kg, base_fare, base_km, per_km_rate, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [vehicle.id, vehicle.name, vehicle.capacity, vehicle.maxWeightKg, vehicle.baseFare, vehicle.baseKm, vehicle.perKmRate, vehicle.sortOrder],
      );
    }

    // A vehicle type that drivers use can't be deleted; it is switched off instead
    await queryRunner.query(`
      CREATE TABLE drivers (
        id SERIAL PRIMARY KEY,
        name varchar(200) NOT NULL,
        mobile varchar(15) NOT NULL UNIQUE,
        vehicle_type_id varchar(50) NOT NULL REFERENCES vehicle_types(id) ON DELETE RESTRICT,
        vehicle_number varchar(20) NOT NULL,
        notes text,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE drivers');
    await queryRunner.query('DROP TABLE vehicle_types');
  }
}
