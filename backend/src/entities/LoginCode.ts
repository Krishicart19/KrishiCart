import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export type LoginCodePurpose = 'signup' | 'signin';

@Entity('login_codes')
export class LoginCode {
  @PrimaryGeneratedColumn()
  id: number;

  // The number itself rather than an account: at sign-up there is no account yet
  @Column({ name: 'mobile_number', length: 20 })
  mobileNumber: string;

  @Column({ type: 'varchar', length: 10 })
  purpose: LoginCodePurpose;

  // bcrypt hash of the 6-digit code; the code itself only ever exists in the SMS
  @Column({ name: 'code_hash', length: 255 })
  codeHash: string;

  @Column({ name: 'expires_at', type: 'timestamp' })
  expiresAt: Date;

  // Guesses so far; the code stops working after a few
  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'used_at', type: 'timestamp', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
