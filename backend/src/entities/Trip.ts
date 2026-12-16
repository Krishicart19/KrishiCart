import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Driver } from './Driver';

// Booked → driver assigned → picked up → delivered; or cancelled by the customer (before pickup) or by admin
export const TRIP_STATUSES = ['booked', 'assigned', 'picked_up', 'delivered', 'cancelled'] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

// Pickup time windows a customer can choose, with the hours they cover (24-hour clock)
export const PICKUP_SLOTS = {
  morning: { label: '8 AM – 12 PM', start: 8, end: 12 },
  afternoon: { label: '12 PM – 4 PM', start: 12, end: 16 },
  evening: { label: '4 PM – 8 PM', start: 16, end: 20 },
} as const;
export type PickupSlot = keyof typeof PICKUP_SLOTS;

export type DistanceSource = 'road' | 'straight' | 'customer';

const decimalAsNumber = { to: (value: number | null) => value, from: (value: string | null) => (value === null ? null : Number(value)) };

// A NammaGadi booking: moving a customer's goods from one address to another
@Entity('trips')
export class Trip {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id', length: 50 })
  userId: string;

  @Column({ name: 'user_name', length: 200 })
  userName: string;

  // Who to call at pickup
  @Column({ name: 'user_mobile', length: 15 })
  userMobile: string;

  @Column({ name: 'vehicle_type_id', length: 50 })
  vehicleTypeId: string;

  // The vehicle's name when booked, so old trips keep it if the vehicle is renamed
  @Column({ name: 'vehicle_name', length: 100 })
  vehicleName: string;

  @Column({ name: 'pickup_address', type: 'text' })
  pickupAddress: string;

  @Column({ name: 'drop_address', type: 'text' })
  dropAddress: string;

  // Who receives the goods, when it is someone else
  @Column({ name: 'drop_contact_name', type: 'varchar', length: 200, nullable: true })
  dropContactName: string | null;

  @Column({ name: 'drop_contact_mobile', type: 'varchar', length: 15, nullable: true })
  dropContactMobile: string | null;

  @Column({ name: 'goods_description', length: 300 })
  goodsDescription: string;

  @Column({ name: 'approx_weight_kg', type: 'integer', nullable: true })
  approxWeightKg: number | null;

  // The customer wants help loading and unloading; the shop agrees the cost with them
  @Column({ name: 'loading_help', default: false })
  loadingHelp: boolean;

  // Both empty: as soon as possible
  @Column({ name: 'pickup_date', type: 'date', nullable: true })
  pickupDate: string | null;

  @Column({ name: 'pickup_slot', type: 'varchar', length: 20, nullable: true })
  pickupSlot: PickupSlot | null;

  // Map points the customer pinned; empty when they typed the distance instead
  @Column({ name: 'pickup_lat', type: 'double precision', nullable: true })
  pickupLat: number | null;

  @Column({ name: 'pickup_lng', type: 'double precision', nullable: true })
  pickupLng: number | null;

  @Column({ name: 'drop_lat', type: 'double precision', nullable: true })
  dropLat: number | null;

  @Column({ name: 'drop_lng', type: 'double precision', nullable: true })
  dropLng: number | null;

  // Pickup to drop; the fare is worked out from it. Found on the road map ("road"), as a straight line × 1.4 when the
  // map service could not be reached ("straight"), or typed by the customer ("customer")
  @Column('decimal', { name: 'distance_km', precision: 7, scale: 2, transformer: decimalAsNumber })
  distanceKm: number;

  @Column({ name: 'distance_source', length: 20, default: 'customer' })
  distanceSource: DistanceSource;

  // The whole route admin planned, with any extra stops
  @Column('decimal', { name: 'route_km', precision: 7, scale: 2, nullable: true, transformer: decimalAsNumber })
  routeKm: number | null;

  // Worked out on the server from the vehicle's rates when booked
  @Column('decimal', { name: 'estimated_fare', precision: 10, scale: 2, transformer: decimalAsNumber })
  estimatedFare: number;

  // Set by admin when the real fare differs from the estimate
  @Column('decimal', { name: 'final_fare', precision: 10, scale: 2, nullable: true, transformer: decimalAsNumber })
  finalFare: number | null;

  @Column({ length: 20, default: 'booked' })
  status: TripStatus;

  @Column({ name: 'driver_id', type: 'integer', nullable: true })
  driverId: number | null;

  @ManyToOne(() => Driver, { nullable: true })
  @JoinColumn({ name: 'driver_id' })
  driver: Driver | null;

  // A message from the shop the customer sees, e.g. why the fare changed
  @Column({ name: 'admin_note', type: 'text', nullable: true })
  adminNote: string | null;

  @Column({ name: 'cancelled_by', type: 'varchar', length: 20, nullable: true })
  cancelledBy: 'customer' | 'shop' | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
