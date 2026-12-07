import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CrearInsumoDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  sku!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nombre!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  categoria?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  unidadMedida!: string;

  @IsNumber()
  @Min(0)
  stockFisico!: number;

  @IsNumber()
  @Min(0)
  stockMinimo!: number;

  @IsOptional()
  @IsBoolean()
  esCritico?: boolean;
}

export class ActualizarInsumoDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  categoria?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  unidadMedida?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  stockMinimo?: number;

  @IsOptional()
  @IsBoolean()
  esCritico?: boolean;
}
