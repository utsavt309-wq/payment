import { IsString, IsNotEmpty, IsNumber, IsPositive, MaxLength, IsOptional, IsIn } from 'class-validator';

export class CreatePaymentDto {
  @IsString()
  @IsNotEmpty()
  cardToken: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  @IsOptional()
  @IsString()
  @IsIn(['USD', 'EUR', 'GBP', 'INR'])
  currency?: string;
}
