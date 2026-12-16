import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// A point on the map the shop uses: the shop itself (where shop orders start, one only) or a pickup place such as a
// godown or a supplier, so admin can add it to a route in one tap
@Entity('places')
export class Place {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column('double precision')
  lat: number;

  @Column('double precision')
  lng: number;

  @Column({ name: 'is_shop', default: false })
  isShop: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
