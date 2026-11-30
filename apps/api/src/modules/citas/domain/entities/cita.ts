import { TransicionEstadoInvalidaError } from '../errors/cita.errors';
import { EstadoCita } from '../value-objects/estado-cita';
import { CodigoCita } from '../value-objects/codigo-cita';

export class Cita {
  private estadoActual: EstadoCita;

  constructor(
    readonly id: string,
    readonly codigo: CodigoCita,
    estado: EstadoCita,
  ) {
    this.estadoActual = estado;
  }

  get estado(): EstadoCita {
    return this.estadoActual;
  }

  cambiarEstado(next: EstadoCita): void {
    if (!this.estadoActual.puedeCambiarA(next)) {
      throw new TransicionEstadoInvalidaError(
        this.estadoActual.value,
        next.value,
      );
    }
    this.estadoActual = next;
  }
}

export interface CitaEnAgenda {
  id: string;
  codigo: string;
  estado: string;
  fechaInicio: Date;
  fechaFin: Date;
  pacienteNombre: string;
  pacienteDocumento: string;
  pacienteTelefono: string | null;
  pacienteEmail: string | null;
  notas: string | null;
  especialista: Record<string, unknown>;
  servicio: Record<string, unknown>;
}

export interface CitaCreada {
  id: string;
  codigo: string;
  estado: string;
  especialistaId: string;
  servicioId: string;
  pacienteNombre: string;
  pacienteDocumento: string;
  pacienteTelefono: string | null;
  pacienteEmail: string | null;
  fechaInicio: Date;
  fechaFin: Date;
  notas: string | null;
  createdAt: Date;
}

export interface CitaActualizada {
  id: string;
  codigo: string;
  estado: string;
  fechaInicio: Date;
  fechaFin: Date;
  motivoCancelacion: string | null;
  updatedAt: Date;
}
