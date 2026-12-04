import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { RolUsuarioValor } from '../../domain/value-objects/rol-usuario';

export class RegistrarUsuarioHttpDto {
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombreCompleto!: string;

  @IsEmail()
  @MaxLength(150)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsIn(['RECEPCION', 'ADMIN_BODEGA', 'ESPECIALISTA'])
  rol?: RolUsuarioValor;
}
