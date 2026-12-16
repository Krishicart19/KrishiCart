import { Entity, PrimaryColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Postgres returns decimals as text; these columns are read back as numbers
const decimalAsNumber = { to: (value: number) => value, from: (value: string | null) => (value === null ? 0 : Number(value)) };

// A kind of vehicle the shop delivers with or customers can book, and its rates
@Entity('vehicle_types')
export class VehicleType {
  // Short fixed name, e.g. "tata-ace"
  @PrimaryColumn({ length: 50 })
  id: string;

  @Column({ length: 100 })
  name: string;

  // What it carries, shown to customers, e.g. "Up to 750 kg: cement, pipes"
  @Column({ type: 'varchar', length: 200, nullable: true })
  capacity: string | null;

  @Column({ name: 'max_weight_kg', default: 0 })
  maxWeightKg: number;

  // Covers the first baseKm kilometres
  @Column('decimal', { name: 'base_fare', precision: 10, scale: 2, default: 0, transformer: decimalAsNumber })
  baseFare: number;

  @Column('decimal', { name: 'base_km', precision: 6, scale: 2, default: 0, transformer: decimalAsNumber })
  baseKm: number;

  // Charged for every km after baseKm
  @Column('decimal', { name: 'per_km_rate', precision: 10, scale: 2, default: 0, transformer: decimalAsNumber })
  perKmRate: number;

  @Column({ name: 'sort_order', default: 0 })
  sortOrder: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
