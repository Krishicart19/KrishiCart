import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, BeforeInsert, BeforeUpdate } from 'typeorm';
import bcrypt from 'bcryptjs';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'full_name', length: 100 })
  fullName: string;

  @Column({ unique: true, length: 100 })
  email: string;

  @Column({ name: 'mobile_number', unique: true, length: 15 })
  mobileNumber: string;

  @Column({ length: 255 })
  password: string;

  @Column({ name: 'pin_code', length: 10 })
  pinCode: string;

  @Column({ type: 'text' })
  address: string;

  // Every token carries the version it was issued with; bumping this signs the customer out everywhere
  @Column({ name: 'token_version', type: 'int', default: 0 })
  tokenVersion: number;

  // Refer a friend: this customer's shareable code, who referred them (a user id), the credit they can spend, and
  // whether their referrer has already been rewarded for them (once, when their first order is delivered)
  @Column({ name: 'referral_code', type: 'varchar', length: 12, unique: true, nullable: true })
  referralCode: string | null;

  @Column({ name: 'referred_by', type: 'uuid', nullable: true })
  referredBy: string | null;

  @Column('decimal', { name: 'credit_balance', precision: 10, scale: 2, default: 0 })
  creditBalance: number;

  @Column({ name: 'referral_rewarded', type: 'boolean', default: false })
  referralRewarded: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @BeforeInsert()
  @BeforeUpdate()
  async hashPassword() {
    // Already a bcrypt hash ($2a$, $2b$ or $2y$ depending on the library version): hashing it again would lock the account out
    if (this.password && !/^\$2[aby]\$\d{2}\$/.test(this.password)) {
      this.password = await bcrypt.hash(this.password, 10);
    }
  }

  async comparePassword(candidatePassword: string): Promise<boolean> {
    return bcrypt.compare(candidatePassword, this.password);
  }

  toJSON() {
    return {
      id: this.id,
      fullName: this.fullName,
      email: this.email,
      mobileNumber: this.mobileNumber,
      pinCode: this.pinCode,
      address: this.address,
      referralCode: this.referralCode,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
