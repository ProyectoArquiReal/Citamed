export interface CambiarEstadoCitaDto {
  estado: 'RESERVADA' | 'COMPLETADA' | 'CANCELADA';
  motivoCancelacion?: string;
}
