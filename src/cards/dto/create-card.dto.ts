import {
  IsString,
  IsNotEmpty,
  IsInt,
  Min,
  Max,
  Matches,
} from 'class-validator';

export class CreateCardDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[\d\s-]{13,19}$/, {
    message: 'Card number must be 13-19 digits (spaces and dashes allowed)',
  })
  cardNumber: string;

  @IsString()
  @IsNotEmpty()
  cardHolderName: string;

  @IsInt()
  @Min(1)
  @Max(12)
  expiryMonth: number;

  @IsInt()
  @Min(2024)
  @Max(2099)
  expiryYear: number;
}
