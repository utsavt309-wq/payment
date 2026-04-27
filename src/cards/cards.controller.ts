import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { CardsService } from './cards.service';
import { CreateCardDto } from './dto/create-card.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../common/decorators/current-user.decorator';

@Controller('cards')
@UseGuards(JwtAuthGuard)
export class CardsController {
  constructor(private readonly cardsService: CardsService) {}

  @Post()
  async addCard(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCardDto,
  ) {
    return this.cardsService.addCard(user.userId, dto);
  }

  @Get()
  async listCards(@CurrentUser() user: AuthenticatedUser) {
    return this.cardsService.getUserCards(user.userId);
  }

  @Delete(':token')
  async deleteCard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('token') token: string,
  ) {
    await this.cardsService.deleteCard(token, user.userId);
    return { message: 'Card removed' };
  }
}
