import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Card } from './entities/card.entity';
import { CreateCardDto } from './dto/create-card.dto';
import { isValidLuhn, detectCardBrand } from '../common/utils/luhn';
import {
  encrypt,
  hashValue,
  generateToken,
} from '../common/utils/encryption';

@Injectable()
export class CardsService {
  constructor(
    @InjectRepository(Card)
    private readonly cardRepo: Repository<Card>,
  ) {}

  async addCard(userId: string, dto: CreateCardDto): Promise<{
    token: string;
    lastFour: string;
    cardBrand: string;
    expiryMonth: number;
    expiryYear: number;
    cardHolderName: string;
  }> {
    const sanitized = dto.cardNumber.replace(/[\s-]/g, '');

    if (!isValidLuhn(sanitized)) {
      throw new BadRequestException('Invalid card number (Luhn check failed)');
    }

    this.validateExpiry(dto.expiryMonth, dto.expiryYear);

    const cardNumberHash = hashValue(sanitized);
    const existingCard = await this.cardRepo.findOne({
      where: { userId, cardNumberHash },
    });
    if (existingCard) {
      throw new ConflictException('This card is already registered');
    }

    const token = generateToken();
    const lastFour = sanitized.slice(-4);
    const cardBrand = detectCardBrand(sanitized);
    const encryptedCardNumber = encrypt(sanitized);

    const card = this.cardRepo.create({
      userId,
      token,
      lastFour,
      cardHolderName: dto.cardHolderName,
      expiryMonth: dto.expiryMonth,
      expiryYear: dto.expiryYear,
      cardBrand,
      encryptedCardNumber,
      cardNumberHash,
    });

    await this.cardRepo.save(card);

    return {
      token: card.token,
      lastFour: card.lastFour,
      cardBrand: card.cardBrand,
      expiryMonth: card.expiryMonth,
      expiryYear: card.expiryYear,
      cardHolderName: card.cardHolderName,
    };
  }

  async getUserCards(userId: string) {
    const cards = await this.cardRepo.find({ where: { userId } });
    return cards.map((c) => ({
      token: c.token,
      lastFour: c.lastFour,
      cardBrand: c.cardBrand,
      expiryMonth: c.expiryMonth,
      expiryYear: c.expiryYear,
      cardHolderName: c.cardHolderName,
      createdAt: c.createdAt,
    }));
  }

  async findByToken(token: string): Promise<Card> {
    const card = await this.cardRepo.findOne({ where: { token } });
    if (!card) {
      throw new NotFoundException('Card not found');
    }
    return card;
  }

  async verifyCardOwnership(token: string, userId: string): Promise<Card> {
    const card = await this.findByToken(token);
    if (card.userId !== userId) {
      throw new ForbiddenException('Card does not belong to this user');
    }
    return card;
  }

  async deleteCard(token: string, userId: string): Promise<void> {
    const card = await this.verifyCardOwnership(token, userId);
    await this.cardRepo.remove(card);
  }

  private validateExpiry(month: number, year: number): void {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    if (year < currentYear || (year === currentYear && month < currentMonth)) {
      throw new BadRequestException('Card is expired');
    }
  }
}
