import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const ESTADOS_CITA_PERMITIDOS = [
  'RESERVADA',
  'COMPLETADA',
  'CANCELADA',
] as const;

export type EstadoCitaPermitido = (typeof ESTADOS_CITA_PERMITIDOS)[number];

export class CambiarEstadoCitaHttpDto {
  @IsIn(ESTADOS_CITA_PERMITIDOS, {
    message: 'El estado debe ser RESERVADA, COMPLETADA o CANCELADA.',
  })
  estado!: EstadoCitaPermitido;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  motivoCancelacion?: string;
}
