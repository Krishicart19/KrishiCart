import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

// One line of a stop's checklist: what to load there, ticked when loaded and again when handed over at the drop
export type StopItem = { name: string; quantity: string; loaded: boolean; delivered: boolean };

// A stop admin planned on the way to the drop, for a trip or a shop order (never both), in route order
@Entity('route_stops')
export class RouteStop {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'trip_id', type: 'integer', nullable: true })
  tripId: number | null;

  @Column({ name: 'order_id', type: 'integer', nullable: true })
  orderId: number | null;

  @Column()
  position: number;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column('double precision')
  lat: number;

  @Column('double precision')
  lng: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  items: StopItem[];
}
