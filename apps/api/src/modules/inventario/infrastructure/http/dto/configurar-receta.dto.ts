import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsNumber,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class RecetaItemDto {
  @IsUUID()
  insumoId!: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(999999999.999)
  cantidadRequerida!: number;
}

export class ConfigurarRecetaDto {
  @IsArray()
  @ArrayUnique((item: RecetaItemDto) => item.insumoId, {
    message: 'Un insumo no puede repetirse dentro de la receta.',
  })
  @ValidateNested({ each: true })
  @Type(() => RecetaItemDto)
  items!: RecetaItemDto[];
}
