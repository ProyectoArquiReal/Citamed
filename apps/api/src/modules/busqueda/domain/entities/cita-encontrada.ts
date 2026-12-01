export interface CitaEncontrada {
  id: string;
  codigo: string;
  estado: string;
  fechaInicio: Date | string;
  fechaFin: Date | string;
  pacienteNombre: string;
  especialista: {
    id: string;
    nombreCompleto: string;
    especialidad: string;
  };
  servicio: {
    id: string;
    codigo: string;
    nombre: string;
  };
}
