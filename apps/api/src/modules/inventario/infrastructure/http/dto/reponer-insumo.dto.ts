import { IsNotEmpty, IsNumber, IsString, Max, MaxLength, Min } from 'class-validator';

export class ReponerInsumoDto {
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(999999999.999)
  cantidad!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  motivo!: string;
}
