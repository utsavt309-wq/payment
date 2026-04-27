import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';

// Pre-hashed dummy to ensure constant-time path when user doesn't exist.
// Prevents timing side-channel that reveals whether an email is registered.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(email: string, password: string) {
    const user = await this.usersService.createUser(email, password);
    return this.buildTokenResponse(user);
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);

    // Always run bcrypt.compare even if user is null to prevent
    // timing-based email enumeration
    const hash = user?.passwordHash || DUMMY_HASH;
    const isValid = await bcrypt.compare(password, hash);

    if (!user || !isValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.buildTokenResponse(user);
  }

  private buildTokenResponse(user: User) {
    const payload = { sub: user.id, email: user.email };
    return {
      accessToken: this.jwtService.sign(payload),
      userId: user.id,
    };
  }
}
