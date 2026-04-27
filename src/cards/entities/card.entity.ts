import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('cards')
export class Card {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  token: string;

  @Column({ type: 'varchar', length: 4 })
  lastFour: string;

  @Column({ type: 'varchar', length: 255 })
  cardHolderName: string;

  @Column({ type: 'smallint' })
  expiryMonth: number;

  @Column({ type: 'smallint' })
  expiryYear: number;

  @Column({ type: 'varchar', length: 32 })
  cardBrand: string;

  @Column({ type: 'text' })
  encryptedCardNumber: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  cardNumberHash: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => User, (user) => user.cards, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;
}
