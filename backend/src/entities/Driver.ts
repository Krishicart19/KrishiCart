import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { VehicleType } from './VehicleType';

// One of the shop's drivers; admin assigns them to deliveries and trips
@Entity('drivers')
export class Driver {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 200 })
  name: string;

  // 10-digit mobile number, shown to the customer so they can call the driver
  @Column({ length: 15, unique: true })
  mobile: string;

  @Column({ name: 'vehicle_type_id', length: 50 })
  vehicleTypeId: string;

  @ManyToOne(() => VehicleType)
  @JoinColumn({ name: 'vehicle_type_id' })
  vehicleType: VehicleType;

  // Registration number, kept in capitals, e.g. "OD 02 AB 1234"
  @Column({ name: 'vehicle_number', length: 20 })
  vehicleNumber: string;

  // Only admins see these
  @Column({ type: 'text', nullable: true })
  notes: string | null;

  // Inactive drivers can't be given new jobs
  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
