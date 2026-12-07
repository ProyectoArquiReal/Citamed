import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RolUsuarioValor } from '../../../../auth/domain/value-objects/rol-usuario';

const ROLES_PERMITIDOS: RolUsuarioValor[] = [
  'OWNER',
  'ADMIN',
  'RECEPCION',
  'ADMIN_BODEGA',
  'ESPECIALISTA',
];

export class HorarioLaboralDto {
  @IsArray({ message: 'Los días laborales deben enviarse como una lista.' })
  @IsInt({
    each: true,
    message: 'Cada día laboral debe ser un número entero.',
  })
  dias!: number[];

  @IsString({ message: 'La hora de inicio debe enviarse como texto.' })
  inicio!: string;

  @IsString({ message: 'La hora de fin debe enviarse como texto.' })
  fin!: string;
}

export class CrearUsuarioAdminDto {
  @IsEmail()
  @MaxLength(150)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombreCompleto!: string;

  @IsIn(ROLES_PERMITIDOS)
  rol!: RolUsuarioValor;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permisos?: string[];
}

export class ActualizarUsuarioAdminDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombreCompleto?: string;

  @IsOptional()
  @IsIn(ROLES_PERMITIDOS)
  rol?: RolUsuarioValor;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permisos?: string[];

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class CrearEspecialistaDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  registroProfesional!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombreCompleto!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(100)
  especialidad!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sillonOCabina?: string;

  @ValidateNested()
  @Type(() => HorarioLaboralDto)
  horarioLaboral!: HorarioLaboralDto;
}

export class ActualizarEspecialistaDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  registroProfesional?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombreCompleto?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  especialidad?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sillonOCabina?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => HorarioLaboralDto)
  horarioLaboral?: HorarioLaboralDto;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class ActualizarHorarioEspecialistaDto {
  @IsDefined({ message: 'El horario laboral es obligatorio.' })
  @IsObject({ message: 'El horario laboral debe enviarse como un objeto.' })
  @ValidateNested()
  @Type(() => HorarioLaboralDto)
  horarioLaboral!: HorarioLaboralDto;
}

export class CrearServicioDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  codigo!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombre!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  descripcion?: string;

  @IsIn(['VALORACION', 'PROCEDIMIENTO'])
  tipo!: 'VALORACION' | 'PROCEDIMIENTO';

  @IsInt()
  @Min(10)
  @Max(480)
  duracionMinutos!: number;

  @IsNumber()
  @Min(0)
  precioBase!: number;

  @IsOptional()
  @IsBoolean()
  requiereInsumos?: boolean;
}

export class ActualizarServicioDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  descripcion?: string;

  @IsOptional()
  @IsIn(['VALORACION', 'PROCEDIMIENTO'])
  tipo?: 'VALORACION' | 'PROCEDIMIENTO';

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(480)
  duracionMinutos?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  precioBase?: number;

  @IsOptional()
  @IsBoolean()
  requiereInsumos?: boolean;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}
