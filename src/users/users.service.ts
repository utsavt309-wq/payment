import { Injectable, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async createUser(email: string, password: string): Promise<User> {
    const normalizedEmail = email.toLowerCase().trim();

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = this.userRepo.create({
      email: normalizedEmail,
      passwordHash,
    });

    try {
      return await this.userRepo.save(user);
    } catch (err: unknown) {
      const pgError = err as { code?: string };
      // 23505 = unique_violation (concurrent insert with same email)
      if (pgError.code === '23505') {
        throw new ConflictException('An account with this email already exists');
      }
      throw err;
    }
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo.findOne({
      where: { email: email.toLowerCase().trim() },
      select: ['id', 'email', 'passwordHash', 'createdAt'],
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.userRepo.findOne({ where: { id } });
  }

  async validatePassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash);
  }
}
