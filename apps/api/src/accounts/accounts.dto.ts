import { IsString, Length } from 'class-validator';

export class CreateAccountDto {
  @IsString()
  @Length(2, 120)
  name!: string;
}
