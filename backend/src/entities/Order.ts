import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany, ManyToOne, JoinColumn } from 'typeorm';
import { OrderItem } from './OrderItem';
import { Driver } from './Driver';

export type PaymentMethod = 'UPI' | 'COD';
export type PaymentStatus = 'pending' | 'submitted' | 'verified' | 'failed';
export const ORDER_STATUSES = ['placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const decimalOrNull = { to: (value: number | null) => value, from: (value: string | null) => (value === null ? null : Number(value)) };

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id', length: 50 })
  userId: string;

  @Column({ name: 'user_name', length: 200 })
  userName: string;

  @Column({ name: 'user_mobile', length: 15 })
  userMobile: string;

  @Column({ name: 'delivery_address', type: 'text' })
  deliveryAddress: string;

  @Column({ name: 'pin_code', length: 10 })
  pinCode: string;

  @Column('decimal', { name: 'total_amount', precision: 10, scale: 2 })
  totalAmount: number;

  // The coupon used, if any, and the amount it took off (already deducted from totalAmount)
  @Column({ name: 'coupon_code', type: 'varchar', length: 30, nullable: true })
  couponCode: string | null;

  @Column('decimal', { name: 'coupon_discount', precision: 10, scale: 2, default: 0 })
  couponDiscount: number;

  // Extra money off a referred customer's first order, and Krishi credit spent on this order (both already deducted from
  // totalAmount); credit goes back to the customer once if the order is cancelled
  @Column('decimal', { name: 'referral_bonus', precision: 10, scale: 2, default: 0 })
  referralBonus: number;

  @Column('decimal', { name: 'credit_used', precision: 10, scale: 2, default: 0 })
  creditUsed: number;

  @Column({ name: 'credit_refunded', type: 'boolean', default: false })
  creditRefunded: boolean;

  // The vehicle the customer chose at checkout, its name then, and what delivery cost (already in totalAmount).
  // Empty on orders placed before vehicles could be chosen
  @Column({ name: 'vehicle_type_id', type: 'varchar', length: 50, nullable: true })
  vehicleTypeId: string | null;

  @Column({ name: 'vehicle_name', type: 'varchar', length: 100, nullable: true })
  vehicleName: string | null;

  @Column('decimal', { name: 'delivery_fee', precision: 10, scale: 2, nullable: true, transformer: { to: (value: number | null) => value, from: (value: string | null) => (value === null ? null : Number(value)) } })
  deliveryFee: number | null;

  // Where the customer pinned the delivery on the map, and the distance from the shop the charge was worked out from
  // ("road" or "straight", as on trips). Empty when they didn't pin it: then the vehicle's base fare was charged
  @Column({ name: 'drop_lat', type: 'double precision', nullable: true })
  dropLat: number | null;

  @Column({ name: 'drop_lng', type: 'double precision', nullable: true })
  dropLng: number | null;

  @Column('decimal', { name: 'distance_km', precision: 7, scale: 2, nullable: true, transformer: decimalOrNull })
  distanceKm: number | null;

  @Column({ name: 'distance_source', type: 'varchar', length: 20, nullable: true })
  distanceSource: 'road' | 'straight' | null;

  // The whole route admin planned, with any extra pickup stops
  @Column('decimal', { name: 'route_km', precision: 7, scale: 2, nullable: true, transformer: decimalOrNull })
  routeKm: number | null;

  // The shop's driver taking it, assigned in admin
  @Column({ name: 'driver_id', type: 'integer', nullable: true })
  driverId: number | null;

  @ManyToOne(() => Driver, { nullable: true })
  @JoinColumn({ name: 'driver_id' })
  driver: Driver | null;

  @Column({ name: 'payment_method', length: 20, default: 'UPI' })
  paymentMethod: PaymentMethod;

  @Column({ name: 'payment_status', length: 20, default: 'pending' })
  paymentStatus: PaymentStatus;

  @Column({ name: 'order_status', length: 20, default: 'placed' })
  orderStatus: OrderStatus;

  @Column({ name: 'upi_transaction_note', length: 50, nullable: true })
  upiTransactionNote: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'verified_at', type: 'timestamp', nullable: true })
  verifiedAt: Date;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: true })
  items: OrderItem[];
}
